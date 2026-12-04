-- Bounded numeric-OID parser and conservative graph merger. No credentials.
local M={}
local function str(v)return type(v)=='string'and (v:gsub('[%z\1-\31\127]',' ')):sub(1,240)or ''end
local function mac(v)
 if type(v)~='string'then return nil end
 if #v==6 then return (v:gsub('.',function(c)return string.format('%02x:',c:byte())end)):sub(1,-2)end
 v=v:lower():gsub(' ',''):gsub('-',':');return v:match('^%x%x:%x%x:%x%x:%x%x:%x%x:%x%x$')and v or nil
end
local function num(v)return type(v)=='number'and v or nil end
local function keys(t)local r={};for k in pairs(t)do r[#r+1]=k end;table.sort(r);return r end
function M.parse(body)
 local values={};if type(body)~='string'or #body>131072 then return values end
 local oid,typ,value
 local function finish()
  if not oid then return end
  if typ=='Hex-STRING'then
   local bytes={};local valid=value:gsub('%x%x',''):gsub('%s','')==''
   if valid then for h in value:gmatch('%x%x')do bytes[#bytes+1]=string.char(tonumber(h,16))end;values[oid]=table.concat(bytes)end
  elseif typ=='STRING'then values[oid]=value:match('^"(.*)"$')or value
  elseif typ=='INTEGER'or typ=='Gauge32'or typ=='Counter32'or typ=='Counter64'or typ=='Unsigned32' then values[oid]=tonumber(value)or tonumber(value:match('%((%d+)%)'))
  elseif typ=='OID'then values[oid]=value end
 end
 for line in body:gmatch('[^\r\n]+')do
  local o,t,v=line:match('^%.?([%d.]+)%s*=%s*([%w%-]+):%s*(.*)$')
  if o then finish();oid,typ,value=o,t,v
  elseif oid and typ=='Hex-STRING'and line:match('^%s+[%x%s]+$')then value=value..' '..line
  else finish();oid=nil end
 end
 finish();return values
end
local function column(t,base,fn)
 for o,v in pairs(t)do if o:sub(1,#base)==base then local suffix=o:sub(#base+1);if suffix:match('^%d[%d.]*$')then fn(suffix,v)end end end
end
local function octetMac(index)
 local b={};for part in index:gmatch('%d+')do local n=tonumber(part);if n>255 then return nil end;b[#b+1]=string.format('%02x',n)end
 return #b==6 and table.concat(b,':')or nil
end
function M.decode(meta,t)
 local s={address=str(meta.address),label=str(meta.label),ports={},bridge={},fdb={},neighbors={}}
 s.name=str(t['1.3.6.1.2.1.1.5.0']);s.description=str(t['1.3.6.1.2.1.1.1.0']);s.mac=mac(t['1.3.6.1.2.1.17.1.1.0'])
 local function port(i)if not i:match('^%d+$')then return nil end;s.ports[i]=s.ports[i]or {index=i};return s.ports[i]end
 local fields={[2]='name',[6]='mac',[8]='status',[10]='rx32',[16]='tx32',[5]='speed'}
 for col,key in pairs(fields)do column(t,'1.3.6.1.2.1.2.2.1.'..col..'.',function(i,v)local p=port(i);if p then p[key]=key=='name'and str(v)or key=='mac'and mac(v)or num(v)end end)end
 for col,key in pairs({[1]='ifname',[6]='rx64',[10]='tx64',[15]='speed_mbps'})do column(t,'1.3.6.1.2.1.31.1.1.1.'..col..'.',function(i,v)local p=port(i);if p then p[key]=key=='ifname'and str(v)or num(v)end end)end
 column(t,'1.3.6.1.2.1.17.1.4.1.2.',function(i,v)if num(v)then s.bridge[i]=tostring(v)end end)
 local function learn(base,statusBase,q)
  column(t,base,function(i,v)
   local mindex=q and i:match('^%d+%.(.+)$')or i;local m=mindex and octetMac(mindex);local state=t[statusBase..i]
   -- Only learned dynamic entries. FDB ID is NOT a VLAN ID.
   local p=num(v)and s.bridge[tostring(v)];if m and state==3 and p and s.ports[p]then s.fdb[m]=s.fdb[m]or {};s.fdb[m][p]=true end
  end)
 end
 learn('1.3.6.1.2.1.17.4.3.1.2.','1.3.6.1.2.1.17.4.3.1.3.',false)
 learn('1.3.6.1.2.1.17.7.1.2.2.1.2.','1.3.6.1.2.1.17.7.1.2.2.1.3.',true)
 local localPorts={}
 column(t,'1.0.8802.1.1.2.1.3.7.1.3.',function(i,v)
  local candidates={};local id=str(v)
  for idx,p in pairs(s.ports)do if id~=''and (id==p.name or id==p.ifname or mac(v)and mac(v)==p.mac)then candidates[idx]=true end end
  local a=keys(candidates);if #a==1 then localPorts[i]=a[1]elseif #a==0 and s.bridge[i]then localPorts[i]=s.bridge[i]end
 end)
 column(t,'1.0.8802.1.1.2.1.4.1.1.5.',function(i,v)
  local _,lp=i:match('^(%d+)%.(%d+)%.%d+$');local p=lp and localPorts[lp];local base='1.0.8802.1.1.2.1.4.1.1.'
  if p and s.ports[p]then
   local cm=t[base..'4.'..i]==4 and mac(v)or nil
   s.neighbors[#s.neighbors+1]={port=p,mac=cm,name=str(t[base..'9.'..i]),remote_port=str(t[base..'7.'..i]),description=str(t[base..'10.'..i])}
  end
 end)
 s.available=s.name~=''or next(s.ports)~=nil
 return s
end
function M.merge(out,switches)
 local map={};for _,n in ipairs(out.nodes)do map[n.id]=n end
 local function add(n)
  if map[n.id]then return map[n.id]end
  if #out.nodes>=192 then out.partial=true;return nil end
  n.info=n.info or {};out.nodes[#out.nodes+1]=n;map[n.id]=n;return n
 end
 local roots,ident,ambiguous={},{},{}
 local managementCopies={}
 local routerMac={};for _,n in ipairs(out.nodes)do if n.device and n.info.mac then routerMac[n.info.mac]=n.id end end
 for i,s in ipairs(switches)do
  s.id='switch:'..s.address;s.portids={}
  local n=add({id=s.id,parent='router',kind='switch',label=s.label~=''and s.label or s.name~=''and s.name or s.address,state=s.available and 'sampled'or 'unavailable',link='reachability',evidence='只读 SNMP 管理目标；上联位置待识别',info={addresses={s.address},model=s.description,mac=s.mac,sources={s.available and 'SNMP'or '配置目标'},sampled_at=out.sampled_at}})
  s.management_interfaces={}
  for _,c in ipairs(out.nodes)do if c.kind=='client'then
   local found=false;for _,address in ipairs(c.info.addresses or {})do if address==s.address then found=true end end
   if found then
    for _,iface in ipairs(c.info.interfaces or {})do s.management_interfaces[iface]=true end
    if n then n.info.management_interfaces=keys(s.management_interfaces);n.info.management_mac=c.info.mac end
    if #(c.info.addresses or {})==1 then managementCopies[c.id]=true end
   end
  end end
  if s.mac then if ident[s.mac]then ambiguous[s.mac]=true else ident[s.mac]=s end end
 end
 for m in pairs(ambiguous)do ident[m]=nil end
 -- A readable management address alone is not a physical router-switch edge.
 for _,s in ipairs(switches)do
  local anchors={}
  for _,n in ipairs(out.nodes)do if n.link=='lldp'and mac(n.info.chassis_id)==s.mac and s.mac then anchors[n.parent]=true end end
  for _,v in ipairs(s.neighbors)do if v.mac and routerMac[v.mac]then anchors[routerMac[v.mac]]=true end end
  local a=keys(anchors);if #a==1 and map[s.id]then map[s.id].parent=a[1];map[s.id].link='lldp';map[s.id].evidence='LLDP chassis MAC 与本机接口或交换机标识唯一对应';roots[s.id]=true end
 end
 local totalPorts=0
 for _,s in ipairs(switches)do
  for _,idx in ipairs(keys(s.ports))do
   local p=s.ports[idx];if totalPorts>=96 then out.partial=true;break end
   local label=p.ifname and p.ifname~=''and p.ifname or p.name and p.name~=''and p.name or 'ifIndex '..idx
   local n=add({id=s.id..':port:'..idx,parent=s.id,kind='switch_port',label=label,state=p.status==1 and 'up'or p.status==2 and 'down'or 'unknown',link='membership',evidence='SNMP IF-MIB 接口表；接口不一定是机箱物理端口',info={ifindex=idx,mac=p.mac,speed_mbps=p.speed_mbps or p.speed and p.speed/1000000,rx_bytes=p.rx64 or p.rx32,tx_bytes=p.tx64 or p.tx32,counter_bits=p.rx64 and 64 or 32,sources={'SNMP IF-MIB'}}})
   if n then totalPorts=totalPorts+1;s.portids[idx]=n.id end
  end
 end
 -- A unique router-MAC FDB port AND management-neighbor interface can
 -- place a single switch on that access network, strictly as inference.
 -- Several configured switches on that network cannot establish their order.
 local networkCandidates={}
 for _,sw in ipairs(switches)do
  local candidates={}
  for m,localid in pairs(routerMac)do
   local ps=keys(sw.fdb[m]or {});local localnode=map[localid]
   if #ps==1 and sw.portids[ps[1]]and sw.ports[ps[1]].status==1 then
    for iface in pairs(sw.management_interfaces)do
     local target=map['if:'..iface]
     if target and (localnode.device==iface or localnode.parent==target.id)then candidates[target.id..'|'..ps[1]]={parent=target.id,port=ps[1]}end
    end
   end
  end
  local ks=keys(candidates)
  if #ks==1 then local c=candidates[ks[1]];c.sw=sw;networkCandidates[c.parent]=networkCandidates[c.parent]or {};table.insert(networkCandidates[c.parent],c)end
 end
 for parent,candidates in pairs(networkCandidates)do
  if #candidates==1 then local c=candidates[1];local sw=c.sw
   if not roots[sw.id]and map[sw.id]then
    map[sw.id].parent=parent;map[sw.id].link='learned';map[sw.id].evidence='管理地址邻居接口与本机 MAC 的唯一动态 FDB 端口匹配：接入网络推断，不证明物理直连'
    map[sw.id].info.uplink_port=c.port;sw.inferred_uplink=c.port;roots[sw.id]=true
   end
  end
 end
 -- Expand from located roots; inferred root attachment remains dashed.

 for _=1,4 do
  local proposals={}
  for _,s in ipairs(switches)do if roots[s.id]then
   for _,v in ipairs(s.neighbors)do local other=v.mac and ident[v.mac];local parent=s.portids[v.port]
    if other and other~=s and not roots[other.id]and parent then proposals[other.id]=proposals[other.id]or {};proposals[other.id][parent]=true end
   end
  end end
  local changed=false
  for id,parents in pairs(proposals)do local a=keys(parents);if #a==1 and map[id]then map[id].parent=a[1];map[id].link='lldp';map[id].evidence='交换机 LLDP chassis MAC 唯一对应；从已定位上联向下展开';roots[id]=true;changed=true end end
  if not changed then break end
 end
 local unplaced
 for _,s in ipairs(switches)do if not roots[s.id]and map[s.id]then
  unplaced=unplaced or add({id='group:switch-unplaced',parent='router',kind='group',label='交换机 · 上联位置未确认',link='reachability',state='unknown',evidence='管理可达不等于物理直连'})
  map[s.id].parent=unplaced and unplaced.id or 'router'
 end end
 -- De-duplicate local LLDP placeholders only when their chassis MAC resolves.
 local drop=managementCopies
 for _,n in ipairs(out.nodes)do if n.kind=='network_device'and n.link=='lldp'and ident[mac(n.info.chassis_id)]then drop[n.id]=true end end
 for _,s in ipairs(switches)do
  for i,v in ipairs(s.neighbors)do
   local parent=s.portids[v.port]
   if parent and not (v.mac and (ident[v.mac]or routerMac[v.mac]))then add({id=s.id..':neighbor:'..i,parent=parent,kind='network_device',label=v.name~=''and v.name or v.mac or 'LLDP 邻居',state='neighbor',link='lldp',evidence='交换机 LLDP 邻居通告；未读取该邻居内部端口',info={mac=v.mac,remote_port=v.remote_port,description=v.description,sources={'SNMP LLDP-MIB'}}})end
  end
 end
 local function ancestor(a,b)
  local seen={};while b and map[b]and not seen[b]do if a==b then return true end;seen[b]=true;b=map[b].parent end;return false
 end
 for _,n in ipairs(out.nodes)do if n.kind=='client'and n.link~='wireless'then
  local candidates={}
  for _,s in ipairs(switches)do local ps=keys(s.fdb[n.info.mac]or {});if #ps==1 and s.portids[ps[1]]then candidates[#candidates+1]={s=s,p=s.portids[ps[1]]}end end
  local best={}
  for _,c in ipairs(candidates)do
   local valid=c.s.portids[c.s.inferred_uplink or '']~=c.p;for _,other in ipairs(candidates)do if other~=c and not ancestor(other.s.id,c.s.id)then valid=false end end
   -- Do not place a client on an uplink or a known inter-switch port.
   for _,s in ipairs(switches)do if map[s.id]and map[s.id].parent==c.p then valid=false end end
   for _,v in ipairs(c.s.neighbors)do if c.s.portids[v.port]==c.p and v.mac and routerMac[v.mac]then valid=false end end
   if valid then best[#best+1]=c end
  end
  if #best==1 then
   local c=best[1];local g=add({id='group:'..c.p..':learned',parent=c.p,kind='group',label='端口下游 · 直连未确认',state='unknown',link='learned',evidence='BRIDGE/Q-BRIDGE 动态 MAC 学习；不代表终端直接插在此端口'})
   if g then n.parent=g.id;n.link='learned';n.evidence='动态 FDB 端口唯一，跨交换机候选在同一已定位 LLDP 分支；仍不证明终端直连';n.info.sources[#n.info.sources+1]='SNMP FDB'end
  elseif #candidates>0 then n.info.switch_candidates=#candidates;n.evidence=n.evidence..'；交换机端口关联存在歧义，保留原位置'end
 end end
 local kept={};for _,n in ipairs(out.nodes)do if not drop[n.id]then kept[#kept+1]=n end end;out.nodes=kept
 out.counts.clients=0;for _,n in ipairs(kept)do if n.kind=='client'then out.counts.clients=out.counts.clients+1 end end
 out.counts.nodes=#kept;out.counts.switches=#switches;out.counts.switch_ports=totalPorts
 local readable=0;for _,s in ipairs(switches)do if s.available then readable=readable+1 end end
 out.counts.readable_switches=readable;out.capabilities.remote_snmp=readable>0
 out.warnings[2]='默认采集本机信息；配置交换机后增强读取远端接口、LLDP 与 MAC 表，缺失关系仍保留未知。不进行网络扫描或手动层级配置。'
 out.warnings[#out.warnings+1]='上联的 MAC/邻居交叉判断仅为虚线推断；多交换机候选不唯一时不推断层级。交换机仅使用显式配置的只读 SNMPv2c 目标，不扫描网络。LLDP 用于邻居关系，FDB 只表示下游学习；未定位上联的交换机单独分组。'
 return out
end
return M
