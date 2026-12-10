-- Terminal medium and forwarding parent are independent observations.
local M={}
local function list(v)return type(v)=='table'and v or {}end
local function text(v)return type(v)=='string'and(v:gsub('[%z\1-\31\127]',' ')):sub(1,96)or ''end
local function mac(v)
 if type(v)~='string'then return end
 v=v:lower():gsub('[.:%-]','');if #v~=12 or not v:match('^%x+$')or v==string.rep('0',12)or tonumber(v:sub(1,2),16)%2==1 then return end
 return (v:gsub('%x%x','%0:')):sub(1,-2)
end
M.mac=mac
function M.h3c(body,at)
 local out={at=at,nodes={},clients={},source='H3C SNMP 当前无线关联表',valid=false}
 if type(body)~='string'or #body>131072 then return out end
 local base='1.3.6.1.4.1.25506.2.75.3.1.1.1.5.'
 for line in body:gmatch('[^\r\n]+')do
  local oid,kind,value=line:match('^%.?([%d.]+)%s*=%s*([%w]+):%s*(%d+)%s*$')
  if oid and oid:sub(1,#base)==base and(kind=='Unsigned32'or kind=='Gauge32'or kind=='INTEGER')then
   local bytes={};for n in oid:sub(#base+1):gmatch('%d+')do local v=tonumber(n);if v>255 then bytes={};break end;bytes[#bytes+1]=string.format('%02x',v)end
   local m=#bytes==6 and mac(table.concat(bytes,':'))
   if m and #out.clients<96 then out.valid=true;out.clients[#out.clients+1]={mac=m,wireless=true,source=out.source}end
  end
 end
 return out
end
local function addClient(out,m,wireless,apMac,address,name)
 if #out.clients>=96 then out.truncated=true;return end
 if apMac and not out.ap_ids[apMac] then
  out.ap_ids[apMac]=true
  -- The client table identifies the AP, but does not locate its uplink.
  out.nodes[#out.nodes+1]={id=apMac,mac=apMac,online=true,name='',addresses={}}
 end
 out.clients[#out.clients+1]={mac=m,wireless=wireless,parent=apMac,source=out.source,address=type(address)=='string'and #address<=45 and address:match('^[%x.:]+$')and address or nil,name=text(name)}
end
function M.omada(page,at,out)
 local rows=type(page)=='table'and page.errorCode==0 and list(page.result).data
 if type(rows)~='table'or (#rows==0 and next(rows)~=nil)then return end
 out=out or {at=at,nodes={},clients={},source='TP-Link Omada Open API',valid=true}
 out.ap_ids={};for _,a in ipairs(out.nodes)do out.ap_ids[a.mac]=true end
 for _,entry in ipairs(rows)do
  local c=list(entry);local m=mac(c.mac)
  local medium=c.wireless
  local byType=c.connectType==0 or c.connectType==1
  if type(medium)~='boolean' and (byType or c.connectType==2)then medium=byType end
  if m and c.active~=false and type(medium)=='boolean'and (not (byType or c.connectType==2)or medium==byType)then
   local apMac=medium and mac(c.apMac)or nil
   addClient(out,m,medium,apMac~=m and apMac or nil,c.ip,c.name)
  end
 end
 out.ap_ids=nil
 return out
end
function M.cli(body,at,flavor)
 local out={at=at,nodes={},clients={},ap_ids={},source=flavor=='h3c'and 'H3C 当前无线客户端查询'or '锐捷当前无线客户端查询',valid=false}
 if type(body)~='string'or #body>131072 then out.ap_ids=nil;return out end
 local header
 for line in body:gmatch('[^\r\n]+')do
  local low=line:lower():gsub('%s+',' ')
  if flavor=='h3c'and low:find('mac',1,true)and low:find('state',1,true)then
   header='state';out.valid=true
  elseif flavor=='h3c'and low:find('mac address username ap name rid ip address',1,true)then
   header='brief';out.valid=true
  elseif flavor=='ruijie'and low:find('sta mac',1,true)and low:find('wlan',1,true)then
   header='ruijie';out.valid=true
  elseif header then
   local first,rest=line:match('^%s*(%S+)%s+(.+)$');local m=mac(first)
   local bad=low:find('offline',1,true)or low:find('disassoc',1,true)or low:find('failed',1,true)
   if m and not bad then
    local apMac
    if header=='ruijie'then
     local _,ap=rest:match('^(%S+)%s+(%S+)%s+%d+%s+%d+')
     apMac=ap and mac(ap:match('^([^/]+)/%d+$'))
     addClient(out,m,true,apMac~=m and apMac or nil)
    elseif header=='brief'then
     local ap,ip=rest:match('^%S+%s+(%S+)%s+%d+%s+(%S+)%s+')
     if ap and ip then addClient(out,m,true)end
    elseif low:match('%f[%a]running%f[%A]')or low:match('%f[%a]online%f[%A]')or low:match('%f[%a]run%f[%A]')then
     addClient(out,m,true)
    end
   end
  end
 end
 out.ap_ids=nil
 return out
end
function M.merge(out,snapshots,diagnostics,contains)
 local map,macs,infrastructure,clientCount={},{},{},0;for _,n in ipairs(out.nodes)do map[n.id]=n;local m=mac(n.info.mac);if n.kind=='client'then clientCount=clientCount+1 end;if m and n.kind=='client'then macs[m]=macs[m]or {};macs[m][#macs[m]+1]=n elseif m then infrastructure[m]=true end end
 local observations,valid,completeSources={},0,0
 local function insert(n)
  if map[n.id]then return map[n.id]end
  if #out.nodes>=192 then out.partial=true;return end
  n.info=n.info or {};out.nodes[#out.nodes+1]=n;map[n.id]=n;return n
 end
 local function observe(m,wireless,source,at,parent,band,address,label,parentConflict,complete)
  if not m or type(wireless)~='boolean'then return end
  observations[m]=observations[m]or {};observations[m][#observations[m]+1]={wireless=wireless,source=text(source),at=at,parent=parent,parent_conflict=parentConflict==true,complete=complete==true,band=text(band),address=type(address)=='string'and #address<=45 and address:match('^[%x.:]+$')and address or nil,label=text(label)}
 end
 local function knownApParent(raw)
  local direct=type(raw)=='string' and map[raw]
  if direct and direct.kind=='wifi' then return direct.id end
  local m=mac(raw);if not m then return nil end
  local found,count=nil,0
  for _,candidate in ipairs(out.nodes)do
   if candidate.kind=='wifi' and (mac(candidate.info.mac)==m or mac(candidate.id)==m) then found=candidate;count=count+1 end
  end
  if count==1 then return found.id end
  return nil,count>1
 end
 for _,n in ipairs(out.nodes)do if n.kind=='client'and n.link=='wireless'then
  local localAssociation=false;for _,source in ipairs(list(n.info.sources))do if source=='HOSTAPD'then localAssociation=true end end
  if localAssociation then
   observe(mac(n.info.mac),true,'本机 hostapd 当前关联',out.sampled_at,n.info.local_wifi_parent or n.parent,n.info.band,nil,nil,false,false)
  end
  if n.info.ap_reported_parent then
   observe(mac(n.info.mac),true,n.info.ap_reported_source or 'AP/Mesh 当前客户端表',n.info.ap_reported_at, n.info.ap_reported_parent,n.info.band,nil,n.label,false,n.info.ap_reported_complete==true)
  end
 end end
 for _,s in ipairs(list(snapshots))do s=list(s);if type(s.at)=='number'and s.at<=out.sampled_at and out.sampled_at-s.at<=90 and(s.valid==true or #list(s.clients)>0)then
  valid=valid+1;if s.valid==true and s.truncated~=true and s.partial~=true then completeSources=completeSources+1 end;local parents={}
  for _,a in ipairs(list(s.nodes))do if a.online and (mac(a.mac)or a.controller==true)then
   local aliases={};for _,m in ipairs(list(a.macs))do if mac(m)then aliases[mac(m)]=true end end;if mac(a.mac)then aliases[mac(a.mac)]=true end
   local addressAliases={};for _,address in ipairs(list(a.addresses))do if type(address)=='string'and #address<=45 then addressAliases[address]=true end end
   if a.controller and type(s.address)=='string'then addressAliases[s.address]=true end
   local matches={};for _,n in ipairs(out.nodes)do if n.kind=='wifi'or a.controller and (n.kind=='network_device'or n.kind=='client')then
    local found=aliases[mac(n.info.mac)]or aliases[mac(n.id)]or false
    if not found then for _,address in ipairs(list(n.info.addresses))do if addressAliases[address]then found=true;break end end end
    if found then matches[#matches+1]=n end
   end end
   if #matches==0 and a.controller and type(s.address)=='string' then
    local group=insert({id='group:ap-uplink-unlocated',parent='router',kind='group',label='无线 AP · 上联待定位',state='sampled',link='reachability',evidence='已配置 AP 管理接口认证成功；物理上联尚无唯一证据',info={medium_group=true,configured_ap_group=true}})
    if group then
     local id='wifi:linksys:'..s.address:gsub('[^%w:.-]','')
     local target=insert({id=id,parent=group.id,kind='wifi',label='Linksys AP · '..s.address,state='associated',link='reachability',evidence='本轮 Linksys 管理接口认证成功并返回当前设备表',info={addresses={s.address},vendor='linksys',role='access_point',configured_access_point=true}})
     if target then parents[a.id]=target.id end
    end
   elseif #matches==1 then
    local target=matches[1]
    if a.controller then
     if target.kind=='client'then clientCount=math.max(0,clientCount-1);if out.counts then out.counts.clients=math.max(0,(tonumber(out.counts.clients)or 0)-1)end end
     target.kind='wifi';target.info.configured_access_point=true;target.info.vendor='linksys';target.info.role='access_point'
     target.state='associated';target.evidence='Linksys 管理地址认证成功并返回当前设备表；控制器在线'
    elseif a.online then target.state='associated';target.evidence='领势当前 Mesh 节点连接记录或客户端关联证明在线' end
    parents[a.id]=target.id
    if a.management_probe_result then matches[1].info.mesh_probe_result=a.management_probe_result;matches[1].info.mesh_probe_evidence=text(a.management_evidence) end
   end
  end end
  for _,c in ipairs(list(s.clients))do
   local parent,ambiguous=parents[c.parent],false
   if not parent then parent,ambiguous=knownApParent(c.parent) end
   observe(mac(c.mac),c.wireless,c.source or s.source,s.at,parent,c.band,c.address,c.name,ambiguous,s.valid==true and s.truncated~=true and s.partial~=true)
  end
 end end
 local function add(n)if #out.nodes>=192 then out.partial=true;return end;out.nodes[#out.nodes+1]=n;map[n.id]=n;return n end
 local function uniqueAccess(n)
  local observed=map[n.info.subnet_access]
  if observed and observed.info.role=='access'then return observed end
  if not contains then return end
  local match
  for _,iface in ipairs(out.nodes)do if iface.info.role=='access'then
   for _,prefix in ipairs(list(iface.info.addresses))do
    for _,address in ipairs(list(n.info.addresses))do if contains(prefix,address)then
     if match and match~=iface then return end
     match=iface
    end end
   end
  end end
  return match
 end
 for m,rows in pairs(observations)do
  local existing=macs[m]or {};local n=#existing==1 and existing[1]
  if #existing==0 and not infrastructure[m]then
   if clientCount<96 then local c=rows[1];n=add({id='client:'..m,parent='router',kind='client',label=c.label~=''and c.label or c.address or m,state='sampled',link='reachability',evidence='无线采集来源当前终端；转发父级待定位',info={mac=m,addresses=c.address and {c.address}or {},sources={},remote_only=true}});if n then clientCount=clientCount+1 end
   else out.partial=true end
  end
  if n then
   local types,parents,sources={},{},{};local at=0;local band;local parentConflict=false
   for _,r in ipairs(rows)do
    types[r.wireless and 'wireless'or 'wired']=true;sources[r.source]=true
    at=math.max(at,r.at);if r.band~=''then band=r.band end
   end
   -- A current AP/hostapd station record proves wireless access. Do not let
   -- a bridge/FDB or secondary wired observation erase that direct evidence.
   local medium=types.wireless and 'wireless'or 'wired'
   for _,r in ipairs(rows)do
    if (medium=='wireless' and r.wireless) or (medium=='wired' and not r.wireless)then
     if r.parent then parents[r.parent]=true end
     if r.parent_conflict then parentConflict=true end
    end
   end
   local ss={};for s in pairs(sources)do ss[#ss+1]=s end;table.sort(ss)
   n.info.connection_medium=medium;n.info.medium_at=at;n.info.medium_sources=ss;n.info.medium_conflict=nil
   n.info.medium_secondary_wired=medium=='wireless' and types.wired or nil;n.info.band=band or n.info.band
   local parent,pc=nil,0;for p in pairs(parents)do parent=p;pc=pc+1 end
   local associationComplete=false
   if medium=='wireless' and pc==1 and not parentConflict then for _,r in ipairs(rows)do if r.complete and r.wireless and r.parent==parent then associationComplete=true;break end end end
   if medium=='unknown' then
    n.link='reachability';n.info.ap_association=nil;n.info.medium_ap_pending=nil;n.info.ap_parent_conflict=true
    local id='group:medium:conflict'
    if not map[id]then add({id=id,parent='router',kind='group',label='终端接入方式待核实',state='sampled',link='reachability',evidence='本轮无线与有线来源同时报告该 MAC；不据此指定 AP 或交换机',info={medium_group=true,medium_conflict=true}})end
    if map[id]then n.parent=id end
   elseif medium=='wired' then
    n.info.association_complete=nil
    local ap=pc==1 and map[parent] or nil
    local switchPort=map[n.info.switch_port]
    local localPort=type(n.info.local_port)=='string'and map['if:'..n.info.local_port]
    local port=switchPort and switchPort.kind=='switch_port'and switchPort or localPort
    if port and not (ap and ap.info.backhaul) then
     n.parent=port.id;n.link='learned';n.info.ap_association=nil;n.info.forwarding_parent=nil
     n.info.shared_downstream_id=nil;n.info.attachment_pending=nil;n.info.display_switch=nil
     n.evidence='当前有线接入与 MAC 转发表端口对应；表示该端口下游，可能经过其他交换设备'
    else
     local cursor,seen=ap or map[n.parent],{}
     local anchor,wirelessBackhaul
     while cursor and not seen[cursor.id]do
      seen[cursor.id]=true
      if cursor.info.backhaul and cursor.link=='wireless'then wirelessBackhaul=true end
      if cursor.info.role=='access' or cursor.kind=='switch' and not wirelessBackhaul then anchor=cursor;break end
      cursor=map[cursor.parent]
     end
     anchor=anchor or uniqueAccess(n) or ap
     if anchor then
      local id='group:wired:'..anchor.id
      if not map[id]then add({id=id,parent=anchor.id,kind='group',label='有线终端 · LAN 口待定位',state='sampled',link='reachability',evidence='已知有线接入，具体 LAN 口待定位',info={medium_group=true}})end
      if map[id]then
       n.parent=id;n.link='reachability';n.info.ap_association=anchor==ap and true or nil
       n.info.association_at=anchor==ap and at or nil;n.info.attachment_pending=nil
       n.info.shared_downstream_id=nil;n.info.forwarding_parent=nil
       n.evidence='当前有线终端；'..table.concat(ss,' / ')..'；具体 LAN 口待定位'
      end
     end
    end
   elseif medium=='wireless' then
    if pc==1 and map[parent] and parent~=n.id and not parentConflict then
     n.parent=parent;n.link='wireless';n.info.ap_association=true;n.info.association_complete=associationComplete or nil;n.info.asus_pending=nil;n.info.ap_parent_conflict=nil;n.info.ap_parent_candidates=nil
     n.info.association_at=at;n.info.medium_ap_pending=nil;n.info.attachment_pending=nil
     n.info.shared_downstream_id=nil;n.info.forwarding_parent=nil;n.info.display_switch=nil
     n.evidence='当前客户端 MAC 与唯一 AP/Mesh 父级匹配；'..table.concat(ss,' / ')..(n.info.medium_secondary_wired and '；有线观察不覆盖本轮 AP 关联证据' or '')
    else
     local conflict=parentConflict or pc>1
     local id=conflict and 'group:wifi:parent-conflict'or 'group:wifi:ap-unlocated'
     local label=conflict and '无线终端 · AP关联待核实'or '无线终端 · AP待定位'
     local evidence=conflict and '多个当前 AP/Mesh 父级证据冲突；保留 Wi-Fi 判断，不指定父节点'or '已确认当前 Wi-Fi 接入，但没有唯一 AP/Mesh 客户端关联记录'
     if not map[id]then add({id=id,parent='router',kind='group',label=label,state='sampled',link='reachability',evidence=evidence,info={medium_group=true,medium_ap_pending=not conflict,ap_parent_conflict=conflict}})end
     if map[id]then
      n.parent=id;n.link='wireless';n.info.ap_association=nil;n.info.association_complete=nil;n.info.asus_pending=nil;n.info.association_at=nil
      n.info.medium_ap_pending=not conflict;n.info.ap_parent_conflict=conflict
      n.info.ap_parent_candidates=pc>1 and (function()local a={};for p in pairs(parents)do a[#a+1]=p end;table.sort(a);return a end)()or nil
      n.info.shared_downstream_id=nil;n.info.forwarding_parent=nil;n.info.display_switch=nil
      n.evidence=evidence..'；'..table.concat(ss,' / ')..(n.info.medium_secondary_wired and '；有线观察不覆盖本轮 AP 关联证据' or '')
     end
    end
   end
  end
 end
 out.counts.medium_wireless=0;out.counts.medium_wired=0;out.counts.medium_unknown=0
 for _,n in ipairs(out.nodes)do if n.kind=='client'then
  local medium=n.info.connection_medium;if medium~='wireless'and medium~='wired'then medium='unknown'end;n.info.connection_medium=medium
  out.counts['medium_'..medium]=out.counts['medium_'..medium]+1
  local p=n;local seen={};local backhaul=false
  while p and not seen[p.id]do seen[p.id]=true;if p.info.backhaul and p.link=='wireless'then backhaul=true end;p=map[p.parent]end
  n.info.wireless_path=medium=='wireless'and 'terminal'or backhaul and 'backhaul'or nil
 end end
 out.counts.nodes=#out.nodes;out.counts.clients=0;for _,n in ipairs(out.nodes)do if n.kind=='client'then out.counts.clients=out.counts.clients+1 end end
 out.wireless={valid_sources=valid,complete_sources=completeSources,targets=list(diagnostics),state=valid>0 and 'readable'or 'unavailable'}
 return out
end
return M
