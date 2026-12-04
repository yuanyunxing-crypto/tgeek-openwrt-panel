-- Current PVE host topology, joined by unique VM NIC MACs, never guest IP/name.
local M={}
local function list(v)return type(v)=='table'and v or {}end
local function text(v)return type(v)=='string'and(v:gsub('[%z\1-\31\127]',' ')):sub(1,96)or ''end
local function name(v)return type(v)=='string'and #v<=64 and v:match('^[%w_.:@%-]+$')and v or nil end
local function mac(v)return type(v)=='string'and v:lower():match('^%x%x:%x%x:%x%x:%x%x:%x%x:%x%x$')and v:lower()or nil end
function M.merge(out,s,guestUUID)
 s=list(s);out.capabilities.pve_topology=false
 if s.available~=true or s.schema~=1 or type(s.at)~='number'or out.sampled_at<s.at or out.sampled_at-s.at>100 or s.config_fresh~=true or type(s.config_at)~='number'or out.sampled_at<s.config_at or out.sampled_at-s.config_at>100 then return out end
 if #out.nodes>=190 then out.partial=true;out.warnings[#out.warnings+1]='PVE 展开所需节点预算不足，保留当前拓扑';return out end
 local localMAC={}
 for _,n in ipairs(out.nodes)do if n.device and n.kind~='vlan'and n.kind~='bridge'and n.info.proto~='pppoe'and mac(n.info.mac)then localMAC[mac(n.info.mac)]=localMAC[mac(n.info.mac)]or {};table.insert(localMAC[mac(n.info.mac)],n)end end
 local guests,matched,identities={},{},{}
 local function uuid(v)v=type(v)=='string'and v:lower():match('^%s*([%x%-]+)%s*$');return v and #v==36 and v or nil end
 local identity=uuid(guestUUID)
 for _,g in ipairs(list(s.guests))do if type(g)=='table'and type(g.vmid)=='number'and g.vmid%1==0 and g.vmid>=1 and #guests<64 then
  local row={vmid=g.vmid,type=g.type=='lxc'and 'lxc'or 'qemu',name=text(g.name),nics={}}
  if identity and identity==uuid(g.uuid)then identities[row.type..':'..row.vmid]=row end
  for _,n in ipairs(list(g.nics))do if type(n)=='table'and mac(n.mac)and name(n.bridge)and type(n.net)=='string'and n.net:match('^net%d+$')and #row.nics<16 then
   row.nics[#row.nics+1]={net=n.net,mac=mac(n.mac),bridge=n.bridge,attached=n.attached==true,disabled=n.disabled==true,vlan=type(n.vlan)=='number'and n.vlan>=1 and n.vlan<=4094 and n.vlan%1==0 and n.vlan or nil,trunks=text(n.trunks),host_interface=name(n.host_interface)}
   if localMAC[mac(n.mac)]and n.attached==true and n.disabled~=true then matched[row.type..':'..row.vmid]=row end
  end end
  guests[#guests+1]=row
 end end
 local self,count=nil,0;for _,g in pairs(matched)do self=g;count=count+1 end
 local identified,ic=nil,0;for _,g in pairs(identities)do identified=g;ic=ic+1 end
 if ic==1 and(count==0 or count==1 and self==identified)then self=identified;count=1 elseif ic>1 or ic==1 and count>0 and self~=identified then count=0 end
 -- A different host, ambiguous MACs or a stale snapshot cannot claim this router.
 if count~=1 then out.warnings[#out.warnings+1]='PVE 当前网络资料未唯一匹配本机虚拟网卡；保留本机拓扑，不按名称/IP 猜测同机设备';return out end
 local map={};for _,n in ipairs(out.nodes)do map[n.id]=n end
 local original=map.router;local selfID='pve:vm:'..self.type..':'..self.vmid
 original.id=selfID;original.parent='router';original.kind='vm_router';original.link='hosting';original.info.pve_vm=true;original.info.vmid=self.vmid;original.info.pve_local=true
 for _,n in ipairs(out.nodes)do if n~=original and n.parent=='router'then n.parent=selfID end;if n.device then n.info.pve_local=true end end
 map.router=nil;map[selfID]=original
 local function add(n)if map[n.id]then return map[n.id]end;if #out.nodes>=192 then out.partial=true;return end;n.info=n.info or {};out.nodes[#out.nodes+1]=n;map[n.id]=n;return n end
 add({id='router',kind='hypervisor',label=(text(s.host)~=''and text(s.host)or 'PVE')..' · PVE',state='sampled',evidence='TGEEK PVE 当前网络资料；唯一 VM 网卡 MAC 或 UUID 对应本机 OpenWrt',info={pve_host=true,host=text(s.host),sampled_at=s.at,config_at=s.config_at,self_vmid=self.vmid,openwrt_node=selfID}})
 local hostInterfaces={}
 for _,i in ipairs(list(s.interfaces))do if type(i)=='table'and name(i.name)and not i.name:match('^tap%d+i%d+$')and not i.name:match('^fw[lp][nr]%d+')and not i.name:match('^veth%d+i%d+$')and #hostInterfaces<128 then
  local kind=i.kind=='bridge'and 'host_bridge'or i.kind=='vlan'and 'host_vlan'or i.physical==true and 'host_port'or 'host_interface'
  local n=add({id='pve:if:'..i.name,parent='router',kind=kind,label=i.name,state=i.up==true and 'up'or 'unknown',link='hosting',evidence='PVE 当前内核网络设备及成员关系',info={host_device=i.name,mac=mac(i.mac),addresses={},physical=i.physical==true,vlan=type(i.vlan)=='number'and i.vlan or nil,members={},sources={'TGEEK PVE 网络采集'}}})
  if n then
   for _,a in ipairs(list(i.addresses))do if type(a)=='string'and #a<=64 and a:match('^[%x:./]+$')and #n.info.addresses<16 then n.info.addresses[#n.info.addresses+1]=a end end
   for _,member in ipairs(list(i.members))do if name(member)and #n.info.members<128 then n.info.members[#n.info.members+1]=member end end
   hostInterfaces[#hostInterfaces+1]={node=n,raw=i}
  end
 end end
 for _,entry in ipairs(hostInterfaces)do
  local n,i=entry.node,entry.raw;local parent=name(i.master)or name(i.lower)
  if parent and map['pve:if:'..parent]and parent~=i.name then n.parent='pve:if:'..parent;n.link='membership'end
 end
 local drops={};out.attachment_edges=out.attachment_edges or {};local vmCount=0
 local macOwners={}
 for _,g in ipairs(guests)do for _,nic in ipairs(g.nics)do macOwners[nic.mac]=macOwners[nic.mac]or {};macOwners[nic.mac][g.type..':'..g.vmid]=true end end
 local function uniqueMAC(m)local count=0;for _ in pairs(macOwners[m]or {})do count=count+1 end;return count==1 end
 for _,g in ipairs(guests)do
  local id='pve:vm:'..g.type..':'..g.vmid;local node=map[id]
  local bridges,addresses,macs={},{},{}
  for _,nic in ipairs(g.nics)do macs[nic.mac]=true;if nic.attached and map['pve:if:'..nic.bridge]then bridges[nic.bridge]=true end end
  for _,n in ipairs(out.nodes)do if n.kind=='client'and macs[n.info.mac]then
   if uniqueMAC(n.info.mac)then for _,a in ipairs(list(n.info.addresses))do addresses[a]=true end;drops[n.id]=id else n.info.pve_ambiguous=true end
  end end
  if not node then
   local parent,bc='router',0;for b in pairs(bridges)do parent='pve:if:'..b;bc=bc+1 end;if bc~=1 then parent='router'end
   local a={};for address in pairs(addresses)do a[#a+1]=address end;table.sort(a)
   node=add({id=id,parent=parent,kind='vm',label=g.name~=''and g.name or (g.type=='lxc'and 'LXC 'or 'VM ')..g.vmid,state=bc>0 and 'sampled'or 'unknown',link=bc==1 and 'membership'or 'hosting',evidence='PVE 新鲜 VM/LXC 网卡配置；当前桥成员校验，未观测的配置不冒充活动链路',info={vmid=g.vmid,pve_vm=true,guest_type=g.type,addresses=a,sources={'TGEEK PVE 当前配置及桥成员'}}})
  end
  if node then
   vmCount=vmCount+1
   for _,nic in ipairs(g.nics)do
    local child
    if id==selfID and localMAC[nic.mac]and #localMAC[nic.mac]==1 then child=localMAC[nic.mac][1];child.info.pve_local=true;child.info.pve_net=nic.net;child.info.pve_bridge=nic.bridge;child.info.pve_vlan=nic.vlan
    else child=add({id=id..':'..nic.net,parent=id,kind='vm_nic',label=nic.net,state=nic.attached and 'sampled'or 'unknown',link='membership',evidence='PVE 虚拟网卡配置；活动状态另经当前宿主网桥成员校验',info={pve_vm=true,mac=nic.mac,bridge=nic.bridge,vlan=nic.vlan,trunks=nic.trunks,host_interface=nic.host_interface,attachment_observed=nic.attached}})end
    local bridge=map['pve:if:'..nic.bridge]
    if child and bridge and nic.attached then out.attachment_edges[#out.attachment_edges+1]={from=bridge.id,to=child.id,label='当前网桥成员'..(nic.vlan and ' · VLAN '..nic.vlan or ''),kind='membership'}end
   end
  end
 end
 local kept={};for _,n in ipairs(out.nodes)do if not drops[n.id]then if drops[n.parent]then n.parent=drops[n.parent]end;kept[#kept+1]=n end end;out.nodes=kept
 -- Containment/attachment inputs may be corrupt. Never introduce graph cycles.
 local final={};for _,n in ipairs(out.nodes)do final[n.id]=n end
 for _,n in ipairs(out.nodes)do if n.id~='router'then local seen={[n.id]=true};local p=n.parent;for _=1,32 do if not p or p=='router'then break end;if seen[p]or not final[p]then n.parent='router';n.link='hosting';break end;seen[p]=true;p=final[p].parent end end end
 out.capabilities.pve_topology=true;out.counts.pve_guests=vmCount;out.warnings[#out.warnings+1]='PVE 同机归属来自 VM 网卡 MAC 与新鲜配置；网桥附加线经当前成员校验。PCI 直通、OVS/SDN 或未提供的设备关系保留未知，不补造物理接线。'
 return out
end
return M
