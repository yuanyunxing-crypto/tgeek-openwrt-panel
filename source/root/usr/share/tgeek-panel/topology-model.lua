-- Passive, router-visible topology only. No routing attribution or manual mappings.
local M={}
local function obj(v)return type(v)=='table' and v or {} end
local function list(v)return type(v)=='table' and v or {} end
local function text(v,n)if type(v)~='string' or #v>(n or 120)then return '' end;return (v:gsub('[%z\1-\31\127]',' '))end
local function dev(v)return type(v)=='string' and #v<=64 and v:match('^[%w_.:@%-]+$') and v or nil end
local function mac(v)
 if type(v)~='string' then return nil end;v=v:lower()
 if not v:match('^%x%x:%x%x:%x%x:%x%x:%x%x:%x%x$')or v=='00:00:00:00:00:00' or tonumber(v:sub(1,2),16)%2==1 then return nil end
 return v
end
local function ip(v)
 if type(v)~='string' or #v>45 then return nil end
 if v:find(':',1,true) then return v:match('^[%x:]+$') and not v:find(':::',1,true) and v:lower() or nil end
 local a,b,c,d=v:match('^(%d+)%.(%d+)%.(%d+)%.(%d+)$');if a and tonumber(a)<256 and tonumber(b)<256 and tonumber(c)<256 and tonumber(d)<256 then return v end
end
local function sorted(t)local a={};for k in pairs(t)do a[#a+1]=k end;table.sort(a,function(x,y)return tostring(x)<tostring(y)end);return a end
local function has(t,x)for _,v in ipairs(list(t))do if v==x then return true end end;return false end
M.dev=dev;M.mac=mac;M.ip=ip
function M.build(s)
 s=obj(s);local now=tonumber(s.at)or 0
 local out={version='1.9.66-r25',schema_version=1,status='ok',sampled_at=now,nodes={},partial=s.partial==true,capabilities=obj(s.capabilities),warnings={},limits={nodes=192,clients=96},manual=false}
 local nodes,devices,localMacs,clients={},{},{},{}
 local function add(n)
  if nodes[n.id]then return nodes[n.id]end
  if #out.nodes>=192 then out.partial=true;return nil end
  n.info=n.info or {};nodes[n.id]=n;out.nodes[#out.nodes+1]=n;return n
 end
 add({id='router',kind='router',label=text(obj(s.board).hostname)~='' and text(s.board.hostname)or 'OpenWrt',state='local',evidence='本机 system.board',info={model=text(obj(s.board).model),kernel=text(obj(s.board).kernel)}})
 local indices={}
 for _,v in ipairs(list(s.links))do v=obj(v);if dev(v.ifname)then if type(v.ifindex)=='number'then indices[v.ifindex]=v.ifname end end end
 local physical,virtual={},{}
 for line in (s.physical or ''):gmatch('[^\r\n]+')do
  local d,driver=line:match('^([%w_.:@%-]+)\t([^\t]*)')
  if d then virtual[d]=({virtio_net=true,vmxnet3=true,hv_netvsc=true,xen_netfront=true})[driver]or nil;physical[d]=not virtual[d]end
 end
 local count=0
 for _,v in ipairs(list(s.links))do
  v=obj(v);local name=dev(v.ifname)
  if name and name~='lo' and count<64 then
   count=count+1;local kind=obj(v.linkinfo).info_kind;local subtype=({bridge='bridge',vlan='vlan',wireguard='tunnel',tun='tunnel',vxlan='tunnel',veth='virtual',dummy='virtual'})[kind]or 'port'
   local n=add({id='if:'..name,device=name,kind=subtype,label=name,state=(v.operstate=='UP' or v.operstate=='UNKNOWN' and has(v.flags,'LOWER_UP'))and 'up' or 'unknown',link='local',evidence='内核网络设备；不是下级设备的直连证明',info={physical=physical[name]or nil,mac=mac(v.address),device_kind=text(kind),operstate=text(v.operstate),mtu=tonumber(v.mtu),vlan=tonumber(obj(obj(v.linkinfo).info_data).id)}})
   if n then n.info.nic_virtual=virtual[name];devices[name]=n;n.parent='router';n.master=dev(v.master)or indices[v.master];n.lower=dev(v.link)or indices[v.link_index];localMacs[n.info.mac or '']=true end
  elseif name and name~='lo' then out.partial=true end
 end
 for _,n in pairs(devices)do
  if n.master and devices[n.master]and n.master~=n.device then n.parent=devices[n.master].id;n.evidence='内核明确报告网桥／主设备成员关系'
  elseif n.kind=='vlan'and n.lower and devices[n.lower]then n.parent=devices[n.lower].id;n.evidence='内核明确报告 VLAN 下层设备' end
 end
 local networkDevices={}
 local function ensure(name)
  if not name or name=='lo'then return nil end
  if devices[name]then return devices[name]end
  local n=add({id='if:'..name,device=name,parent='router',kind='interface',label=name,state='unknown',link='logical',evidence='本机接口状态可见，内核设备层级资料不足',info={}});devices[name]=n;return n
 end
 for _,v in ipairs(list(obj(s.network).interface))do
  v=obj(v);local name=dev(v.interface);local d=dev(v.l3_device)or dev(v.device)
  if name and name~='loopback'and d~='lo' and d then
   local n=ensure(d)
   if n then
    networkDevices[d]=true;n.lower=n.lower or dev(v.device);n.logical=n.logical or {};n.logical[#n.logical+1]=name
    n.label=table.concat(n.logical,' / ')..' · '..d;n.info.proto=text(v.proto);n.info.netifd_device=dev(v.device);n.info.if_routes=n.info.if_routes or {};for _,route in ipairs(list(v.route))do route=obj(route);if tonumber(route.mask)==0 and (route.target=='0.0.0.0'or route.target=='::')then n.info.if_routes[#n.info.if_routes+1]={family=route.target=='::'and 'IPv6'or 'IPv4',table=type(route.table)=='number'and route.table or 'main'}end end;n.info.addresses=n.info.addresses or {}
    if type(v.up)=='boolean'then n.state=v.up and 'up'or 'down'end
    for _,f in ipairs({'ipv4-address','ipv6-address'})do for _,a in ipairs(list(v[f]))do a=obj(a);if ip(a.address)and #n.info.addresses<16 then n.info.addresses[#n.info.addresses+1]=a.address..(tonumber(a.mask)and '/'..a.mask or '')end end end
    local lower=dev(v.device)
    if d~=lower and lower and devices[lower] and n.parent=='router' then n.parent=devices[lower].id;n.link='logical';n.evidence='netifd 提供的逻辑设备／承载设备关系，不是物理接线证明'end
   end
  end
 end
 local function group(parent,key,label,evidence)
  local id='group:'..key
  return add({id=id,parent=parent or 'router',kind='group',label=label,state='unknown',link='reachability',evidence=evidence,info={}})
 end
 local function client(m)
  if not m or localMacs[m]then return nil end
  if not clients[m]then local n=0;for _ in pairs(clients)do n=n+1 end;if n>=96 then out.partial=true;return nil end
   clients[m]={mac=m,addresses={},interfaces={},sources={},name='',recent=false,wifi={}}
  end
  return clients[m]
 end
 for line in (type(s.leases)=='string'and s.leases or ''):gmatch('[^\r\n]+')do
  local expires,m,a,h=line:match('^(%d+)%s+(%S+)%s+(%S+)%s+(%S+)');local c=ip(a)and tonumber(expires)and (tonumber(expires)==0 or tonumber(expires)>now)and client(mac(m))
  if c then c.addresses[a]=true;c.sources.DHCP=true;if h~='*'then c.name=text(h,96)end;c.lease_until=tonumber(expires)end
 end
 for _,v in ipairs(list(s.neighbors))do
  v=obj(v);local d=dev(v.dev);local valid=ip(v.dst)and d and v.state~='FAILED'and v.state~='INCOMPLETE'and not has(v.state,'FAILED')and not has(v.state,'INCOMPLETE');local c=valid and client(mac(v.lladdr))
  if c and ip(v.dst)and d and v.state~='FAILED'and v.state~='INCOMPLETE'and not has(v.state,'FAILED')and not has(v.state,'INCOMPLETE')then
   c.addresses[v.dst]=true;c.interfaces[d]=true;c.sources.NEIGH=true;c.recent=c.recent or v.state=='REACHABLE'or has(v.state,'REACHABLE');c.neighbor_state=type(v.state)=='string'and text(v.state)or ''
  end
 end
 local wifiCount=0
 for _,radio in ipairs(list(s.wifi))do
  radio=obj(radio);local d=dev(radio.device)
  if d then
   local n=ensure(d)
   if n then n.kind='wifi';n.label='本机 AP · '..d;n.evidence='本机 hostapd 无线接口'
    for m,v in pairs(obj(obj(radio.data).clients))do
     v=obj(v);local c=(v.assoc==true or v.authorized==true)and client(mac(m))
     if c and (v.assoc==true or v.authorized==true)then
      c.wifi[d]=true;c.sources.HOSTAPD=true;c.authorized=v.authorized==true
      c.connection_medium='wireless';c.medium_at=now;c.medium_sources={'OpenWrt 本机 hostapd 当前客户端关联'}
      wifiCount=wifiCount+1
     end
    end
   end
  end
 end
 -- LLDP is read from an already-running local daemon. It never implies the
 -- internal port tree behind that neighbor or assigns all learned clients to it.
 local lldpCount=0
 local function neighbor(d,v)
  v=obj(v);local chassis=obj(v.chassis);local cname=sorted(chassis)[1];local ch=obj(cname and chassis[cname]);local port=obj(v.port)
  if type(chassis.name)=='string'then ch=chassis;cname=ch.name end
  local ident=text(obj(ch.id).value);local label=text(ch.name)~=''and text(ch.name)or text(cname)
  if label=='' and ident==''then return end
  local parent=devices[d];if not parent then return end
  local roles={};local caps=obj(ch.capability);if caps.type then caps={caps}end
  for _,cap in ipairs(caps)do cap=obj(cap);if cap.enabled=='on'or cap.enabled==true then if cap.type=='Wlan'then roles.wlan=true elseif cap.type=='Bridge'then roles.bridge=true end end end
  local n=add({id='lldp:'..d..':'..(ident~=''and ident or label),parent=parent.id,kind=roles.wlan and 'wifi'or 'network_device',label=label~=''and label or 'LLDP 邻居',state='neighbor',link='lldp',evidence='本机 LLDP 邻居通告；设备启用能力与终端无线关联分别判断',info={local_port=d,remote_port=text(obj(port.id).value),description=text(ch.descr,240),chassis_id=ident,mac=mac(ident),forwarding_capabilities=roles,device_role=roles.wlan and 'AP'or roles.bridge and '二层转发设备'or nil,role_evidence=(roles.wlan or roles.bridge)and 'LLDP 已启用系统能力；不等同于终端无线关联记录'or nil}})
  if n then lldpCount=lldpCount+1 end
 end
 local lldpIf=obj(obj(s.lldp).lldp).interface
 if type(lldpIf)=='table'then
  for k,v in pairs(lldpIf)do
   if dev(k)then
    if type(v)=='table'and v[1]then for _,item in ipairs(v)do neighbor(k,item)end else neighbor(k,v)end
   elseif type(v)=='table'then for d,item in pairs(v)do if dev(d)then neighbor(d,item)end end end
  end
 end
 -- Static DHCP bindings supply identity, independently of lease or link state.
 for _,host in pairs(obj(s.static_hosts))do
  if type(host)=='table' and ip(host.ip)then
   local candidates=type(host.mac)=='string'and {host.mac}or list(host.mac)
   for _,entry in ipairs(candidates)do if type(entry)=='string'then
    for value in entry:gmatch('%S+')do
     local c=client(mac(value))
     if c then
      c.static_binding=true;c.sources['DHCP 静态绑定']=true
      if not next(c.addresses)then c.addresses[host.ip]=true end
      if c.name==''and type(host.name)=='string'then c.name=text(host.name,96)end
     end
    end
   end end
  end
 end
 local fdb={}
 for _,v in ipairs(list(s.fdb))do
  v=obj(v);local m=mac(v.mac);local d=dev(v.dev)
  if m and d and not localMacs[m] and v.state~='permanent'and v.state~='static'and not has(v.flags,'self')then
   fdb[m]=fdb[m]or {};fdb[m][#fdb[m]+1]={device=d,master=dev(v.master),vlan=tonumber(v.vlan)}
  end
 end
 for _,m in ipairs(sorted(clients))do
  local c=clients[m];local parent,evidence,edge
  local radios=sorted(c.wifi)
  if #radios==1 and devices[radios[1]]then parent=devices[radios[1]].id;edge='wireless';evidence='本机 hostapd 明确报告的无线关联'
  elseif #radios>1 then local g=group('router','wifi-ambiguous','无线关联有多个候选','多无线接口记录不能武断选一个');parent=g and g.id;evidence='本轮无线关联候选不唯一';edge='reachability'
  else
   local ds=sorted(c.interfaces);local segment=#ds==1 and ensure(ds[1])or nil
   local ports={}
   if segment then
    for _,f in ipairs(fdb[m]or {})do
     local port=devices[f.device];local bridge=segment.kind=='vlan'and segment.lower or segment.device
     if port and (f.master==bridge or port.master==bridge) and (not segment.info.vlan or f.vlan==segment.info.vlan)then ports[f.device]=true end
    end
   end
   local portNames=sorted(ports)
   if segment and #portNames==1 then
    local g=group(segment.id,segment.device..':'..portNames[1],'经 '..portNames[1]..' 学习的下游','FDB 仅确认 MAC 从此端口学习，不能证明终端直连或还原下级交换机/AP 层级');parent=g and g.id;evidence='邻居接口与 FDB 桥／VLAN 条件匹配；下级物理层级未知';edge='learned'
   elseif segment then
    local g=group(segment.id,segment.device..':downstream','已发现终端 · 层级未知','仅可确认本机邻居接口，未确认终端直接连接位置');parent=g and g.id;evidence=#portNames>1 and 'FDB 出现多个端口候选，未强行匹配' or '邻居表显示可达网络，物理连接位置未知';edge='reachability'
   else
    local g=group('router','unplaced','发现的设备 · 位置未确认','仅有租约或关联网络不唯一，不能推断接在哪个端口');parent=g and g.id;evidence='租约或多个接口信息，未确定接入位置';edge='reachability'
   end
  end
  add({id='client:'..m,parent=parent or 'router',kind='client',label=c.name~=''and c.name or sorted(c.addresses)[1]or m,state=#radios==1 and (c.authorized and 'associated'or 'associated_unverified')or c.recent and 'recent'or 'unknown',link=edge or 'reachability',evidence=evidence or '位置未确认',info={mac=m,addresses=sorted(c.addresses),sources=sorted(c.sources),interfaces=sorted(c.interfaces),neighbor_state=c.neighbor_state,lease_until=c.lease_until,static_binding=c.static_binding,connection_medium=c.connection_medium,medium_at=c.medium_at,medium_sources=c.medium_sources}})
 end
 -- Bad/missing parents or malicious cycles never reach the renderer as a cycle.
 for _,n in ipairs(out.nodes)do
  if n.id~='router'then
   local seen={[n.id]=true};local p=n.parent;local depth=0
   while p and p~='router'do depth=depth+1;if not nodes[p]or seen[p]or depth>7 then n.parent='router';n.link='reachability';n.evidence='父级资料不足或循环，位置未确认';break end;seen[p]=true;p=nodes[p].parent end
   if not n.parent or n.parent==n.id then n.parent='router';n.link='reachability'end
  end
 end
 out.counts={nodes=#out.nodes,clients=0,lldp=lldpCount,wireless=wifiCount};for _,n in ipairs(out.nodes)do if n.kind=='client'then out.counts.clients=out.counts.clients+1 end end
 out.warnings={'实线：本机接口成员、本机无线关联或 LLDP 邻居；虚线：经接口学习／邻居可达，不能证明终端直接插在路由器上。','仅使用路由器本机可见信息；没有远端交换机/AP 数据时，不还原其内部端口层级。不进行主动扫描，不支持手动层级。'}
 if not s.fdb then out.warnings[#out.warnings+1]='bridge FDB 不可读：终端只按邻居接口或未知位置分组。'end
 if lldpCount==0 then out.warnings[#out.warnings+1]='本轮没有可读 LLDP 邻居，不自动虚构下级交换机或 AP。'end
 if out.partial then out.warnings[#out.warnings+1]='采集或节点数量达到上限，仅展示部分关系。'end
 return out
end
return M
