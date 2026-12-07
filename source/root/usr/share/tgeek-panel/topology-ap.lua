-- Vendor snapshots are normalized to association records before reaching LuCI.
-- Only fresh, unique parents are used. Missing/changed APIs do not create links.
local M={}
local function obj(v)return type(v)=='table'and v or {}end
local function txt(v)return type(v)=='string'and(v:gsub('[%z\1-\31\127]',' ')):sub(1,96)or ''end
local function mac(v)
 if type(v)~='string'then return end
 local raw=v:lower():gsub('[.:%-]','')
 if #raw~=12 or not raw:match('^%x+
local function ip(v)if type(v)=='string'and #v<=45 and v:match('^[%x.:]+$')then return v end end
function M.linksys(devices,backhaul,at)
 devices=obj(devices);backhaul=obj(backhaul)
 local out={nodes={},clients={},at=at,source='Linksys 本机 JNAP',experimental=true};local ids={}
 if devices.result~='OK'then return out end;out.valid=true
 for _,d in ipairs(obj(obj(devices.output).devices))do if #out.nodes<16 and type(d)=='table'and type(d.nodeType)=='string'and type(d.deviceID)=='string'and #d.deviceID<=80 then
  local addresses,macs={},{};for _,c in ipairs(obj(d.connections))do c=obj(c);if ip(c.ipAddress)then addresses[#addresses+1]=c.ipAddress end;if mac(c.macAddress)then macs[#macs+1]=mac(c.macAddress)end end
  for _,a in ipairs(obj(d.knownInterfaces))do a=obj(a);if mac(a.macAddress)then macs[#macs+1]=mac(a.macAddress)end end
  local parents={};local wireless={};for _,c in ipairs(obj(d.connections))do c=obj(c);if type(c.parentDeviceID)=='string'then parents[txt(c.parentDeviceID)]=true;for _,i in ipairs(obj(d.knownInterfaces))do i=obj(i);if i.macAddress==c.macAddress and i.interfaceType=='Wireless'then wireless[txt(c.parentDeviceID)]=true end end end end;local parent,pc=nil,0;for id in pairs(parents)do parent=id;pc=pc+1 end
  if macs[1]then local n={id=txt(d.deviceID),name=txt(d.friendlyName),mac=macs[1],addresses=addresses,online=#obj(d.connections)>0,parent=pc==1 and parent or nil,wireless=pc==1 and wireless[parent]or false,backhaul_evidence=pc==1 and 'JNAP 当前节点连接的唯一 parentDeviceID'or nil,source=out.source};ids[n.id]=n;out.nodes[#out.nodes+1]=n end
 end end
 if backhaul.result=='OK'then for _,b in ipairs(obj(obj(backhaul.output).backhaulDevices))do b=obj(b);local n=ids[txt(b.deviceUUID or b.deviceID)];local parent
  if n and ip(b.parentIPAddress)then for _,p in ipairs(out.nodes)do for _,a in ipairs(p.addresses)do if a==b.parentIPAddress then if parent then parent=false;break else parent=p end end end end
   if parent and parent~=n and n.parent==parent.id then n.parent=parent.id;n.wireless=b.connectionType=='Wireless';n.backhaul_evidence='JNAP backhaul parentIPAddress 与节点地址唯一对应'end
  end
 end end
 for _,d in ipairs(obj(obj(devices.output).devices))do if #out.clients<96 and type(d)=='table'and not d.nodeType then
  local types={};for _,i in ipairs(obj(d.knownInterfaces))do i=obj(i);if mac(i.macAddress)then types[mac(i.macAddress)]=i.interfaceType end end
  for _,c in ipairs(obj(d.connections))do c=obj(c);local m=mac(c.macAddress);local parent=ids[txt(c.parentDeviceID)]
   if m and (not parent or parent.online)and(types[m]=='Wireless'or types[m]=='Wired')then out.clients[#out.clients+1]={mac=m,parent=parent and parent.id or txt(c.parentDeviceID),address=ip(c.ipAddress),name=txt(d.friendlyName),wireless=types[m]=='Wireless',source=out.source}end
  end
 end end
 return out
end
function M.ruijie(body,at)
 local out={nodes={},clients={},at=at,source='锐捷 AC 当前 AP 汇总',experimental=true,valid=false}
 if type(body)~='string'or #body>131072 then return out end
 local header=false
 for line in body:gmatch('[^\\r\\n]+')do
  local low=line:lower():gsub('%s+',' ')
  if low:find('ap name',1,true)and low:find('mac address',1,true)and low:find('state',1,true)then header=true
  elseif header then
   local tokens={};for token in line:gmatch('%S+')do tokens[#tokens+1]=token end
   local m,mi,addr
   for i,token in ipairs(tokens)do local v=mac(token);if v then m=v;mi=i elseif ip(token)and token:match('^%d+%.%d+%.%d+%.%d+ devices=obj(devices);info=obj(info);status=obj(status);local hw=obj(status.hardware)
 local out={nodes={},clients={},at=at,source='小米 MiWiFi 本机只读 API',experimental=true};local root=mac(devices.mac)or mac(hw.mac)
 if devices.code~=0 or type(devices.list)~='table' or not root then return out end
 out.valid=true
 local model=txt(hw.displayName)~=''and txt(hw.displayName)or txt(info.displayName)~=''and txt(info.displayName)or txt(hw.platform)~=''and txt(hw.platform)or txt(info.hardware)~=''and txt(info.hardware)or txt(info.model)
 local firmware=txt(hw.version)~=''and txt(hw.version)or txt(info.romversion)
 out.nodes[#out.nodes+1]={id=root,mac=root,name=txt(info.routername)~=''and txt(info.routername)or model,model=model,firmware=firmware,addresses=ip(address)and {address}or {},online=true,source=out.source}
 for _,d in ipairs(devices.list)do d=obj(d);local m=mac(d.mac)
  if m and (d.isap==1 or d.isap=='1') and #out.nodes<16 then
   local addresses={};for _,entry in ipairs(obj(d.ip))do entry=obj(entry);if ip(entry.ip)then addresses[#addresses+1]=entry.ip end end
   local online=d.online==1 or d.online=='1'
   local n={id=m,mac=m,name=txt(d.name)~=''and txt(d.name)or txt(d.oname),model=model,firmware=firmware,addresses=addresses,online=online,source=out.source}
   if online then out.nodes[#out.nodes+1]=n end
  end
 end
 for _,d in ipairs(devices.list)do d=obj(d);local m=mac(d.mac);local medium=tonumber(d.type)
  if m and d.isap~=1 and d.isap~='1' and (d.online==1 or d.online=='1') and #out.clients<192 and (medium==0 or medium==1 or medium==2 or medium==3)then
   local address;for _,entry in ipairs(obj(d.ip))do entry=obj(entry);if (entry.active==1 or entry.active=='1')and ip(entry.ip)then address=entry.ip;break end end
   if not address then for _,entry in ipairs(obj(d.ip))do entry=obj(entry);if ip(entry.ip)then address=entry.ip;break end end end
   out.clients[#out.clients+1]={mac=m,address=address,name=txt(d.name)~=''and txt(d.name)or txt(d.oname),wireless=medium~=0,source=out.source}
  end
 end
 return out
end
function M.asus(nodes,clients,at,current)
 local out={nodes={},clients={},at=at,source='ASUS 本机只读客户端表',experimental=true};local ids={}
 for _,d in ipairs(obj(obj(nodes).get_cfg_clientlist))do d=obj(d);local m=mac(d.mac)
  if m and #out.nodes<16 then local n={id=m,mac=m,name=txt(d.alias)~=''and txt(d.alias)or txt(d.ui_model_name)~=''and txt(d.ui_model_name)or txt(d.model_name),model=txt(d.ui_model_name)~=''and txt(d.ui_model_name)or txt(d.model_name),firmware=txt(d.fwver),level=txt(d.level),addresses=ip(d.ip)and {d.ip}or {},online=d.online=='1'or d.online==1,source=out.source};ids[m]=n;out.nodes[#out.nodes+1]=n end
 end
 -- get_allclientlist is the per-node station snapshot, not the historical name list.
 if type(obj(clients).get_allclientlist)=='table'then out.valid=true end
 for parent,bands in pairs(obj(obj(clients).get_allclientlist))do local p=ids[mac(parent)or '']
  if not p or p.online then for band,stations in pairs(obj(bands))do
   if band=='2G'or band=='5G'or band=='5G1'or band=='5G2'or band=='6G'then for key,c in pairs(obj(stations))do
    local m=mac(key);c=obj(c)
    local offline=c.isOnline==0 or c.isOnline=='0' or c.isOnline==false or c.online==0 or c.online=='0' or c.online==false
    if m and not ids[m]and #out.clients<96 and not offline then out.clients[#out.clients+1]={mac=m,parent=p and p.id or mac(parent),address=ip(c.ip),name=txt(c.name),wireless=true,band=band,source='ASUS AiMesh 无线关联表'}end
   end end
  end end
 end
 -- The current client list can identify medium even without an AiMesh parent.
 -- Require an explicit online bit and a numeric interface value. Historical
 -- names, missing flags and an absent wireless row are not wired evidence.
 local rows=obj(obj(current).get_clientlist);if type(obj(current).get_clientlist)=='table'then out.valid=true end
 for key,c in pairs(rows)do c=obj(c);local m=mac(c.mac)or mac(key);local online=c.isOnline=='1'or c.isOnline==1 or c.online=='1'or c.online==1
  local wl=tonumber(c.isWL or c.wireless)
  if m and online and wl and wl>=0 and wl<=16 and wl%1==0 and not ids[m]and #out.clients<192 then out.clients[#out.clients+1]={mac=m,parent=mac(c.amesh_papMac),address=ip(c.ip),name=txt(c.nickName)~=''and txt(c.nickName)or txt(c.name),wireless=wl>0,source='ASUS 客户端表 · 在线标记',unverified=true}end
 end
 return out
end
function M.merge(out,snapshots,contains)
 local map,macs={},{};for _,n in ipairs(out.nodes)do map[n.id]=n;if n.info.mac then macs[n.info.mac]=macs[n.info.mac]or {};table.insert(macs[n.info.mac],n)end end
 local proposals,readable={},0
 local function add(n)if #out.nodes>=192 then out.partial=true;return end;out.nodes[#out.nodes+1]=n;map[n.id]=n;return n end
 for _,s in ipairs(obj(snapshots))do s=obj(s);if type(s.at)=='number'and out.sampled_at>=s.at and out.sampled_at-s.at<=90 and #obj(s.nodes)>0 then
  readable=readable+1;local ids={}
  for _,a in ipairs(s.nodes)do if a.online and mac(a.mac)then
   local matches={};for _,n in ipairs(out.nodes)do if n.kind=='client'or n.kind=='network_device'or n.kind=='wifi'then
    local found=n.info.mac==a.mac;for _,x in ipairs(obj(n.info.addresses))do for _,y in ipairs(obj(a.addresses))do if x==y then found=true end end end;if found then matches[n.id]=n end
   end end
   local candidate,count=nil,0;for _,n in pairs(matches)do candidate=n;count=count+1 end
   if count<=1 then
    local n=candidate
    if not n then
     local parents={};for _,p in ipairs(out.nodes)do if p.device and p.info.role=='access'then for _,prefix in ipairs(obj(p.info.addresses))do for _,address in ipairs(obj(a.addresses))do if contains(prefix,address)then parents[p.id]=true end end end end end
     local parent,pc='router',0;for id in pairs(parents)do parent=id;pc=pc+1 end
     if pc==1 then n=add({id='ap:'..a.mac,parent=parent,kind='wifi',label=a.name~=''and a.name or '无线 AP',state='sampled',link='subnet',evidence='本机 AP API 及唯一接入网段；上联接线未确认',info={mac=a.mac,addresses=a.addresses,sources={s.source}}})end
    end
    if n then n.kind='wifi';n.info.ap_source=s.source;n.info.experimental=true;n.info.sampled_at=s.at;if a.name~=''then n.label=a.name end;ids[a.id]=n end
   end
  end end
  for _,a in ipairs(s.nodes)do
   local n,p=ids[a.id],ids[a.parent]
   if n then
    -- The vendor's current node table is direct online evidence. Promote a
    -- matching discovered AP even when the base topology only knew its MAC/IP.
    n.state='sampled'
    n.info.ap_online=true;n.info.ap_online_at=s.at
    n.info.ap_model=txt(a.model);n.info.ap_firmware=txt(a.firmware)
    n.info.mesh_level=txt(a.level)
    if a.name~=''then n.label=a.name end
    -- For Ethernet mesh, a unique live switch FDB port is stronger than a
    -- vendor parent guess. This works even when the vendor API omits parent ID.
    local port=map[n.info.switch_port] or (n.info.local_port and map['if:'..n.info.local_port])
    if not a.wireless and port and port.kind=='switch_port' then
     n.parent=port.id;n.link='learned'
     n.info.backhaul=nil
     n.evidence='AP 当前在线；交换机动态 MAC 转发表将 AP 管理 MAC 唯一定位到此端口（有线 Mesh）'
    elseif p and n~=p then
     n.parent=p.id;n.link=a.wireless and 'wireless'or 'membership'
     n.evidence=txt(a.backhaul_evidence);n.info.backhaul=a.wireless and true or nil
    end
   end
  end
  for _,c in ipairs(obj(s.clients))do local p=ids[c.parent];local m=mac(c.mac)
   if p and m and c.unverified~=true then proposals[m]=proposals[m]or {};proposals[m][p.id]={client=c,parent=p,at=s.at}end
  end
 end end
 for m,ps in pairs(proposals)do local one,count=nil,0;for _,p in pairs(ps)do one=p;count=count+1 end
  local existing=macs[m]or {};if count==1 and #existing<=1 then
   local n=existing[1];if not n then local c=one.client;n=add({id='client:'..m,kind='client',label=c.name~=''and c.name or c.address or m,state='associated',info={mac=m,addresses=c.address and {c.address}or {},sources={c.source},remote_only=true}})end
   if n and n.kind=='client'and n.link~='wireless'then n.parent=one.parent.id;n.link=one.client.wireless and 'wireless'or 'learned';n.state=one.client.wireless and 'associated'or 'sampled';n.evidence=one.client.source..' 当前连接记录，MAC 与父节点唯一对应';n.info.ap_association=true;n.info.association_at=one.at;n.info.band=one.client.band end
  elseif #existing==1 then existing[1].info.ap_ambiguous=true end
 end
 out.capabilities.remote_ap=readable>0;out.counts.readable_aps=readable
 return out
end
return M
)then return end
 return (raw:gsub('%x%x','%0:')):sub(1,-2)
end
local function ip(v)if type(v)=='string'and #v<=45 and v:match('^[%x.:]+$')then return v end end
function M.linksys(devices,backhaul,at)
 devices=obj(devices);backhaul=obj(backhaul)
 local out={nodes={},clients={},at=at,source='Linksys 本机 JNAP',experimental=true};local ids={}
 if devices.result~='OK'then return out end;out.valid=true
 for _,d in ipairs(obj(obj(devices.output).devices))do if #out.nodes<16 and type(d)=='table'and type(d.nodeType)=='string'and type(d.deviceID)=='string'and #d.deviceID<=80 then
  local addresses,macs={},{};for _,c in ipairs(obj(d.connections))do c=obj(c);if ip(c.ipAddress)then addresses[#addresses+1]=c.ipAddress end;if mac(c.macAddress)then macs[#macs+1]=mac(c.macAddress)end end
  for _,a in ipairs(obj(d.knownInterfaces))do a=obj(a);if mac(a.macAddress)then macs[#macs+1]=mac(a.macAddress)end end
  local parents={};local wireless={};for _,c in ipairs(obj(d.connections))do c=obj(c);if type(c.parentDeviceID)=='string'then parents[txt(c.parentDeviceID)]=true;for _,i in ipairs(obj(d.knownInterfaces))do i=obj(i);if i.macAddress==c.macAddress and i.interfaceType=='Wireless'then wireless[txt(c.parentDeviceID)]=true end end end end;local parent,pc=nil,0;for id in pairs(parents)do parent=id;pc=pc+1 end
  if macs[1]then local n={id=txt(d.deviceID),name=txt(d.friendlyName),mac=macs[1],addresses=addresses,online=#obj(d.connections)>0,parent=pc==1 and parent or nil,wireless=pc==1 and wireless[parent]or false,backhaul_evidence=pc==1 and 'JNAP 当前节点连接的唯一 parentDeviceID'or nil,source=out.source};ids[n.id]=n;out.nodes[#out.nodes+1]=n end
 end end
 if backhaul.result=='OK'then for _,b in ipairs(obj(obj(backhaul.output).backhaulDevices))do b=obj(b);local n=ids[txt(b.deviceUUID or b.deviceID)];local parent
  if n and ip(b.parentIPAddress)then for _,p in ipairs(out.nodes)do for _,a in ipairs(p.addresses)do if a==b.parentIPAddress then if parent then parent=false;break else parent=p end end end end
   if parent and parent~=n and n.parent==parent.id then n.parent=parent.id;n.wireless=b.connectionType=='Wireless';n.backhaul_evidence='JNAP backhaul parentIPAddress 与节点地址唯一对应'end
  end
 end end
 for _,d in ipairs(obj(obj(devices.output).devices))do if #out.clients<96 and type(d)=='table'and not d.nodeType then
  local types={};for _,i in ipairs(obj(d.knownInterfaces))do i=obj(i);if mac(i.macAddress)then types[mac(i.macAddress)]=i.interfaceType end end
  for _,c in ipairs(obj(d.connections))do c=obj(c);local m=mac(c.macAddress);local parent=ids[txt(c.parentDeviceID)]
   if m and (not parent or parent.online)and(types[m]=='Wireless'or types[m]=='Wired')then out.clients[#out.clients+1]={mac=m,parent=parent and parent.id or txt(c.parentDeviceID),address=ip(c.ipAddress),name=txt(d.friendlyName),wireless=types[m]=='Wireless',source=out.source}end
  end
 end end
 return out
end
function M.xiaomi(devices,info,at,address,status)
 devices=obj(devices);info=obj(info);status=obj(status);local hw=obj(status.hardware)
 local out={nodes={},clients={},at=at,source='小米 MiWiFi 本机只读 API',experimental=true};local root=mac(devices.mac)or mac(hw.mac)
 if devices.code~=0 or type(devices.list)~='table' or not root then return out end
 out.valid=true
 local model=txt(hw.displayName)~=''and txt(hw.displayName)or txt(info.displayName)~=''and txt(info.displayName)or txt(hw.platform)~=''and txt(hw.platform)or txt(info.hardware)~=''and txt(info.hardware)or txt(info.model)
 local firmware=txt(hw.version)~=''and txt(hw.version)or txt(info.romversion)
 out.nodes[#out.nodes+1]={id=root,mac=root,name=txt(info.routername)~=''and txt(info.routername)or model,model=model,firmware=firmware,addresses=ip(address)and {address}or {},online=true,source=out.source}
 for _,d in ipairs(devices.list)do d=obj(d);local m=mac(d.mac)
  if m and (d.isap==1 or d.isap=='1') and #out.nodes<16 then
   local addresses={};for _,entry in ipairs(obj(d.ip))do entry=obj(entry);if ip(entry.ip)then addresses[#addresses+1]=entry.ip end end
   local online=d.online==1 or d.online=='1'
   local n={id=m,mac=m,name=txt(d.name)~=''and txt(d.name)or txt(d.oname),model=model,firmware=firmware,addresses=addresses,online=online,source=out.source}
   if online then out.nodes[#out.nodes+1]=n end
  end
 end
 for _,d in ipairs(devices.list)do d=obj(d);local m=mac(d.mac);local medium=tonumber(d.type)
  if m and d.isap~=1 and d.isap~='1' and (d.online==1 or d.online=='1') and #out.clients<192 and (medium==0 or medium==1 or medium==2 or medium==3)then
   local address;for _,entry in ipairs(obj(d.ip))do entry=obj(entry);if (entry.active==1 or entry.active=='1')and ip(entry.ip)then address=entry.ip;break end end
   if not address then for _,entry in ipairs(obj(d.ip))do entry=obj(entry);if ip(entry.ip)then address=entry.ip;break end end end
   out.clients[#out.clients+1]={mac=m,address=address,name=txt(d.name)~=''and txt(d.name)or txt(d.oname),wireless=medium~=0,source=out.source}
  end
 end
 return out
end
function M.asus(nodes,clients,at,current)
 local out={nodes={},clients={},at=at,source='ASUS 本机只读客户端表',experimental=true};local ids={}
 for _,d in ipairs(obj(obj(nodes).get_cfg_clientlist))do d=obj(d);local m=mac(d.mac)
  if m and #out.nodes<16 then local n={id=m,mac=m,name=txt(d.alias)~=''and txt(d.alias)or txt(d.ui_model_name)~=''and txt(d.ui_model_name)or txt(d.model_name),model=txt(d.ui_model_name)~=''and txt(d.ui_model_name)or txt(d.model_name),firmware=txt(d.fwver),level=txt(d.level),addresses=ip(d.ip)and {d.ip}or {},online=d.online=='1'or d.online==1,source=out.source};ids[m]=n;out.nodes[#out.nodes+1]=n end
 end
 -- get_allclientlist is the per-node station snapshot, not the historical name list.
 if type(obj(clients).get_allclientlist)=='table'then out.valid=true end
 for parent,bands in pairs(obj(obj(clients).get_allclientlist))do local p=ids[mac(parent)or '']
  if not p or p.online then for band,stations in pairs(obj(bands))do
   if band=='2G'or band=='5G'or band=='5G1'or band=='5G2'or band=='6G'then for key,c in pairs(obj(stations))do
    local m=mac(key);c=obj(c)
    local offline=c.isOnline==0 or c.isOnline=='0' or c.isOnline==false or c.online==0 or c.online=='0' or c.online==false
    if m and not ids[m]and #out.clients<96 and not offline then out.clients[#out.clients+1]={mac=m,parent=p and p.id or mac(parent),address=ip(c.ip),name=txt(c.name),wireless=true,band=band,source='ASUS AiMesh 无线关联表'}end
   end end
  end end
 end
 -- The current client list can identify medium even without an AiMesh parent.
 -- Require an explicit online bit and a numeric interface value. Historical
 -- names, missing flags and an absent wireless row are not wired evidence.
 local rows=obj(obj(current).get_clientlist);if type(obj(current).get_clientlist)=='table'then out.valid=true end
 for key,c in pairs(rows)do c=obj(c);local m=mac(c.mac)or mac(key);local online=c.isOnline=='1'or c.isOnline==1 or c.online=='1'or c.online==1
  local wl=tonumber(c.isWL or c.wireless)
  if m and online and wl and wl>=0 and wl<=16 and wl%1==0 and not ids[m]and #out.clients<192 then out.clients[#out.clients+1]={mac=m,parent=mac(c.amesh_papMac),address=ip(c.ip),name=txt(c.nickName)~=''and txt(c.nickName)or txt(c.name),wireless=wl>0,source='ASUS 客户端表 · 在线标记'}end
 end
 return out
end
function M.merge(out,snapshots,contains)
 local map,macs={},{};for _,n in ipairs(out.nodes)do map[n.id]=n;if n.info.mac then macs[n.info.mac]=macs[n.info.mac]or {};table.insert(macs[n.info.mac],n)end end
 local proposals,readable={},0
 local function add(n)if #out.nodes>=192 then out.partial=true;return end;out.nodes[#out.nodes+1]=n;map[n.id]=n;return n end
 for _,s in ipairs(obj(snapshots))do s=obj(s);if type(s.at)=='number'and out.sampled_at>=s.at and out.sampled_at-s.at<=90 and #obj(s.nodes)>0 then
  readable=readable+1;local ids={}
  for _,a in ipairs(s.nodes)do if a.online and mac(a.mac)then
   local matches={};for _,n in ipairs(out.nodes)do if n.kind=='client'or n.kind=='network_device'or n.kind=='wifi'then
    local found=n.info.mac==a.mac;for _,x in ipairs(obj(n.info.addresses))do for _,y in ipairs(obj(a.addresses))do if x==y then found=true end end end;if found then matches[n.id]=n end
   end end
   local candidate,count=nil,0;for _,n in pairs(matches)do candidate=n;count=count+1 end
   if count<=1 then
    local n=candidate
    if not n then
     local parents={};for _,p in ipairs(out.nodes)do if p.device and p.info.role=='access'then for _,prefix in ipairs(obj(p.info.addresses))do for _,address in ipairs(obj(a.addresses))do if contains(prefix,address)then parents[p.id]=true end end end end end
     local parent,pc='router',0;for id in pairs(parents)do parent=id;pc=pc+1 end
     if pc==1 then n=add({id='ap:'..a.mac,parent=parent,kind='wifi',label=a.name~=''and a.name or '无线 AP',state='sampled',link='subnet',evidence='本机 AP API 及唯一接入网段；上联接线未确认',info={mac=a.mac,addresses=a.addresses,sources={s.source}}})end
    end
    if n then n.kind='wifi';n.info.ap_source=s.source;n.info.experimental=true;n.info.sampled_at=s.at;if a.name~=''then n.label=a.name end;ids[a.id]=n end
   end
  end end
  for _,a in ipairs(s.nodes)do
   local n,p=ids[a.id],ids[a.parent]
   if n then
    -- The vendor's current node table is direct online evidence. Promote a
    -- matching discovered AP even when the base topology only knew its MAC/IP.
    n.state='sampled'
    n.info.ap_online=true;n.info.ap_online_at=s.at
    n.info.ap_model=txt(a.model);n.info.ap_firmware=txt(a.firmware)
    n.info.mesh_level=txt(a.level)
    if a.name~=''then n.label=a.name end
    -- For Ethernet mesh, a unique live switch FDB port is stronger than a
    -- vendor parent guess. This works even when the vendor API omits parent ID.
    local port=map[n.info.switch_port] or (n.info.local_port and map['if:'..n.info.local_port])
    if not a.wireless and port and port.kind=='switch_port' then
     n.parent=port.id;n.link='learned'
     n.info.backhaul=nil
     n.evidence='AP 当前在线；交换机动态 MAC 转发表将 AP 管理 MAC 唯一定位到此端口（有线 Mesh）'
    elseif p and n~=p then
     n.parent=p.id;n.link=a.wireless and 'wireless'or 'membership'
     n.evidence=txt(a.backhaul_evidence);n.info.backhaul=a.wireless and true or nil
    end
   end
  end
  for _,c in ipairs(obj(s.clients))do local p=ids[c.parent];local m=mac(c.mac)
   if p and m then proposals[m]=proposals[m]or {};proposals[m][p.id]={client=c,parent=p,at=s.at}end
  end
 end end
 for m,ps in pairs(proposals)do local one,count=nil,0;for _,p in pairs(ps)do one=p;count=count+1 end
  local existing=macs[m]or {};if count==1 and #existing<=1 then
   local n=existing[1];if not n then local c=one.client;n=add({id='client:'..m,kind='client',label=c.name~=''and c.name or c.address or m,state='associated',info={mac=m,addresses=c.address and {c.address}or {},sources={c.source},remote_only=true}})end
   if n and n.kind=='client'and n.link~='wireless'then n.parent=one.parent.id;n.link=one.client.wireless and 'wireless'or 'learned';n.state=one.client.wireless and 'associated'or 'sampled';n.evidence=one.client.source..' 当前连接记录，MAC 与父节点唯一对应';n.info.ap_association=true;n.info.association_at=one.at;n.info.band=one.client.band end
  elseif #existing==1 then existing[1].info.ap_ambiguous=true end
 end
 out.capabilities.remote_ap=readable>0;out.counts.readable_aps=readable
 return out
end
return M
)then addr=token end end
   local state=(tokens[#tokens]or ''):lower()
   if m and addr and tokens[1]and tokens[1]:match('^[%w_.%-]+ devices=obj(devices);info=obj(info);status=obj(status);local hw=obj(status.hardware)
 local out={nodes={},clients={},at=at,source='小米 MiWiFi 本机只读 API',experimental=true};local root=mac(devices.mac)or mac(hw.mac)
 if devices.code~=0 or type(devices.list)~='table' or not root then return out end
 out.valid=true
 local model=txt(hw.displayName)~=''and txt(hw.displayName)or txt(info.displayName)~=''and txt(info.displayName)or txt(hw.platform)~=''and txt(hw.platform)or txt(info.hardware)~=''and txt(info.hardware)or txt(info.model)
 local firmware=txt(hw.version)~=''and txt(hw.version)or txt(info.romversion)
 out.nodes[#out.nodes+1]={id=root,mac=root,name=txt(info.routername)~=''and txt(info.routername)or model,model=model,firmware=firmware,addresses=ip(address)and {address}or {},online=true,source=out.source}
 for _,d in ipairs(devices.list)do d=obj(d);local m=mac(d.mac)
  if m and (d.isap==1 or d.isap=='1') and #out.nodes<16 then
   local addresses={};for _,entry in ipairs(obj(d.ip))do entry=obj(entry);if ip(entry.ip)then addresses[#addresses+1]=entry.ip end end
   local online=d.online==1 or d.online=='1'
   local n={id=m,mac=m,name=txt(d.name)~=''and txt(d.name)or txt(d.oname),model=model,firmware=firmware,addresses=addresses,online=online,source=out.source}
   if online then out.nodes[#out.nodes+1]=n end
  end
 end
 for _,d in ipairs(devices.list)do d=obj(d);local m=mac(d.mac);local medium=tonumber(d.type)
  if m and d.isap~=1 and d.isap~='1' and (d.online==1 or d.online=='1') and #out.clients<192 and (medium==0 or medium==1 or medium==2 or medium==3)then
   local address;for _,entry in ipairs(obj(d.ip))do entry=obj(entry);if (entry.active==1 or entry.active=='1')and ip(entry.ip)then address=entry.ip;break end end
   if not address then for _,entry in ipairs(obj(d.ip))do entry=obj(entry);if ip(entry.ip)then address=entry.ip;break end end end
   out.clients[#out.clients+1]={mac=m,address=address,name=txt(d.name)~=''and txt(d.name)or txt(d.oname),wireless=medium~=0,source=out.source}
  end
 end
 return out
end
function M.asus(nodes,clients,at,current)
 local out={nodes={},clients={},at=at,source='ASUS 本机只读客户端表',experimental=true};local ids={}
 for _,d in ipairs(obj(obj(nodes).get_cfg_clientlist))do d=obj(d);local m=mac(d.mac)
  if m and #out.nodes<16 then local n={id=m,mac=m,name=txt(d.alias)~=''and txt(d.alias)or txt(d.ui_model_name)~=''and txt(d.ui_model_name)or txt(d.model_name),model=txt(d.ui_model_name)~=''and txt(d.ui_model_name)or txt(d.model_name),firmware=txt(d.fwver),level=txt(d.level),addresses=ip(d.ip)and {d.ip}or {},online=d.online=='1'or d.online==1,source=out.source};ids[m]=n;out.nodes[#out.nodes+1]=n end
 end
 -- get_allclientlist is the per-node station snapshot, not the historical name list.
 if type(obj(clients).get_allclientlist)=='table'then out.valid=true end
 for parent,bands in pairs(obj(obj(clients).get_allclientlist))do local p=ids[mac(parent)or '']
  if not p or p.online then for band,stations in pairs(obj(bands))do
   if band=='2G'or band=='5G'or band=='5G1'or band=='5G2'or band=='6G'then for key,c in pairs(obj(stations))do
    local m=mac(key);c=obj(c)
    local offline=c.isOnline==0 or c.isOnline=='0' or c.isOnline==false or c.online==0 or c.online=='0' or c.online==false
    if m and not ids[m]and #out.clients<96 and not offline then out.clients[#out.clients+1]={mac=m,parent=p and p.id or mac(parent),address=ip(c.ip),name=txt(c.name),wireless=true,band=band,source='ASUS AiMesh 无线关联表'}end
   end end
  end end
 end
 -- The current client list can identify medium even without an AiMesh parent.
 -- Require an explicit online bit and a numeric interface value. Historical
 -- names, missing flags and an absent wireless row are not wired evidence.
 local rows=obj(obj(current).get_clientlist);if type(obj(current).get_clientlist)=='table'then out.valid=true end
 for key,c in pairs(rows)do c=obj(c);local m=mac(c.mac)or mac(key);local online=c.isOnline=='1'or c.isOnline==1 or c.online=='1'or c.online==1
  local wl=tonumber(c.isWL or c.wireless)
  if m and online and wl and wl>=0 and wl<=16 and wl%1==0 and not ids[m]and #out.clients<192 then out.clients[#out.clients+1]={mac=m,parent=mac(c.amesh_papMac),address=ip(c.ip),name=txt(c.nickName)~=''and txt(c.nickName)or txt(c.name),wireless=wl>0,source='ASUS 客户端表 · 在线标记'}end
 end
 return out
end
function M.merge(out,snapshots,contains)
 local map,macs={},{};for _,n in ipairs(out.nodes)do map[n.id]=n;if n.info.mac then macs[n.info.mac]=macs[n.info.mac]or {};table.insert(macs[n.info.mac],n)end end
 local proposals,readable={},0
 local function add(n)if #out.nodes>=192 then out.partial=true;return end;out.nodes[#out.nodes+1]=n;map[n.id]=n;return n end
 for _,s in ipairs(obj(snapshots))do s=obj(s);if type(s.at)=='number'and out.sampled_at>=s.at and out.sampled_at-s.at<=90 and #obj(s.nodes)>0 then
  readable=readable+1;local ids={}
  for _,a in ipairs(s.nodes)do if a.online and mac(a.mac)then
   local matches={};for _,n in ipairs(out.nodes)do if n.kind=='client'or n.kind=='network_device'or n.kind=='wifi'then
    local found=n.info.mac==a.mac;for _,x in ipairs(obj(n.info.addresses))do for _,y in ipairs(obj(a.addresses))do if x==y then found=true end end end;if found then matches[n.id]=n end
   end end
   local candidate,count=nil,0;for _,n in pairs(matches)do candidate=n;count=count+1 end
   if count<=1 then
    local n=candidate
    if not n then
     local parents={};for _,p in ipairs(out.nodes)do if p.device and p.info.role=='access'then for _,prefix in ipairs(obj(p.info.addresses))do for _,address in ipairs(obj(a.addresses))do if contains(prefix,address)then parents[p.id]=true end end end end end
     local parent,pc='router',0;for id in pairs(parents)do parent=id;pc=pc+1 end
     if pc==1 then n=add({id='ap:'..a.mac,parent=parent,kind='wifi',label=a.name~=''and a.name or '无线 AP',state='sampled',link='subnet',evidence='本机 AP API 及唯一接入网段；上联接线未确认',info={mac=a.mac,addresses=a.addresses,sources={s.source}}})end
    end
    if n then n.kind='wifi';n.info.ap_source=s.source;n.info.experimental=true;n.info.sampled_at=s.at;if a.name~=''then n.label=a.name end;ids[a.id]=n end
   end
  end end
  for _,a in ipairs(s.nodes)do
   local n,p=ids[a.id],ids[a.parent]
   if n then
    -- The vendor's current node table is direct online evidence. Promote a
    -- matching discovered AP even when the base topology only knew its MAC/IP.
    n.state='sampled'
    n.info.ap_online=true;n.info.ap_online_at=s.at
    n.info.ap_model=txt(a.model);n.info.ap_firmware=txt(a.firmware)
    n.info.mesh_level=txt(a.level)
    if a.name~=''then n.label=a.name end
    -- For Ethernet mesh, a unique live switch FDB port is stronger than a
    -- vendor parent guess. This works even when the vendor API omits parent ID.
    local port=map[n.info.switch_port] or (n.info.local_port and map['if:'..n.info.local_port])
    if not a.wireless and port and port.kind=='switch_port' then
     n.parent=port.id;n.link='learned'
     n.info.backhaul=nil
     n.evidence='AP 当前在线；交换机动态 MAC 转发表将 AP 管理 MAC 唯一定位到此端口（有线 Mesh）'
    elseif p and n~=p then
     n.parent=p.id;n.link=a.wireless and 'wireless'or 'membership'
     n.evidence=txt(a.backhaul_evidence);n.info.backhaul=a.wireless and true or nil
    end
   end
  end
  for _,c in ipairs(obj(s.clients))do local p=ids[c.parent];local m=mac(c.mac)
   if p and m then proposals[m]=proposals[m]or {};proposals[m][p.id]={client=c,parent=p,at=s.at}end
  end
 end end
 for m,ps in pairs(proposals)do local one,count=nil,0;for _,p in pairs(ps)do one=p;count=count+1 end
  local existing=macs[m]or {};if count==1 and #existing<=1 then
   local n=existing[1];if not n then local c=one.client;n=add({id='client:'..m,kind='client',label=c.name~=''and c.name or c.address or m,state='associated',info={mac=m,addresses=c.address and {c.address}or {},sources={c.source},remote_only=true}})end
   if n and n.kind=='client'and n.link~='wireless'then n.parent=one.parent.id;n.link=one.client.wireless and 'wireless'or 'learned';n.state=one.client.wireless and 'associated'or 'sampled';n.evidence=one.client.source..' 当前连接记录，MAC 与父节点唯一对应';n.info.ap_association=true;n.info.association_at=one.at;n.info.band=one.client.band end
  elseif #existing==1 then existing[1].info.ap_ambiguous=true end
 end
 out.capabilities.remote_ap=readable>0;out.counts.readable_aps=readable
 return out
end
return M
)then return end
 return (raw:gsub('%x%x','%0:')):sub(1,-2)
end
local function ip(v)if type(v)=='string'and #v<=45 and v:match('^[%x.:]+$')then return v end end
function M.linksys(devices,backhaul,at)
 devices=obj(devices);backhaul=obj(backhaul)
 local out={nodes={},clients={},at=at,source='Linksys 本机 JNAP',experimental=true};local ids={}
 if devices.result~='OK'then return out end;out.valid=true
 for _,d in ipairs(obj(obj(devices.output).devices))do if #out.nodes<16 and type(d)=='table'and type(d.nodeType)=='string'and type(d.deviceID)=='string'and #d.deviceID<=80 then
  local addresses,macs={},{};for _,c in ipairs(obj(d.connections))do c=obj(c);if ip(c.ipAddress)then addresses[#addresses+1]=c.ipAddress end;if mac(c.macAddress)then macs[#macs+1]=mac(c.macAddress)end end
  for _,a in ipairs(obj(d.knownInterfaces))do a=obj(a);if mac(a.macAddress)then macs[#macs+1]=mac(a.macAddress)end end
  local parents={};local wireless={};for _,c in ipairs(obj(d.connections))do c=obj(c);if type(c.parentDeviceID)=='string'then parents[txt(c.parentDeviceID)]=true;for _,i in ipairs(obj(d.knownInterfaces))do i=obj(i);if i.macAddress==c.macAddress and i.interfaceType=='Wireless'then wireless[txt(c.parentDeviceID)]=true end end end end;local parent,pc=nil,0;for id in pairs(parents)do parent=id;pc=pc+1 end
  if macs[1]then local n={id=txt(d.deviceID),name=txt(d.friendlyName),mac=macs[1],addresses=addresses,online=#obj(d.connections)>0,parent=pc==1 and parent or nil,wireless=pc==1 and wireless[parent]or false,backhaul_evidence=pc==1 and 'JNAP 当前节点连接的唯一 parentDeviceID'or nil,source=out.source};ids[n.id]=n;out.nodes[#out.nodes+1]=n end
 end end
 if backhaul.result=='OK'then for _,b in ipairs(obj(obj(backhaul.output).backhaulDevices))do b=obj(b);local n=ids[txt(b.deviceUUID or b.deviceID)];local parent
  if n and ip(b.parentIPAddress)then for _,p in ipairs(out.nodes)do for _,a in ipairs(p.addresses)do if a==b.parentIPAddress then if parent then parent=false;break else parent=p end end end end
   if parent and parent~=n and n.parent==parent.id then n.parent=parent.id;n.wireless=b.connectionType=='Wireless';n.backhaul_evidence='JNAP backhaul parentIPAddress 与节点地址唯一对应'end
  end
 end end
 for _,d in ipairs(obj(obj(devices.output).devices))do if #out.clients<96 and type(d)=='table'and not d.nodeType then
  local types={};for _,i in ipairs(obj(d.knownInterfaces))do i=obj(i);if mac(i.macAddress)then types[mac(i.macAddress)]=i.interfaceType end end
  for _,c in ipairs(obj(d.connections))do c=obj(c);local m=mac(c.macAddress);local parent=ids[txt(c.parentDeviceID)]
   if m and (not parent or parent.online)and(types[m]=='Wireless'or types[m]=='Wired')then out.clients[#out.clients+1]={mac=m,parent=parent and parent.id or txt(c.parentDeviceID),address=ip(c.ipAddress),name=txt(d.friendlyName),wireless=types[m]=='Wireless',source=out.source}end
  end
 end end
 return out
end
function M.xiaomi(devices,info,at,address,status)
 devices=obj(devices);info=obj(info);status=obj(status);local hw=obj(status.hardware)
 local out={nodes={},clients={},at=at,source='小米 MiWiFi 本机只读 API',experimental=true};local root=mac(devices.mac)or mac(hw.mac)
 if devices.code~=0 or type(devices.list)~='table' or not root then return out end
 out.valid=true
 local model=txt(hw.displayName)~=''and txt(hw.displayName)or txt(info.displayName)~=''and txt(info.displayName)or txt(hw.platform)~=''and txt(hw.platform)or txt(info.hardware)~=''and txt(info.hardware)or txt(info.model)
 local firmware=txt(hw.version)~=''and txt(hw.version)or txt(info.romversion)
 out.nodes[#out.nodes+1]={id=root,mac=root,name=txt(info.routername)~=''and txt(info.routername)or model,model=model,firmware=firmware,addresses=ip(address)and {address}or {},online=true,source=out.source}
 for _,d in ipairs(devices.list)do d=obj(d);local m=mac(d.mac)
  if m and (d.isap==1 or d.isap=='1') and #out.nodes<16 then
   local addresses={};for _,entry in ipairs(obj(d.ip))do entry=obj(entry);if ip(entry.ip)then addresses[#addresses+1]=entry.ip end end
   local online=d.online==1 or d.online=='1'
   local n={id=m,mac=m,name=txt(d.name)~=''and txt(d.name)or txt(d.oname),model=model,firmware=firmware,addresses=addresses,online=online,source=out.source}
   if online then out.nodes[#out.nodes+1]=n end
  end
 end
 for _,d in ipairs(devices.list)do d=obj(d);local m=mac(d.mac);local medium=tonumber(d.type)
  if m and d.isap~=1 and d.isap~='1' and (d.online==1 or d.online=='1') and #out.clients<192 and (medium==0 or medium==1 or medium==2 or medium==3)then
   local address;for _,entry in ipairs(obj(d.ip))do entry=obj(entry);if (entry.active==1 or entry.active=='1')and ip(entry.ip)then address=entry.ip;break end end
   if not address then for _,entry in ipairs(obj(d.ip))do entry=obj(entry);if ip(entry.ip)then address=entry.ip;break end end end
   out.clients[#out.clients+1]={mac=m,address=address,name=txt(d.name)~=''and txt(d.name)or txt(d.oname),wireless=medium~=0,source=out.source}
  end
 end
 return out
end
function M.asus(nodes,clients,at,current)
 local out={nodes={},clients={},at=at,source='ASUS 本机只读客户端表',experimental=true};local ids={}
 for _,d in ipairs(obj(obj(nodes).get_cfg_clientlist))do d=obj(d);local m=mac(d.mac)
  if m and #out.nodes<16 then local n={id=m,mac=m,name=txt(d.alias)~=''and txt(d.alias)or txt(d.ui_model_name)~=''and txt(d.ui_model_name)or txt(d.model_name),model=txt(d.ui_model_name)~=''and txt(d.ui_model_name)or txt(d.model_name),firmware=txt(d.fwver),level=txt(d.level),addresses=ip(d.ip)and {d.ip}or {},online=d.online=='1'or d.online==1,source=out.source};ids[m]=n;out.nodes[#out.nodes+1]=n end
 end
 -- get_allclientlist is the per-node station snapshot, not the historical name list.
 if type(obj(clients).get_allclientlist)=='table'then out.valid=true end
 for parent,bands in pairs(obj(obj(clients).get_allclientlist))do local p=ids[mac(parent)or '']
  if not p or p.online then for band,stations in pairs(obj(bands))do
   if band=='2G'or band=='5G'or band=='5G1'or band=='5G2'or band=='6G'then for key,c in pairs(obj(stations))do
    local m=mac(key);c=obj(c)
    local offline=c.isOnline==0 or c.isOnline=='0' or c.isOnline==false or c.online==0 or c.online=='0' or c.online==false
    if m and not ids[m]and #out.clients<96 and not offline then out.clients[#out.clients+1]={mac=m,parent=p and p.id or mac(parent),address=ip(c.ip),name=txt(c.name),wireless=true,band=band,source='ASUS AiMesh 无线关联表'}end
   end end
  end end
 end
 -- The current client list can identify medium even without an AiMesh parent.
 -- Require an explicit online bit and a numeric interface value. Historical
 -- names, missing flags and an absent wireless row are not wired evidence.
 local rows=obj(obj(current).get_clientlist);if type(obj(current).get_clientlist)=='table'then out.valid=true end
 for key,c in pairs(rows)do c=obj(c);local m=mac(c.mac)or mac(key);local online=c.isOnline=='1'or c.isOnline==1 or c.online=='1'or c.online==1
  local wl=tonumber(c.isWL or c.wireless)
  if m and online and wl and wl>=0 and wl<=16 and wl%1==0 and not ids[m]and #out.clients<192 then out.clients[#out.clients+1]={mac=m,parent=mac(c.amesh_papMac),address=ip(c.ip),name=txt(c.nickName)~=''and txt(c.nickName)or txt(c.name),wireless=wl>0,source='ASUS 客户端表 · 在线标记'}end
 end
 return out
end
function M.merge(out,snapshots,contains)
 local map,macs={},{};for _,n in ipairs(out.nodes)do map[n.id]=n;if n.info.mac then macs[n.info.mac]=macs[n.info.mac]or {};table.insert(macs[n.info.mac],n)end end
 local proposals,readable={},0
 local function add(n)if #out.nodes>=192 then out.partial=true;return end;out.nodes[#out.nodes+1]=n;map[n.id]=n;return n end
 for _,s in ipairs(obj(snapshots))do s=obj(s);if type(s.at)=='number'and out.sampled_at>=s.at and out.sampled_at-s.at<=90 and #obj(s.nodes)>0 then
  readable=readable+1;local ids={}
  for _,a in ipairs(s.nodes)do if a.online and mac(a.mac)then
   local matches={};for _,n in ipairs(out.nodes)do if n.kind=='client'or n.kind=='network_device'or n.kind=='wifi'then
    local found=n.info.mac==a.mac;for _,x in ipairs(obj(n.info.addresses))do for _,y in ipairs(obj(a.addresses))do if x==y then found=true end end end;if found then matches[n.id]=n end
   end end
   local candidate,count=nil,0;for _,n in pairs(matches)do candidate=n;count=count+1 end
   if count<=1 then
    local n=candidate
    if not n then
     local parents={};for _,p in ipairs(out.nodes)do if p.device and p.info.role=='access'then for _,prefix in ipairs(obj(p.info.addresses))do for _,address in ipairs(obj(a.addresses))do if contains(prefix,address)then parents[p.id]=true end end end end end
     local parent,pc='router',0;for id in pairs(parents)do parent=id;pc=pc+1 end
     if pc==1 then n=add({id='ap:'..a.mac,parent=parent,kind='wifi',label=a.name~=''and a.name or '无线 AP',state='sampled',link='subnet',evidence='本机 AP API 及唯一接入网段；上联接线未确认',info={mac=a.mac,addresses=a.addresses,sources={s.source}}})end
    end
    if n then n.kind='wifi';n.info.ap_source=s.source;n.info.experimental=true;n.info.sampled_at=s.at;if a.name~=''then n.label=a.name end;ids[a.id]=n end
   end
  end end
  for _,a in ipairs(s.nodes)do
   local n,p=ids[a.id],ids[a.parent]
   if n then
    -- The vendor's current node table is direct online evidence. Promote a
    -- matching discovered AP even when the base topology only knew its MAC/IP.
    n.state='sampled'
    n.info.ap_online=true;n.info.ap_online_at=s.at
    n.info.ap_model=txt(a.model);n.info.ap_firmware=txt(a.firmware)
    n.info.mesh_level=txt(a.level)
    if a.name~=''then n.label=a.name end
    -- For Ethernet mesh, a unique live switch FDB port is stronger than a
    -- vendor parent guess. This works even when the vendor API omits parent ID.
    local port=map[n.info.switch_port] or (n.info.local_port and map['if:'..n.info.local_port])
    if not a.wireless and port and port.kind=='switch_port' then
     n.parent=port.id;n.link='learned'
     n.info.backhaul=nil
     n.evidence='AP 当前在线；交换机动态 MAC 转发表将 AP 管理 MAC 唯一定位到此端口（有线 Mesh）'
    elseif p and n~=p then
     n.parent=p.id;n.link=a.wireless and 'wireless'or 'membership'
     n.evidence=txt(a.backhaul_evidence);n.info.backhaul=a.wireless and true or nil
    end
   end
  end
  for _,c in ipairs(obj(s.clients))do local p=ids[c.parent];local m=mac(c.mac)
   if p and m then proposals[m]=proposals[m]or {};proposals[m][p.id]={client=c,parent=p,at=s.at}end
  end
 end end
 for m,ps in pairs(proposals)do local one,count=nil,0;for _,p in pairs(ps)do one=p;count=count+1 end
  local existing=macs[m]or {};if count==1 and #existing<=1 then
   local n=existing[1];if not n then local c=one.client;n=add({id='client:'..m,kind='client',label=c.name~=''and c.name or c.address or m,state='associated',info={mac=m,addresses=c.address and {c.address}or {},sources={c.source},remote_only=true}})end
   if n and n.kind=='client'and n.link~='wireless'then n.parent=one.parent.id;n.link=one.client.wireless and 'wireless'or 'learned';n.state=one.client.wireless and 'associated'or 'sampled';n.evidence=one.client.source..' 当前连接记录，MAC 与父节点唯一对应';n.info.ap_association=true;n.info.association_at=one.at;n.info.band=one.client.band end
  elseif #existing==1 then existing[1].info.ap_ambiguous=true end
 end
 out.capabilities.remote_ap=readable>0;out.counts.readable_aps=readable
 return out
end
return M
)then
    local online=state=='run'or state=='online'or state=='up'
    if online and #out.nodes<16 then out.nodes[#out.nodes+1]={id=m,mac=m,name=txt(tokens[1]),addresses={addr},online=true,model='',source=out.source};out.valid=true end
   end
  end
 end
 return out
end
function M.h3c(addresses,states,at)
 local out={nodes={},clients={},at=at,source='H3C AC 当前 AP 状态与地址表',experimental=true,valid=false}
 if type(addresses)~='string'or type(states)~='string'or #addresses>131072 or #states>131072 then return out end
 local status,addrByName={},{}
 local inState,inAddress=false,false
 for line in states:gmatch('[^\\r\\n]+')do
  local low=line:lower():gsub('%s+',' ')
  if low:find('ap name',1,true)and low:find('apid',1,true)and low:find('state',1,true)then inState=true
  elseif inState then
   local name,apid,state,model=line:match('^%s*([%w_.%[%]/%-]+)%s+(%d+)%s+([%w/]+)%s*(%S*)')
   if name and state then local s=state:upper();status[name]={online=s=='R'or s=='R/M'or s=='R/B'or s=='M'or s=='B',model=txt(model)}end
  end
 end
 for line in addresses:gmatch('[^\\r\\n]+')do
  local low=line:lower():gsub('%s+',' ')
  if low:find('ap name',1,true)and low:find('ip address',1,true)and low:find('mac address',1,true)then inAddress=true
  elseif inAddress then
   local name,addr,hw=line:match('^%s*([%w_.%[%]/%-]+)%s+(%d+%.%d+%.%d+%.%d+)%s+(%S+)')
   local m=mac(hw)
   if name and ip(addr)and m then addrByName[name]={mac=m,address=addr}end
  end
 end
 for name,entry in pairs(addrByName)do local s=status[name]
  if s and s.online and #out.nodes<16 then
   out.nodes[#out.nodes+1]={id=entry.mac,mac=entry.mac,name=txt(name),model=s.model,addresses={entry.address},online=true,source=out.source};out.valid=true
  end
 end
 return out
end
function M.xiaomi(devices,info,at,address,status)
 devices=obj(devices);info=obj(info);status=obj(status);local hw=obj(status.hardware)
 local out={nodes={},clients={},at=at,source='小米 MiWiFi 本机只读 API',experimental=true};local root=mac(devices.mac)or mac(hw.mac)
 if devices.code~=0 or type(devices.list)~='table' or not root then return out end
 out.valid=true
 local model=txt(hw.displayName)~=''and txt(hw.displayName)or txt(info.displayName)~=''and txt(info.displayName)or txt(hw.platform)~=''and txt(hw.platform)or txt(info.hardware)~=''and txt(info.hardware)or txt(info.model)
 local firmware=txt(hw.version)~=''and txt(hw.version)or txt(info.romversion)
 out.nodes[#out.nodes+1]={id=root,mac=root,name=txt(info.routername)~=''and txt(info.routername)or model,model=model,firmware=firmware,addresses=ip(address)and {address}or {},online=true,source=out.source}
 for _,d in ipairs(devices.list)do d=obj(d);local m=mac(d.mac)
  if m and (d.isap==1 or d.isap=='1') and #out.nodes<16 then
   local addresses={};for _,entry in ipairs(obj(d.ip))do entry=obj(entry);if ip(entry.ip)then addresses[#addresses+1]=entry.ip end end
   local online=d.online==1 or d.online=='1'
   local n={id=m,mac=m,name=txt(d.name)~=''and txt(d.name)or txt(d.oname),model=model,firmware=firmware,addresses=addresses,online=online,source=out.source}
   if online then out.nodes[#out.nodes+1]=n end
  end
 end
 for _,d in ipairs(devices.list)do d=obj(d);local m=mac(d.mac);local medium=tonumber(d.type)
  if m and d.isap~=1 and d.isap~='1' and (d.online==1 or d.online=='1') and #out.clients<192 and (medium==0 or medium==1 or medium==2 or medium==3)then
   local address;for _,entry in ipairs(obj(d.ip))do entry=obj(entry);if (entry.active==1 or entry.active=='1')and ip(entry.ip)then address=entry.ip;break end end
   if not address then for _,entry in ipairs(obj(d.ip))do entry=obj(entry);if ip(entry.ip)then address=entry.ip;break end end end
   out.clients[#out.clients+1]={mac=m,address=address,name=txt(d.name)~=''and txt(d.name)or txt(d.oname),wireless=medium~=0,source=out.source}
  end
 end
 return out
end
function M.asus(nodes,clients,at,current)
 local out={nodes={},clients={},at=at,source='ASUS 本机只读客户端表',experimental=true};local ids={}
 for _,d in ipairs(obj(obj(nodes).get_cfg_clientlist))do d=obj(d);local m=mac(d.mac)
  if m and #out.nodes<16 then local n={id=m,mac=m,name=txt(d.alias)~=''and txt(d.alias)or txt(d.ui_model_name)~=''and txt(d.ui_model_name)or txt(d.model_name),model=txt(d.ui_model_name)~=''and txt(d.ui_model_name)or txt(d.model_name),firmware=txt(d.fwver),level=txt(d.level),addresses=ip(d.ip)and {d.ip}or {},online=d.online=='1'or d.online==1,source=out.source};ids[m]=n;out.nodes[#out.nodes+1]=n end
 end
 -- get_allclientlist is the per-node station snapshot, not the historical name list.
 if type(obj(clients).get_allclientlist)=='table'then out.valid=true end
 for parent,bands in pairs(obj(obj(clients).get_allclientlist))do local p=ids[mac(parent)or '']
  if not p or p.online then for band,stations in pairs(obj(bands))do
   if band=='2G'or band=='5G'or band=='5G1'or band=='5G2'or band=='6G'then for key,c in pairs(obj(stations))do
    local m=mac(key);c=obj(c)
    local offline=c.isOnline==0 or c.isOnline=='0' or c.isOnline==false or c.online==0 or c.online=='0' or c.online==false
    if m and not ids[m]and #out.clients<96 and not offline then out.clients[#out.clients+1]={mac=m,parent=p and p.id or mac(parent),address=ip(c.ip),name=txt(c.name),wireless=true,band=band,source='ASUS AiMesh 无线关联表'}end
   end end
  end end
 end
 -- The current client list can identify medium even without an AiMesh parent.
 -- Require an explicit online bit and a numeric interface value. Historical
 -- names, missing flags and an absent wireless row are not wired evidence.
 local rows=obj(obj(current).get_clientlist);if type(obj(current).get_clientlist)=='table'then out.valid=true end
 for key,c in pairs(rows)do c=obj(c);local m=mac(c.mac)or mac(key);local online=c.isOnline=='1'or c.isOnline==1 or c.online=='1'or c.online==1
  local wl=tonumber(c.isWL or c.wireless)
  if m and online and wl and wl>=0 and wl<=16 and wl%1==0 and not ids[m]and #out.clients<192 then out.clients[#out.clients+1]={mac=m,parent=mac(c.amesh_papMac),address=ip(c.ip),name=txt(c.nickName)~=''and txt(c.nickName)or txt(c.name),wireless=wl>0,source='ASUS 客户端表 · 在线标记'}end
 end
 return out
end
function M.merge(out,snapshots,contains)
 local map,macs={},{};for _,n in ipairs(out.nodes)do map[n.id]=n;if n.info.mac then macs[n.info.mac]=macs[n.info.mac]or {};table.insert(macs[n.info.mac],n)end end
 local proposals,readable={},0
 local function add(n)if #out.nodes>=192 then out.partial=true;return end;out.nodes[#out.nodes+1]=n;map[n.id]=n;return n end
 for _,s in ipairs(obj(snapshots))do s=obj(s);if type(s.at)=='number'and out.sampled_at>=s.at and out.sampled_at-s.at<=90 and #obj(s.nodes)>0 then
  readable=readable+1;local ids={}
  for _,a in ipairs(s.nodes)do if a.online and mac(a.mac)then
   local matches={};for _,n in ipairs(out.nodes)do if n.kind=='client'or n.kind=='network_device'or n.kind=='wifi'then
    local found=n.info.mac==a.mac;for _,x in ipairs(obj(n.info.addresses))do for _,y in ipairs(obj(a.addresses))do if x==y then found=true end end end;if found then matches[n.id]=n end
   end end
   local candidate,count=nil,0;for _,n in pairs(matches)do candidate=n;count=count+1 end
   if count<=1 then
    local n=candidate
    if not n then
     local parents={};for _,p in ipairs(out.nodes)do if p.device and p.info.role=='access'then for _,prefix in ipairs(obj(p.info.addresses))do for _,address in ipairs(obj(a.addresses))do if contains(prefix,address)then parents[p.id]=true end end end end end
     local parent,pc='router',0;for id in pairs(parents)do parent=id;pc=pc+1 end
     if pc==1 then n=add({id='ap:'..a.mac,parent=parent,kind='wifi',label=a.name~=''and a.name or '无线 AP',state='sampled',link='subnet',evidence='本机 AP API 及唯一接入网段；上联接线未确认',info={mac=a.mac,addresses=a.addresses,sources={s.source}}})end
    end
    if n then n.kind='wifi';n.info.ap_source=s.source;n.info.experimental=true;n.info.sampled_at=s.at;if a.name~=''then n.label=a.name end;ids[a.id]=n end
   end
  end end
  for _,a in ipairs(s.nodes)do
   local n,p=ids[a.id],ids[a.parent]
   if n then
    -- The vendor's current node table is direct online evidence. Promote a
    -- matching discovered AP even when the base topology only knew its MAC/IP.
    n.state='sampled'
    n.info.ap_online=true;n.info.ap_online_at=s.at
    n.info.ap_model=txt(a.model);n.info.ap_firmware=txt(a.firmware)
    n.info.mesh_level=txt(a.level)
    if a.name~=''then n.label=a.name end
    -- For Ethernet mesh, a unique live switch FDB port is stronger than a
    -- vendor parent guess. This works even when the vendor API omits parent ID.
    local port=map[n.info.switch_port] or (n.info.local_port and map['if:'..n.info.local_port])
    if not a.wireless and port and port.kind=='switch_port' then
     n.parent=port.id;n.link='learned'
     n.info.backhaul=nil
     n.evidence='AP 当前在线；交换机动态 MAC 转发表将 AP 管理 MAC 唯一定位到此端口（有线 Mesh）'
    elseif p and n~=p then
     n.parent=p.id;n.link=a.wireless and 'wireless'or 'membership'
     n.evidence=txt(a.backhaul_evidence);n.info.backhaul=a.wireless and true or nil
    end
   end
  end
  for _,c in ipairs(obj(s.clients))do local p=ids[c.parent];local m=mac(c.mac)
   if p and m then proposals[m]=proposals[m]or {};proposals[m][p.id]={client=c,parent=p,at=s.at}end
  end
 end end
 for m,ps in pairs(proposals)do local one,count=nil,0;for _,p in pairs(ps)do one=p;count=count+1 end
  local existing=macs[m]or {};if count==1 and #existing<=1 then
   local n=existing[1];if not n then local c=one.client;n=add({id='client:'..m,kind='client',label=c.name~=''and c.name or c.address or m,state='associated',info={mac=m,addresses=c.address and {c.address}or {},sources={c.source},remote_only=true}})end
   if n and n.kind=='client'and n.link~='wireless'then n.parent=one.parent.id;n.link=one.client.wireless and 'wireless'or 'learned';n.state=one.client.wireless and 'associated'or 'sampled';n.evidence=one.client.source..' 当前连接记录，MAC 与父节点唯一对应';n.info.ap_association=true;n.info.association_at=one.at;n.info.band=one.client.band end
  elseif #existing==1 then existing[1].info.ap_ambiguous=true end
 end
 out.capabilities.remote_ap=readable>0;out.counts.readable_aps=readable
 return out
end
return M
)then return end
 return (raw:gsub('%x%x','%0:')):sub(1,-2)
end
local function ip(v)if type(v)=='string'and #v<=45 and v:match('^[%x.:]+$')then return v end end
function M.linksys(devices,backhaul,at)
 devices=obj(devices);backhaul=obj(backhaul)
 local out={nodes={},clients={},at=at,source='Linksys 本机 JNAP',experimental=true};local ids={}
 if devices.result~='OK'then return out end;out.valid=true
 for _,d in ipairs(obj(obj(devices.output).devices))do if #out.nodes<16 and type(d)=='table'and type(d.nodeType)=='string'and type(d.deviceID)=='string'and #d.deviceID<=80 then
  local addresses,macs={},{};for _,c in ipairs(obj(d.connections))do c=obj(c);if ip(c.ipAddress)then addresses[#addresses+1]=c.ipAddress end;if mac(c.macAddress)then macs[#macs+1]=mac(c.macAddress)end end
  for _,a in ipairs(obj(d.knownInterfaces))do a=obj(a);if mac(a.macAddress)then macs[#macs+1]=mac(a.macAddress)end end
  local parents={};local wireless={};for _,c in ipairs(obj(d.connections))do c=obj(c);if type(c.parentDeviceID)=='string'then parents[txt(c.parentDeviceID)]=true;for _,i in ipairs(obj(d.knownInterfaces))do i=obj(i);if i.macAddress==c.macAddress and i.interfaceType=='Wireless'then wireless[txt(c.parentDeviceID)]=true end end end end;local parent,pc=nil,0;for id in pairs(parents)do parent=id;pc=pc+1 end
  if macs[1]then local n={id=txt(d.deviceID),name=txt(d.friendlyName),mac=macs[1],addresses=addresses,online=#obj(d.connections)>0,parent=pc==1 and parent or nil,wireless=pc==1 and wireless[parent]or false,backhaul_evidence=pc==1 and 'JNAP 当前节点连接的唯一 parentDeviceID'or nil,source=out.source};ids[n.id]=n;out.nodes[#out.nodes+1]=n end
 end end
 if backhaul.result=='OK'then for _,b in ipairs(obj(obj(backhaul.output).backhaulDevices))do b=obj(b);local n=ids[txt(b.deviceUUID or b.deviceID)];local parent
  if n and ip(b.parentIPAddress)then for _,p in ipairs(out.nodes)do for _,a in ipairs(p.addresses)do if a==b.parentIPAddress then if parent then parent=false;break else parent=p end end end end
   if parent and parent~=n and n.parent==parent.id then n.parent=parent.id;n.wireless=b.connectionType=='Wireless';n.backhaul_evidence='JNAP backhaul parentIPAddress 与节点地址唯一对应'end
  end
 end end
 for _,d in ipairs(obj(obj(devices.output).devices))do if #out.clients<96 and type(d)=='table'and not d.nodeType then
  local types={};for _,i in ipairs(obj(d.knownInterfaces))do i=obj(i);if mac(i.macAddress)then types[mac(i.macAddress)]=i.interfaceType end end
  for _,c in ipairs(obj(d.connections))do c=obj(c);local m=mac(c.macAddress);local parent=ids[txt(c.parentDeviceID)]
   if m and (not parent or parent.online)and(types[m]=='Wireless'or types[m]=='Wired')then out.clients[#out.clients+1]={mac=m,parent=parent and parent.id or txt(c.parentDeviceID),address=ip(c.ipAddress),name=txt(d.friendlyName),wireless=types[m]=='Wireless',source=out.source}end
  end
 end end
 return out
end
function M.xiaomi(devices,info,at,address,status)
 devices=obj(devices);info=obj(info);status=obj(status);local hw=obj(status.hardware)
 local out={nodes={},clients={},at=at,source='小米 MiWiFi 本机只读 API',experimental=true};local root=mac(devices.mac)or mac(hw.mac)
 if devices.code~=0 or type(devices.list)~='table' or not root then return out end
 out.valid=true
 local model=txt(hw.displayName)~=''and txt(hw.displayName)or txt(info.displayName)~=''and txt(info.displayName)or txt(hw.platform)~=''and txt(hw.platform)or txt(info.hardware)~=''and txt(info.hardware)or txt(info.model)
 local firmware=txt(hw.version)~=''and txt(hw.version)or txt(info.romversion)
 out.nodes[#out.nodes+1]={id=root,mac=root,name=txt(info.routername)~=''and txt(info.routername)or model,model=model,firmware=firmware,addresses=ip(address)and {address}or {},online=true,source=out.source}
 for _,d in ipairs(devices.list)do d=obj(d);local m=mac(d.mac)
  if m and (d.isap==1 or d.isap=='1') and #out.nodes<16 then
   local addresses={};for _,entry in ipairs(obj(d.ip))do entry=obj(entry);if ip(entry.ip)then addresses[#addresses+1]=entry.ip end end
   local online=d.online==1 or d.online=='1'
   local n={id=m,mac=m,name=txt(d.name)~=''and txt(d.name)or txt(d.oname),model=model,firmware=firmware,addresses=addresses,online=online,source=out.source}
   if online then out.nodes[#out.nodes+1]=n end
  end
 end
 for _,d in ipairs(devices.list)do d=obj(d);local m=mac(d.mac);local medium=tonumber(d.type)
  if m and d.isap~=1 and d.isap~='1' and (d.online==1 or d.online=='1') and #out.clients<192 and (medium==0 or medium==1 or medium==2 or medium==3)then
   local address;for _,entry in ipairs(obj(d.ip))do entry=obj(entry);if (entry.active==1 or entry.active=='1')and ip(entry.ip)then address=entry.ip;break end end
   if not address then for _,entry in ipairs(obj(d.ip))do entry=obj(entry);if ip(entry.ip)then address=entry.ip;break end end end
   out.clients[#out.clients+1]={mac=m,address=address,name=txt(d.name)~=''and txt(d.name)or txt(d.oname),wireless=medium~=0,source=out.source}
  end
 end
 return out
end
function M.asus(nodes,clients,at,current)
 local out={nodes={},clients={},at=at,source='ASUS 本机只读客户端表',experimental=true};local ids={}
 for _,d in ipairs(obj(obj(nodes).get_cfg_clientlist))do d=obj(d);local m=mac(d.mac)
  if m and #out.nodes<16 then local n={id=m,mac=m,name=txt(d.alias)~=''and txt(d.alias)or txt(d.ui_model_name)~=''and txt(d.ui_model_name)or txt(d.model_name),model=txt(d.ui_model_name)~=''and txt(d.ui_model_name)or txt(d.model_name),firmware=txt(d.fwver),level=txt(d.level),addresses=ip(d.ip)and {d.ip}or {},online=d.online=='1'or d.online==1,source=out.source};ids[m]=n;out.nodes[#out.nodes+1]=n end
 end
 -- get_allclientlist is the per-node station snapshot, not the historical name list.
 if type(obj(clients).get_allclientlist)=='table'then out.valid=true end
 for parent,bands in pairs(obj(obj(clients).get_allclientlist))do local p=ids[mac(parent)or '']
  if not p or p.online then for band,stations in pairs(obj(bands))do
   if band=='2G'or band=='5G'or band=='5G1'or band=='5G2'or band=='6G'then for key,c in pairs(obj(stations))do
    local m=mac(key);c=obj(c)
    local offline=c.isOnline==0 or c.isOnline=='0' or c.isOnline==false or c.online==0 or c.online=='0' or c.online==false
    if m and not ids[m]and #out.clients<96 and not offline then out.clients[#out.clients+1]={mac=m,parent=p and p.id or mac(parent),address=ip(c.ip),name=txt(c.name),wireless=true,band=band,source='ASUS AiMesh 无线关联表'}end
   end end
  end end
 end
 -- The current client list can identify medium even without an AiMesh parent.
 -- Require an explicit online bit and a numeric interface value. Historical
 -- names, missing flags and an absent wireless row are not wired evidence.
 local rows=obj(obj(current).get_clientlist);if type(obj(current).get_clientlist)=='table'then out.valid=true end
 for key,c in pairs(rows)do c=obj(c);local m=mac(c.mac)or mac(key);local online=c.isOnline=='1'or c.isOnline==1 or c.online=='1'or c.online==1
  local wl=tonumber(c.isWL or c.wireless)
  if m and online and wl and wl>=0 and wl<=16 and wl%1==0 and not ids[m]and #out.clients<192 then out.clients[#out.clients+1]={mac=m,parent=mac(c.amesh_papMac),address=ip(c.ip),name=txt(c.nickName)~=''and txt(c.nickName)or txt(c.name),wireless=wl>0,source='ASUS 客户端表 · 在线标记'}end
 end
 return out
end
function M.merge(out,snapshots,contains)
 local map,macs={},{};for _,n in ipairs(out.nodes)do map[n.id]=n;if n.info.mac then macs[n.info.mac]=macs[n.info.mac]or {};table.insert(macs[n.info.mac],n)end end
 local proposals,readable={},0
 local function add(n)if #out.nodes>=192 then out.partial=true;return end;out.nodes[#out.nodes+1]=n;map[n.id]=n;return n end
 for _,s in ipairs(obj(snapshots))do s=obj(s);if type(s.at)=='number'and out.sampled_at>=s.at and out.sampled_at-s.at<=90 and #obj(s.nodes)>0 then
  readable=readable+1;local ids={}
  for _,a in ipairs(s.nodes)do if a.online and mac(a.mac)then
   local matches={};for _,n in ipairs(out.nodes)do if n.kind=='client'or n.kind=='network_device'or n.kind=='wifi'then
    local found=n.info.mac==a.mac;for _,x in ipairs(obj(n.info.addresses))do for _,y in ipairs(obj(a.addresses))do if x==y then found=true end end end;if found then matches[n.id]=n end
   end end
   local candidate,count=nil,0;for _,n in pairs(matches)do candidate=n;count=count+1 end
   if count<=1 then
    local n=candidate
    if not n then
     local parents={};for _,p in ipairs(out.nodes)do if p.device and p.info.role=='access'then for _,prefix in ipairs(obj(p.info.addresses))do for _,address in ipairs(obj(a.addresses))do if contains(prefix,address)then parents[p.id]=true end end end end end
     local parent,pc='router',0;for id in pairs(parents)do parent=id;pc=pc+1 end
     if pc==1 then n=add({id='ap:'..a.mac,parent=parent,kind='wifi',label=a.name~=''and a.name or '无线 AP',state='sampled',link='subnet',evidence='本机 AP API 及唯一接入网段；上联接线未确认',info={mac=a.mac,addresses=a.addresses,sources={s.source}}})end
    end
    if n then n.kind='wifi';n.info.ap_source=s.source;n.info.experimental=true;n.info.sampled_at=s.at;if a.name~=''then n.label=a.name end;ids[a.id]=n end
   end
  end end
  for _,a in ipairs(s.nodes)do
   local n,p=ids[a.id],ids[a.parent]
   if n then
    -- The vendor's current node table is direct online evidence. Promote a
    -- matching discovered AP even when the base topology only knew its MAC/IP.
    n.state='sampled'
    n.info.ap_online=true;n.info.ap_online_at=s.at
    n.info.ap_model=txt(a.model);n.info.ap_firmware=txt(a.firmware)
    n.info.mesh_level=txt(a.level)
    if a.name~=''then n.label=a.name end
    -- For Ethernet mesh, a unique live switch FDB port is stronger than a
    -- vendor parent guess. This works even when the vendor API omits parent ID.
    local port=map[n.info.switch_port] or (n.info.local_port and map['if:'..n.info.local_port])
    if not a.wireless and port and port.kind=='switch_port' then
     n.parent=port.id;n.link='learned'
     n.info.backhaul=nil
     n.evidence='AP 当前在线；交换机动态 MAC 转发表将 AP 管理 MAC 唯一定位到此端口（有线 Mesh）'
    elseif p and n~=p then
     n.parent=p.id;n.link=a.wireless and 'wireless'or 'membership'
     n.evidence=txt(a.backhaul_evidence);n.info.backhaul=a.wireless and true or nil
    end
   end
  end
  for _,c in ipairs(obj(s.clients))do local p=ids[c.parent];local m=mac(c.mac)
   if p and m then proposals[m]=proposals[m]or {};proposals[m][p.id]={client=c,parent=p,at=s.at}end
  end
 end end
 for m,ps in pairs(proposals)do local one,count=nil,0;for _,p in pairs(ps)do one=p;count=count+1 end
  local existing=macs[m]or {};if count==1 and #existing<=1 then
   local n=existing[1];if not n then local c=one.client;n=add({id='client:'..m,kind='client',label=c.name~=''and c.name or c.address or m,state='associated',info={mac=m,addresses=c.address and {c.address}or {},sources={c.source},remote_only=true}})end
   if n and n.kind=='client'and n.link~='wireless'then n.parent=one.parent.id;n.link=one.client.wireless and 'wireless'or 'learned';n.state=one.client.wireless and 'associated'or 'sampled';n.evidence=one.client.source..' 当前连接记录，MAC 与父节点唯一对应';n.info.ap_association=true;n.info.association_at=one.at;n.info.band=one.client.band end
  elseif #existing==1 then existing[1].info.ap_ambiguous=true end
 end
 out.capabilities.remote_ap=readable>0;out.counts.readable_aps=readable
 return out
end
return M
