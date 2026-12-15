-- Vendor snapshots are normalized to association records before reaching LuCI.
-- Only fresh, unique parents are used. Missing/changed APIs do not create links.
local M={}
local function obj(v)return type(v)=='table'and v or {}end
local function txt(v)return type(v)=='string'and(v:gsub('[%z\1-\31\127]',' ')):sub(1,96)or ''end
local function mac(v)if type(v)=='string'and v:match('^%x%x:%x%x:%x%x:%x%x:%x%x:%x%x$')then return v:lower()end end
local function ip(v)if type(v)=='string'and #v<=45 and v:match('^[%x.:]+$')then return v end end
local function medium(v)
 if type(v)~='string'then return end
 v=v:lower():gsub('[%s_%-]','')
 if v=='wireless'or v=='wifi'or v=='wlan'or v:find('802%.11')then return 'Wireless'end
 if v=='wired'or v=='ethernet'or v=='lan'or v:find('802%.3')then return 'Wired'end
end
function M.linksys(devices,backhaul,at,address)
 devices=obj(devices);backhaul=obj(backhaul)
 local out={nodes={},clients={},at=at,source='Linksys 本机 JNAP',experimental=true,address=address};local ids,controllerNode,controllerCount={},nil,0
 if devices.result~='OK'or type(obj(devices.output).devices)~='table'then return out end;out.valid=true;out.controller_online=true
 for _,d in ipairs(obj(obj(devices.output).devices))do
  if #out.nodes<16 and type(d)=='table'and type(d.nodeType)=='string'and type(d.deviceID)=='string'and #d.deviceID<=80 then
   local id=txt(d.deviceID);local addresses,macs={},{}
   for _,c in ipairs(obj(d.connections))do c=obj(c);if ip(c.ipAddress)then addresses[#addresses+1]=c.ipAddress end;if mac(c.macAddress)then macs[#macs+1]=mac(c.macAddress)end end
   for _,a in ipairs(obj(d.knownInterfaces))do a=obj(a);if mac(a.macAddress)then macs[#macs+1]=mac(a.macAddress)end end
   local parents,wireless={},{}
   for _,c in ipairs(obj(d.connections))do c=obj(c);if type(c.parentDeviceID)=='string'and c.parentDeviceID~=''then
    local pid=txt(c.parentDeviceID);parents[pid]=true
    for _,i in ipairs(obj(d.knownInterfaces))do i=obj(i);if mac(i.macAddress)==mac(c.macAddress)and medium(i.interfaceType)=='Wireless'then wireless[pid]=true end end
   end end
   local parent,pc=nil,0;for pid in pairs(parents)do parent=pid;pc=pc+1 end
   local controller=false;for _,a in ipairs(addresses)do if address and a==address then controller=true end end
   local n={id=id,name=txt(d.friendlyName),mac=macs[1],macs=macs,addresses=addresses,online=#obj(d.connections)>0,discovered=true,controller=controller,parent=pc==1 and parent or nil,wireless=pc==1 and wireless[parent]or false,backhaul_evidence=pc==1 and '领势当前节点连接记录中的唯一 parentDeviceID'or nil,source=out.source}
   ids[id]=n;if controller then controllerNode=id;controllerCount=controllerCount+1 end;out.nodes[#out.nodes+1]=n
  end
 end
 if controllerCount==1 then
  local root=ids[controllerNode];root.online=true;root.controller=true
 else
  controllerNode='linksys-controller:'..(address or 'configured')
  local root={id=controllerNode,name='Linksys 控制器',addresses=address and {address}or {},online=true,controller=true,discovered=true,source=out.source}
  ids[controllerNode]=root;out.nodes[#out.nodes+1]=root
 end
 if backhaul.result=='OK'then for _,b in ipairs(obj(obj(backhaul.output).backhaulDevices))do
  b=obj(b);local n=ids[txt(b.deviceUUID or b.deviceID)];local parent
  if n then
   n.backhaul_current=true;n.online=true
   if ip(b.parentIPAddress)then
    for _,p in ipairs(out.nodes)do for _,a in ipairs(p.addresses)do if a==b.parentIPAddress then if parent then parent=false;break else parent=p end end end end
   end
   if parent and parent~=n then n.parent=parent.id;n.wireless=medium(b.connectionType)=='Wireless';n.backhaul_evidence='领势本轮 GetBackhaulInfo 回程记录；父节点管理地址唯一对应'end
  end
 end end
 for _,d in ipairs(obj(obj(devices.output).devices))do if #out.clients<96 and type(d)=='table'and not d.nodeType then
  local types={};for _,i in ipairs(obj(d.knownInterfaces))do i=obj(i);if mac(i.macAddress)then types[mac(i.macAddress)]=medium(i.interfaceType) end end
  for _,c in ipairs(obj(d.connections))do c=obj(c);local m=mac(c.macAddress);local pid=type(c.parentDeviceID)=='string'and txt(c.parentDeviceID)or ''
   local media=m and types[m] or medium(c.connectionType or c.interfaceType or c.medium or c.linkType)
   if c.wireless==true then media='Wireless' elseif c.wireless==false and not media then media='Wired' end
   if m and pid~=''and(media=='Wireless'or media=='Wired')then
    local parent=ids[pid]
    if parent then
     parent.online=true;parent.child_association=true
     out.clients[#out.clients+1]={mac=m,parent=parent.id,address=ip(c.ipAddress or c.ip),name=txt(c.friendlyName or d.friendlyName),wireless=media=='Wireless',source='领势本轮客户端连接记录'}
    elseif media=='Wireless' then
     out.clients[#out.clients+1]={mac=m,address=ip(c.ipAddress or c.ip),name=txt(c.friendlyName or d.friendlyName),wireless=true,source='领势本轮客户端无线记录；AP 父级未唯一匹配'}
    end
   end
  end
 end end
 return out
end
function M.xiaomi(devices,info,at,address,status)
 devices=obj(devices);info=obj(info);status=obj(status);local hw=obj(status.hardware)
 local out={nodes={},clients={},at=at,source='小米 MiWiFi 本机只读 API',experimental=true}
 local root=mac(devices.mac)or mac(hw.mac)
 if devices.code~=0 or type(devices.list)~='table' or not root then return out end
 out.valid=true
 local model=txt(hw.displayName)~=''and txt(hw.displayName)or txt(info.displayName)~=''and txt(info.displayName)or txt(hw.platform)~=''and txt(hw.platform)or txt(info.hardware)~=''and txt(info.hardware)or txt(info.model)
 local firmware=txt(hw.version)~=''and txt(hw.version)or txt(info.romversion)
 out.nodes[#out.nodes+1]={id=root,mac=root,name=txt(info.routername)~=''and txt(info.routername)or model,model=model,firmware=firmware,addresses=ip(address)and {address}or {},online=true,controller=true,source=out.source}
 for _,d in ipairs(devices.list)do d=obj(d);local m=mac(d.mac)
  if m and (d.isap==1 or d.isap=='1') and (d.online==1 or d.online=='1') and #out.nodes<16 then
   local addresses={};for _,entry in ipairs(obj(d.ip))do entry=obj(entry);if ip(entry.ip)then addresses[#addresses+1]=entry.ip end end
   out.nodes[#out.nodes+1]={id=m,mac=m,name=txt(d.name)~=''and txt(d.name)or txt(d.oname),model=model,firmware=firmware,addresses=addresses,online=true,parent=root,wireless=false,backhaul_evidence='小米 MiWiFi 当前 Mesh 节点表；实际有线回程端口以交换机数据确认',source=out.source}
  end
 end
 for _,d in ipairs(devices.list)do d=obj(d);local m=mac(d.mac);local medium=tonumber(d.type)
  if m and d.isap~=1 and d.isap~='1' and (d.online==1 or d.online=='1') and #out.clients<192 and (medium==0 or medium==1 or medium==2 or medium==3)then
   local address;for _,entry in ipairs(obj(d.ip))do entry=obj(entry);if (entry.active==1 or entry.active=='1')and ip(entry.ip)then address=entry.ip;break end end
   if not address then for _,entry in ipairs(obj(d.ip))do entry=obj(entry);if ip(entry.ip)then address=entry.ip;break end end end
   out.clients[#out.clients+1]={mac=m,parent=root,address=address,name=txt(d.name)~=''and txt(d.name)or txt(d.oname),wireless=medium~=0,source=out.source}
  end
 end
 return out
end
function M.asus(nodes,clients,at,current)
 local out={nodes={},clients={},at=at,source='ASUS 本机只读客户端表',experimental=true};local ids={}
 for _,d in ipairs(obj(obj(nodes).get_cfg_clientlist))do d=obj(d);local m=mac(d.mac)
  if m and #out.nodes<16 then local n={id=m,mac=m,name=txt(d.alias),addresses=ip(d.ip)and {d.ip}or {},online=false,hint_online=d.online=='1'or d.online==1,source=out.source};ids[m]=n;out.nodes[#out.nodes+1]=n end
 end
 -- get_allclientlist is the per-node station snapshot, not the historical name list.
 if type(obj(clients).get_allclientlist)=='table'then out.valid=true end
 for parent,bands in pairs(obj(obj(clients).get_allclientlist))do local p=ids[mac(parent)or '']
  if true then for band,stations in pairs(obj(bands))do
   if band=='2G'or band=='5G'or band=='5G1'or band=='5G2'or band=='6G'then for key,c in pairs(obj(stations))do
    local m=mac(key);c=obj(c)
    local offline=c.isOnline==0 or c.isOnline=='0' or c.isOnline==false or c.online==0 or c.online=='0' or c.online==false
    if m and not ids[m]and #out.clients<96 and not offline then out.clients[#out.clients+1]={mac=m,parent=p and p.id or mac(parent),address=ip(c.ip),name=txt(c.name),wireless=true,band=band,source='ASUS AiMesh 无线关联表'}end
   end end
  end end
 end
 -- ASUS get_clientlist rows remain hints; they are not current attachment evidence.
 local rows=obj(obj(current).get_clientlist);if type(obj(current).get_clientlist)=='table'then out.valid=true end
 out.pending_clients={}
 for key,c in pairs(rows)do c=obj(c);local m=mac(c.mac)or mac(key);local online=c.isOnline=='1'or c.isOnline==1 or c.online=='1'or c.online==1
  if m and online and #out.pending_clients<192 then
   out.pending_clients[#out.pending_clients+1]={mac=m,address=ip(c.ip),name=txt(c.nickName)~=''and txt(c.nickName)or txt(c.name),source='ASUS 客户端表 · 在线标记待确认'}
  end
 end
 return out
end
function M.merge(out,snapshots,contains)
 local map,macs={},{};for _,n in ipairs(out.nodes)do map[n.id]=n;if n.info.mac then macs[n.info.mac]=macs[n.info.mac]or {};table.insert(macs[n.info.mac],n)end end
 local proposals,readable,pending={},0,{}
 local function add(n)if #out.nodes>=192 then out.partial=true;return end;out.nodes[#out.nodes+1]=n;map[n.id]=n;return n end
 for _,s in ipairs(obj(snapshots))do s=obj(s);if type(s.at)=='number'and out.sampled_at>=s.at and out.sampled_at-s.at<=90 and (#obj(s.nodes)>0 or #obj(s.pending_clients)>0) then
  readable=readable+1;local ids={}
  if s.controller_online then
   local target_ap,target_count=nil,0
   if type(s.controller_address)=='string' then
    for _,candidate in ipairs(out.nodes)do if candidate.kind=='wifi' then
     for _,address in ipairs(obj(candidate.info.addresses))do if address==s.controller_address then target_ap=candidate;target_count=target_count+1;break end end
    end end
   end
   if target_count==1 then
    target_ap.state='sampled';target_ap.evidence='领势 JNAP 本轮登录成功，管理地址唯一对应此 AP';target_ap.info.linksys_controller={source='领势 JNAP 登录成功',at=s.at}
   elseif target_count==0 then
    local r=map.router;if not r then for _,candidate in ipairs(out.nodes)do if candidate.kind=='router'then r=candidate;break end end end
    if r then r.state='sampled';r.evidence='领势控制器本轮 JNAP 登录成功';r.info.linksys_controller={source='领势 JNAP 登录成功',at=s.at}end
   end
  end
  if type(s.pending_clients)=='table' then for _,hint in ipairs(s.pending_clients)do local m=mac(hint.mac);if m then pending[m]={hint=hint,at=s.at,source=hint.source or s.source}end end end
  for _,a in ipairs(s.nodes)do if a.discovered or a.online or a.hint_online then
   local id=txt(a.id);local matches={};local ambiguous_controller=false
   local aliases={};local function addAlias(value)local m=mac(value);if m then aliases[m]=true end end
   for _,value in ipairs(obj(a.macs))do addAlias(value)end
   addAlias(a.mac);addAlias(a.management_mac);addAlias(a.chassis_id);addAlias(a.chassis_mac)
   local function hasAlias(value)local m=mac(value);return m and aliases[m]or false end
   for _,n in ipairs(out.nodes)do if n.kind=='client'or n.kind=='network_device'or n.kind=='wifi'then
    local found=hasAlias(n.id)or hasAlias(n.info.mac)or hasAlias(n.info.chassis_id)or hasAlias(n.info.ap_management_mac)
    for _,x in ipairs(obj(n.info.addresses))do for _,y in ipairs(obj(a.addresses))do if x==y then found=true end end end
    if found then matches[n.id]=n end
   end end
   if a.controller then
    local target_ap,target_count=nil,0
    if type(s.controller_address)=='string' then
     for _,n in ipairs(out.nodes)do if n.kind=='wifi' then
      local exact=false;for _,address in ipairs(obj(n.info.addresses))do if address==s.controller_address then exact=true;break end end
      if exact then target_ap=n;target_count=target_count+1 end
     end end
    end
    if target_count==1 then
     matches={[target_ap.id]=target_ap}
    else
     local wifi,wifi_count=nil,0
     for _,n in pairs(matches)do if n.kind=='wifi'then wifi=n;wifi_count=wifi_count+1 end end
     if wifi_count==1 then matches={[wifi.id]=wifi}
     elseif wifi_count==0 and target_count==0 then
      local r=map.router;if not r then for _,candidate in ipairs(out.nodes)do if candidate.kind=='router'then r=candidate;break end end end
      if r then matches[r.id]=r end
     elseif wifi_count>1 or target_count>1 then matches={};ambiguous_controller=true end
    end
   end
   local candidate,count=nil,0;for _,n in pairs(matches)do candidate=n;count=count+1 end
   if count<=1 and not ambiguous_controller then
    local n=candidate
    if not n and a.discovered then
     local parent='router'
     if mac(a.mac)then
      local parents={};for _,p in ipairs(out.nodes)do if p.device and p.info.role=='access'then for _,prefix in ipairs(obj(p.info.addresses))do for _,address in ipairs(obj(a.addresses))do if contains(prefix,address)then parents[p.id]=true end end end end end
      local pc=0;for pid in pairs(parents)do parent=pid;pc=pc+1 end;if pc~=1 then parent='router'end
     end
     local key=id:gsub('[^%w_.%-]','-')
     n=add({id='ap:linksys:'..key,parent=parent,kind='wifi',label=a.name~=''and a.name or 'Linksys Mesh 节点',state='unknown',link='membership',evidence='领势当前节点记录；尚无在线证据',info={mac=mac(a.mac),addresses=obj(a.addresses),sources={s.source}}})
    end
    if n then
     if a.controller and n.kind=='router' then
      n.info.linksys_controller={source='领势 JNAP 登录成功',at=s.at};n.evidence='领势控制器本轮 JNAP 登录成功';ids[id]=n
     else
      if n.kind~='router'then n.kind='wifi'end
      n.info.ap_source=s.source;n.info.experimental=true;n.info.sampled_at=s.at
      local managementMac=mac(a.management_mac or a.mac)
      if managementMac then n.info.ap_management_mac=managementMac end
      local chassisMac=mac(a.chassis_id or a.chassis_mac)
      if chassisMac then n.info.chassis_id=chassisMac end
      if a.name~=''then n.label=a.name end
      local active=a.online or a.backhaul_current or a.management_reachable or a.child_association or a.controller
      for _,known in ipairs(out.nodes)do if known.id~=n.id and mac(a.mac)and known.info.mac==mac(a.mac)and(known.state=='recent'or known.state=='neighbor'or known.state=='local'or known.state=='up'or known.state=='sampled'or known.state=='associated')then active=true end end
      if active and n.kind~='router'then n.state='sampled';n.info.ap_evidence=a.management_reachable and 'Mesh 节点管理地址定向探测有响应'or a.backhaul_current and '领势本轮回程记录'or a.child_association and '新鲜终端关联映射到此节点'or a.online and '领势本轮节点连接记录'or n.evidence end
      if a.hint_online and not active then n.state='asus_unverified';n.info.asus_pending={source='ASUS 节点在线标记待确认',at=s.at}end
      ids[id]=n
     end
    end
   end
  end end
  for _,a in ipairs(s.nodes)do
   local n,p=ids[a.id],ids[a.parent]
   if n and n~=p then
    local port=map[n.info.switch_port] or (n.info.local_port and map['if:'..n.info.local_port])
    local currentParent=map[n.parent]
    local located=currentParent and currentParent.kind=='switch_port' and (n.link=='lldp'or n.link=='learned'or n.link=='local'or n.link=='inference') and not a.wireless
    if located then
     n.info.ap_uplink_pending=nil;n.info.ap_uplink_port=currentParent.id;n.info.ap_uplink_switch=currentParent.parent
     if n.link=='lldp' then
      n.info.ap_uplink_lldp=true;n.info.ap_uplink_lldp_at=s.at
      n.info.ap_uplink_evidence_source='交换机 LLDP chassis MAC 唯一匹配'
      n.evidence='交换机 LLDP 邻居 MAC 与 AP 管理/机箱 MAC 唯一匹配到此物理端口'
     end
    elseif p and not a.wireless and port then
     n.parent=port.id;n.link='learned'
     n.info.ap_uplink_pending=nil;n.info.ap_uplink_at=s.at
     n.evidence='AP 管理记录报告有线上联；动态 MAC 转发表定位端口下游'
    elseif p then
     n.parent=p.id;n.link=a.wireless and 'wireless'or 'membership'
     n.evidence=txt(a.backhaul_evidence);n.info.backhaul=true
     if not a.wireless then
      n.info.ap_uplink_pending=true;n.info.ap_uplink_at=s.at
      n.evidence='AP/Mesh 节点已识别；当前没有唯一动态 FDB、LLDP 或上联端口证据'
     end
    elseif n.kind=='wifi' and not a.wireless then
     n.info.ap_uplink_pending=true;n.info.ap_uplink_at=s.at
     n.evidence='AP/Mesh 节点已识别；当前没有唯一 AP 父级或上联端口证据'
    end
   end
  end
  for _,c in ipairs(obj(s.clients))do
   local p=ids[c.parent];local m=mac(c.mac)
   if not p then
    local pm=mac(c.parent);local found,count=nil,0
    if pm then for _,candidate in ipairs(out.nodes)do
     if candidate.kind=='wifi' and (mac(candidate.info.mac)==pm or mac(candidate.id)==pm)then found=candidate;count=count+1 end
    end end
    if count==1 then p=found end
   end
   if p and m then proposals[m]=proposals[m]or {};proposals[m][p.id]={client=c,parent=p,at=s.at}end
  end
 end end
 for m,ps in pairs(proposals)do local one,count=nil,0;for _,p in pairs(ps)do one=p;count=count+1 end
  local existing=macs[m]or {};if count==1 and #existing<=1 then
   local n=existing[1];if not n then local c=one.client;n=add({id='client:'..m,kind='client',label=c.name~=''and c.name or c.address or m,state='associated',info={mac=m,addresses=c.address and {c.address}or {},sources={c.source},remote_only=true}})end
   if one.parent.kind=='wifi' then
    one.parent.state='sampled';one.parent.info.asus_pending=nil
    one.parent.info.ap_evidence='新鲜终端关联记录映射到该 Mesh 节点'
    one.parent.evidence='新鲜终端关联记录确认该 Mesh 节点在线'
    one.parent.info.active_children=(one.parent.info.active_children or 0)+1
    one.parent.info.association_at=one.at
   end
   if n and n.kind=='client' then
    local currentAssociation=n.info.ap_association==true and type(n.info.association_at)=='number' and one.at>=n.info.association_at and one.at-n.info.association_at<=90
    if currentAssociation and n.parent~=one.parent.id then
     n.info.ap_reported_parent=one.parent.id;n.info.ap_reported_at=one.at;n.info.ap_reported_source=one.client.source
    else
     if not n.info.local_wifi_parent and n.link=='wireless' then
      for _,source in ipairs(obj(n.info.sources))do if source=='HOSTAPD' then n.info.local_wifi_parent=n.parent;break end end
     end
     n.parent=one.parent.id;n.link=one.client.wireless and 'wireless'or 'learned';n.state=one.client.wireless and 'associated'or 'sampled';n.evidence=one.client.source..' 当前连接记录，MAC 与父节点唯一对应';n.info.ap_association=true;n.info.association_at=one.at;n.info.medium_at=one.at;n.info.connection_medium=one.client.wireless and 'wireless'or 'wired';n.info.medium_sources={one.client.source};n.info.band=one.client.band
    end
   end
  elseif #existing==1 then existing[1].info.ap_ambiguous=true end
 end
 for m,row in pairs(pending)do
  local matches=macs[m]or {}
  if #matches==1 then
   local n=matches[1]
   local currentAt=math.max(tonumber(n.info.association_at)or 0,tonumber(n.info.medium_at)or 0)
   local currentWireless=n.info.connection_medium=='wireless' and currentAt>0 and currentAt<=row.at and row.at-currentAt<=90
   if currentWireless then n.info.asus_pending=nil
   else n.info.asus_pending={source='ASUS 客户端表 · 在线标记待确认',at=row.at} end
  elseif #matches==0 and #out.nodes<192 then
   local h=row.hint
   local n=add({id='client:'..m,parent='router',kind='client',label=h.name~=''and h.name or h.address or m,state='asus_unverified',link='reachability',evidence='ASUS 在线标记待确认；未作为当前在线或接入依据',info={mac=m,addresses=h.address and {h.address}or {},asus_pending={source=row.source,at=row.at}}})
   if n then macs[m]={n}end
  end
 end
 out.capabilities.remote_ap=readable>0;out.counts.readable_aps=readable
 return out
end
return M
