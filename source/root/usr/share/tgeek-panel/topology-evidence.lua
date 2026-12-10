-- Read-only evidence enrichment. Prefix matches are access hints, never cables.
local M={}
local function obj(v)return type(v)=='table'and v or {}end
local function text(v)return type(v)=='string'and(v:gsub('[%z\1-\31\127]',' ')):sub(1,120)or ''end
local function keys(t)local a={};for k in pairs(obj(t))do a[#a+1]=k end;table.sort(a);return a end
local function has(a,v)for _,x in ipairs(obj(a))do if x==v then return true end end;return false end
local onlineStates={sampled=true,recent=true,neighbor=true,['local']=true,up=true,associated=true,associated_unverified=true,web_online=true}
local function onlineNow(n)return n and onlineStates[n.state]==true end
local function bytes(ip)
 if type(ip)~='string'then return nil end;ip=ip:match('^([^/%%]+)')or ''
 if not ip:find(':',1,true)then local a={};for x in ip:gmatch('[^.]+')do if not x:match('^%d+$')or tonumber(x)>255 then return nil end;a[#a+1]=tonumber(x)end;return #a==4 and a or nil end
 if not ip:match('^[%x:]+$')or ip:find(':::',1,true)then return nil end
 local left,right=ip:match('^(.-)::(.-)$');local a,b={},{}
 local function parts(s,t)for x in s:gmatch('[^:]+')do if #x>4 then return false end;t[#t+1]=tonumber(x,16)end;return true end
 if left then if not parts(left,a)or not parts(right,b)or #a+#b>=8 or right:find('::',1,true)then return nil end;while #a+#b<8 do a[#a+1]=0 end;for _,x in ipairs(b)do a[#a+1]=x end
 else if not parts(ip,a)or #a~=8 then return nil end end
 local out={};for _,x in ipairs(a)do out[#out+1]=math.floor(x/256);out[#out+1]=x%256 end;return out
end
function M.contains(prefix,ip)
 if type(prefix)~='string'then return false end;local base,mask=prefix:match('^([^/]+)/(%d+)$');local a,b=bytes(base),bytes(ip);mask=tonumber(mask)
 if not a or not b or #a~=#b or not mask or mask<=0 or mask>#a*8 then return false end
 for i=1,#a do local bits=math.min(8,mask);if bits<=0 then break end;local div=2^(8-bits);if math.floor(a[i]/div)~=math.floor(b[i]/div)then return false end;mask=mask-bits end;return true
end
function M.public(ip)
 if type(ip)~='string'or #ip>45 or ip:find('[^%x:.]')then return false end
 local b=bytes(ip);if not b then return false end
 if #b==4 then
  for _,p in ipairs({'0.0.0.0/8','10.0.0.0/8','100.64.0.0/10','127.0.0.0/8','169.254.0.0/16','172.16.0.0/12','192.168.0.0/16','192.0.0.0/24','192.0.2.0/24','198.18.0.0/15','198.51.100.0/24','203.0.113.0/24','224.0.0.0/3'})do if M.contains(p,ip)then return false end end
  return true
 end
 return M.contains('2000::/3',ip)and not M.contains('2001:db8::/32',ip)and not M.contains('2001::/32',ip)and not M.contains('2002::/16',ip)
end
function M.enrich(out,s,switches)
 local map={};for _,n in ipairs(out.nodes)do map[n.id]=n;n.info=n.info or {}end
 local function add(n)if map[n.id]then return map[n.id]end;if #out.nodes>=192 then out.partial=true;return end;map[n.id]=n;out.nodes[#out.nodes+1]=n;return n end
 local physical,virtual={},{}
 for line in (s.physical or ''):gmatch('[^\r\n]+')do
  local d,driver,rx,tx,speed=line:match('^([%w_.:@%-]+)\t([^\t]*)\t([^\t]*)\t([^\t]*)\t([^\t]*)')
  local n=d and map['if:'..d];if n then virtual[d]=({virtio_net=true,vmxnet3=true,hv_netvsc=true,xen_netfront=true})[driver]or nil;physical[d]=not virtual[d];n.info.physical=physical[d];n.info.nic_driver=text(driver);n.info.nic_virtual=virtual[d];n.info.rx_bytes=tonumber(rx);n.info.tx_bytes=tonumber(tx);speed=tonumber(speed);n.info.speed_mbps=speed and speed>0 and speed or nil end
 end
 local function carriers(n,seen)
  seen=seen or {};if not n or seen[n.id]then return {}end;seen[n.id]=true
  if physical[n.device]or virtual[n.device]then return {n.device}end
  local found={};local function append(a)for _,v in ipairs(a)do found[v]=true end end
  if n.lower and n.lower~=n.device then append(carriers(map['if:'..n.lower],seen))end
  if n.info.netifd_device and n.info.netifd_device~=n.device then append(carriers(map['if:'..n.info.netifd_device],seen))end
  if n.kind=='bridge'then for _,v in ipairs(out.nodes)do if v.master==n.device then append(carriers(v,seen))end end end
  return keys(found)
 end
 local function tags(n,seen)
  seen=seen or {};if not n or seen[n.id]then return {}end;seen[n.id]=true;local found={}
  if n.info.vlan then found[n.info.vlan]=true end
  local function append(a)for _,v in ipairs(a)do found[v]=true end end
  if n.lower and n.lower~=n.device then append(tags(map['if:'..n.lower],seen))end
  if n.info.netifd_device and n.info.netifd_device~=n.device then append(tags(map['if:'..n.info.netifd_device],seen))end
  if n.kind=='bridge'then for _,v in ipairs(out.nodes)do if v.master==n.device then append(tags(v,seen))end end end
  return keys(found)
 end
 for _,n in ipairs(out.nodes)do if n.device then
  n.info.carrier_devices=carriers(n);n.info.physical_ports={};n.info.virtual_ports={}
  for _,d in ipairs(n.info.carrier_devices)do local target=virtual[d]and n.info.virtual_ports or n.info.physical_ports;target[#target+1]=d end
  n.info.transport_vlans=tags(n)
  if n.info.role~='uplink'and n.kind~='tunnel'and n.kind~='virtual'and not n.info.docker_carrier and #obj(n.info.addresses)>0 and (#n.info.physical_ports>0 or n.kind~='bridge')then
   for _,a in ipairs(n.info.addresses)do local ip=a:match('^([^/]+)');if ip and not M.contains('fe80::/10',ip)then n.info.role='access';n.info.role_evidence='本机逻辑接口及其直连地址前缀';break end end
  end
 end end
 -- Group lease-only endpoints by a uniquely matching live access prefix.
 for _,n in ipairs(out.nodes)do if n.kind=='client'and n.link~='wireless'and not n.info.switch_port then
  local parent=map[n.parent];local unresolved=not parent or parent.id=='router'or parent.kind=='group'and (parent.parent=='router'or parent.link=='reachability')
  if unresolved then
   local candidates={}
   for _,address in ipairs(obj(n.info.addresses))do
    local perAddress,best={},-1
    for _,iface in ipairs(out.nodes)do if iface.device and (iface.info.role=='access'or iface.info.role~='uplink'and has(iface.logical,'lan'))then
     for _,prefix in ipairs(obj(iface.info.addresses))do if M.contains(prefix,address)then
      local mask=tonumber(prefix:match('/(%d+)$'));if mask>best then best=mask;perAddress={}end;if mask==best then perAddress[iface.id]=true end
     end end
    end end
    for id in pairs(perAddress)do candidates[id]=true end
   end
   local ids=keys(candidates);if #ids==1 then
    local p=map[ids[1]];local g=add({id='group:subnet:'..p.id,parent=p.id,kind='group',label='LAN 同网段终端',state='unknown',link='subnet',evidence='唯一匹配本机直连前缀；接入端口未定位，不表示终端直连',info={}})
    if g then n.parent=g.id;n.link='subnet';n.evidence='与 '..p.label..' 的地址前缀唯一匹配；物理端口未定位';n.info.subnet_access=p.id end
   end
  end
 end end
 -- Promote a local FDB port only when it is consistent with the neighbor LAN.
 for _,n in ipairs(out.nodes)do if n.kind=='client'and n.link~='wireless'and not n.info.switch_port then
  local ps={};for _,f in ipairs(obj(s.fdb))do f=obj(f);if f.mac==n.info.mac and f.state~='permanent'and f.state~='static'and not has(f.flags,'self')then
   local p=map['if:'..tostring(f.dev)];if p and physical[p.device]then
    for _,d in ipairs(obj(n.info.interfaces))do if d==p.device or d==p.master or d==f.master then ps[p.id]=true end end
   end
  end end
  local ids=keys(ps);if #ids==1 then n.parent=ids[1];n.link='learned';n.info.local_port=map[ids[1]].device;n.info.local_fdb_at=out.sampled_at;n.evidence='本机动态 FDB 与邻居接口匹配的端口下游；非终端直连证明'end
 end end
 -- Several MACs reachable through a known physical LAN NIC reveal shared L2
 -- access, not the brand, device type or number of transparent switches.
 for _,p in ipairs(out.nodes)do if p.device and p.info.physical and p.info.role~='uplink'and not p.info.docker_carrier then
  local clients,known={},false
  for _,n in ipairs(out.nodes)do
   if n.parent==p.id and(n.kind=='switch'or n.kind=='network_device'or n.kind=='wifi')or n.kind=='switch'and n.info.management_access==p.id then known=true end
   if n.kind=='client'and onlineNow(n)and n.link~='wireless'and not n.info.switch_port and not n.info.ap_association then
    local parent=map[n.parent]
    if n.parent==p.id and n.link=='learned'or parent and parent.kind=='group'and parent.parent==p.id and #obj(n.info.interfaces)==1 and n.info.interfaces[1]==p.device then clients[#clients+1]=n end
   end
  end
  if #clients>=2 and not known then
   local g=add({id='group:shared:'..p.id,parent=p.id,kind='group',label='共享下游 · 交换机/AP待辨',state='unknown',link='inference',evidence='本机同一物理接口可达 '..#clients..' 个不同终端 MAC；推测共享二层下游，可能是交换机、AP 或虚拟化环境，不能识别品牌、型号或级联层数',info={shared_downstream=true,learned_clients=#clients,sources={'本机邻居/FDB'}}})
   if g then for _,n in ipairs(clients)do n.parent=g.id;n.info.shared_downstream_id=g.id end end
  end
 end end
 local rolePorts={}
 for _,n in ipairs(out.nodes)do if n.device and n.info.role then for _,p in ipairs(obj(n.info.physical_ports))do rolePorts[p]=rolePorts[p]or {};rolePorts[p][n.info.role]=true end end end
 local summary={};for p,r in pairs(rolePorts)do local n=map['if:'..p];if n then n.info.port_roles=keys(r);if #n.info.port_roles==1 and not n.info.role then n.info.role=n.info.port_roles[1];n.info.carrier_role=true end;summary[#summary+1]=p..' · '..(r.uplink and r.access and 'WAN/LAN 复用'or r.uplink and 'WAN'or 'LAN')end end;table.sort(summary);map.router.info.physical_summary=summary
 -- Learned VLAN membership is accepted only through FDB-ID -> VID + bridge port.
 for _,sw in ipairs(obj(switches))do
  local root=map[sw.id]
  if root and root.parent=='group:switch-unplaced'and root.info.management_access then root.parent=root.info.management_access;root.link='reachability';root.evidence='管理地址的唯一接入网络；交换机物理上联端口未确认'end
  for _,n in ipairs(out.nodes)do if n.kind=='client'and n.info.switch_id==sw.id and(n.info.switch_port_key or n.info.switch_ifindex)then
   local matches={};for vid,ps in pairs(obj(obj(sw.fdb_vlans)[n.info.mac]))do if ps[n.info.switch_port_key or n.info.switch_ifindex]then matches[vid]=true end end
   local vs=keys(matches)
   if #vs==1 and map[sw.id..':vlan:'..vs[1]]then n.info.vlan=tonumber(vs[1]);n.info.logical_vlan_parent=sw.id..':vlan:'..vs[1];n.info.vlan_evidence='Q-BRIDGE 当前 FDB ID 与 VID 映射及动态 MAC 桥端口'..(n.info.switch_ifindex and '；已对应 ifIndex'or '；物理 ifIndex 尚未映射')end
  end end
 end
 local rules={
  {'phone','手机',{'iphone','android','vivo','oppo','huawei','honor','redmi','galaxy','pixel'}},
  {'tablet','平板',{'ipad','tablet'}},{'laptop','笔记本',{'macbook','mbp','notebook','laptop'}},
  {'nas','NAS',{'synology','diskstation','qnap','truenas'}},{'printer','打印机',{'printer','laserjet','deskjet','epson','brother'}},
  {'tv','电视 / 盒子',{'appletv','apple-tv','smarttv','bravia','mitv'}},{'camera','摄像头',{'camera','hikvision','dahua','ipc-'}},
  {'server','服务器',{'server','proxmox'}},{'computer','电脑',{'desktop','imac','mac-mini','pc-','ubuntu','debian'}}
 }
 for _,n in ipairs(out.nodes)do
  if n.kind=='client'then
   local label=n.label:lower();for _,r in ipairs(rules)do for _,pattern in ipairs(r[3])do if label:find(pattern,1,true)then n.info.device_type=r[1];n.info.device_type_label=r[2];n.info.device_type_evidence='名称特征推测，可不准确；不是硬件型号识别';break end end;if n.info.device_type then break end end
   n.info.device_type=n.info.device_type or 'device'
  end
  if n.device and #obj(n.logical)>0 then n.info.owner_link=true end
 end
 out.counts.nodes=#out.nodes;out.capabilities.physical_nics=false;for _,present in pairs(physical)do if present then out.capabilities.physical_nics=true;break end end
 out.warnings[1]='实线：已读取的本机接口归属、LLDP 或动态端口下游关系（不一概代表物理直连）；点线：无线关联；虚线：同网段/管理接入推测。'
 out.warnings[2]='VLAN 按 FDB ID→VID→bridgePort→ifIndex 关联，不把 FDB ID 当 VLAN，也不默认所有终端属于 VLAN 1。无法确定端口的同网段终端归总到 LAN；其他未定位节点默认收起。'
 return out
end
function M.classify_shared(out)
 local map={};for _,n in ipairs(out.nodes)do map[n.id]=n end
 local function fresh(at)
  return type(at)=='number'and at<=out.sampled_at and out.sampled_at-at<=90
 end
 local function active(n)
  local i=n.info or {}
  if n.link=='remembered'or n.state=='history_only'or n.state=='static_only'or n.state=='lease_only'or n.state=='web_fdb_only'or n.state=='fdb_observed'or n.state=='asus_unverified'then return false end
  if n.state=='recent'or n.state=='associated'or n.state=='associated_unverified'then return true end
  if n.link~='remembered'and (fresh(i.medium_at)or i.ap_association and fresh(i.association_at))then return true end
  return false
 end
 local remove={}
 for _,port in ipairs(out.nodes)do if port.device and port.info.physical and port.info.role~='uplink'and not port.info.docker_carrier then
  local total,online,known=0,0,false
  for _,n in ipairs(out.nodes)do
   if n.parent==port.id and n.kind=='client'then total=total+1;if active(n)then online=online+1 end
   elseif n.parent==port.id and (n.kind=='switch'or n.kind=='wifi'or n.kind=='network_device')then known=true end
   if n.kind~='client'and (n.info.management_access==port.id or n.info.local_port==port.device or n.info.downstream_port==port.id)then known=true end
  end
  local id='group:shared:'..port.id;local existing=map[id]
  if existing then
   for _,n in ipairs(out.nodes)do if n.parent==id then n.parent=port.id;n.info.shared_downstream_id=nil end end
   remove[id]=true;map[id]=nil
  end
  if online>1 and total>1 and not known then
   remove[id]=nil
   local group={id=id,parent=port.id,kind='group',label='共享接入设备 · 类型待识别',state='sampled',link='inference',
    evidence='本轮同一物理端口下有 '..online..' 台近期在线终端 MAC，确认存在共享二层接入。MAC 数量不能区分交换机、AP 或 Mesh；设备类型需 LLDP/SNMP 或 AP/Mesh 管理记录确认',
    info={shared_downstream=true,concurrent_inference=true,learned_clients=total,active_clients=online,candidate_types={'交换机','AP','Mesh'},sources={'本轮终端 MAC 与端口关系'}}}
   out.nodes[#out.nodes+1]=group;map[id]=group
   for _,n in ipairs(out.nodes)do if n.kind=='client'and n.parent==port.id then n.parent=id;n.info.shared_downstream_id=id end end
   port.info.downstream_observation='concurrent';port.info.downstream_terminal_count=total;port.info.downstream_active_count=online
   port.info.downstream_observation_evidence='同一端口本轮有 '..online..' 台近期在线终端；已生成共享接入节点，具体类型待 LLDP/SNMP 或 AP/Mesh 当前记录确认'
  else
   port.info.downstream_terminal_count=total;port.info.downstream_active_count=online
   if total>1 then
    port.info.downstream_observation=online>1 and 'identified' or 'alternating'
    port.info.downstream_observation_evidence=online>1 and '同一端口下发现已识别的网络设备；终端按当前设备关系显示' or ('共观察到 '..total..' 台终端，当前近期在线 '..online..' 台；其他终端可能离线或曾切换接入，不生成交换机/AP/Mesh 节点')
   end
  end
 end end
 local kept={};for _,n in ipairs(out.nodes)do if not remove[n.id]then kept[#kept+1]=n end end;out.nodes=kept
 out.counts.nodes=#out.nodes;out.capabilities.shared_access_inference=true
 return out
end
return M
