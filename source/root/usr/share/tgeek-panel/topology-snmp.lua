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
local onlineStates={sampled=true,recent=true,neighbor=true,['local']=true,up=true,associated=true,associated_unverified=true,web_online=true}
local function onlineNow(n)return n and onlineStates[n.state]==true end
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
 local s={address=str(meta.address),label=str(meta.label),ports={},bridge={},fdb={},neighbors={},vlans={},fdb_vlans={}}
 s.name=str(t['1.3.6.1.2.1.1.5.0']);s.description=str(t['1.3.6.1.2.1.1.1.0']);s.mac=mac(t['1.3.6.1.2.1.17.1.1.0'])
 local function port(i)if not i:match('^%d+$')then return nil end;s.ports[i]=s.ports[i]or {index=i};return s.ports[i]end
 local fields={[3]='iftype',[2]='name',[6]='mac',[8]='status',[10]='rx32',[16]='tx32',[5]='speed'}
 for col,key in pairs(fields)do column(t,'1.3.6.1.2.1.2.2.1.'..col..'.',function(i,v)local p=port(i);if p then p[key]=key=='name'and str(v)or key=='mac'and mac(v)or num(v)end end)end
 for col,key in pairs({[1]='ifname',[6]='rx64',[10]='tx64',[15]='speed_mbps'})do column(t,'1.3.6.1.2.1.31.1.1.1.'..col..'.',function(i,v)local p=port(i);if p then p[key]=key=='ifname'and str(v)or num(v)end end)end
 column(t,'1.3.6.1.2.1.17.1.4.1.2.',function(i,v)if i:match('^%d+$')and num(v)and v>0 and v<=2147483647 and v%1==0 then s.bridge[i]=tostring(v);port(tostring(v))end end)
 -- bridgePort is a separate namespace. Keep it usable for FDB/VLAN joins
 -- even when firmware omits dot1dBasePortIfIndex, without inventing a NIC.
 local function bridgePort(bp)
  -- RFC 4188 dot1dBasePort is 1..65535, independent of capture/graph caps.
  if not bp:match('^%d+$')or tonumber(bp)<1 or tonumber(bp)>65535 then return end
  local idx=s.bridge[bp]
  if not idx then idx='bp'..bp;s.bridge[bp]=idx;s.ports[idx]={index=idx,name='桥端口 '..bp..'（物理口未映射）',mapping='bridge_only'}end
  s.ports[idx].bridge_port=bp
  return idx
 end
 column(t,'1.3.6.1.2.1.17.1.4.1.1.',function(bp,v)if num(v)then bridgePort(bp)end end)
 local function portBits(bits)
  local out={};if type(bits)~='string'or #bits>256 then return out end
  for i=1,#bits do local byte=bits:byte(i);for bit=0,7 do if math.floor(byte/2^(7-bit))%2==1 then
   local bp=tostring((i-1)*8+bit+1);local idx=bridgePort(bp);out[#out+1]={bridge_port=bp,port_key=idx,ifindex=idx and s.ports[idx].mapping~='bridge_only'and idx or nil}
  end end end
  return out
 end
 local latest={}
 column(t,'1.3.6.1.2.1.17.7.1.4.2.1.3.',function(i,v)
  local time,id=i:match('^(%d+)%.(%d+)$');local vid=tonumber(id)
  if time and vid and vid>=1 and vid<=4094 and num(v)and (not latest[id]or tonumber(time)>latest[id])then
   latest[id]=tonumber(time);s.vlans[id]={id=vid,fdb_id=v,name=str(t['1.3.6.1.2.1.17.7.1.4.3.1.1.'..id]),ports=portBits(t['1.3.6.1.2.1.17.7.1.4.2.1.4.'..i]),untagged=portBits(t['1.3.6.1.2.1.17.7.1.4.2.1.5.'..i])}
  end
 end)
 -- If the current VLAN table is unavailable, static membership stays labelled static.
 column(t,'1.3.6.1.2.1.17.7.1.4.3.1.1.',function(id,v)
  local vid=tonumber(id);if vid and vid>=1 and vid<=4094 and not s.vlans[id]then s.vlans[id]={id=vid,name=str(v),static=true,ports=portBits(t['1.3.6.1.2.1.17.7.1.4.3.1.2.'..id]),untagged=portBits(t['1.3.6.1.2.1.17.7.1.4.3.1.4.'..id])}end
 end)
 column(t,'1.3.6.1.2.1.17.7.1.4.5.1.1.',function(bp,v)if num(v)and v>=1 and v<=4094 then local idx=bridgePort(bp);if idx then s.ports[idx].pvid=v end end end)
 local mi=t['1.3.6.1.2.1.4.20.1.2.'..s.address]
 if num(mi)and mi>0 then s.management_ifindex=tostring(mi);local p=s.ports[s.management_ifindex];if p then s.management_interface=p.ifname or p.name;s.management_iftype=p.iftype end end
 local function learn(base,statusBase,q)
  column(t,base,function(i,v)
   local mindex=q and i:match('^%d+%.(.+)$')or i;local m=mindex and octetMac(mindex);local state=t[statusBase..i]
   -- Only learned dynamic entries. FDB ID is NOT a VLAN ID.
   local p=num(v)and state==3 and bridgePort(tostring(v));if m and state==3 and p and s.ports[p]then s.fdb[m]=s.fdb[m]or {};s.fdb[m][p]=true
    if q then local fid=tonumber(i:match('^(%d+)%.'));for id,vl in pairs(s.vlans)do if vl.fdb_id==fid then s.fdb_vlans[m]=s.fdb_vlans[m]or {};s.fdb_vlans[m][id]=s.fdb_vlans[m][id]or {};s.fdb_vlans[m][id][p]=true end end end
   end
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
   -- lldpRemSysCapEnabled is BITS, MSB first. Supported-but-disabled
   -- capabilities must not turn a station into an AP or forwarding device.
   local enabled=t[base..'12.'..i];local byte=type(enabled)=='string'and enabled:byte(1)or 0
   s.neighbors[#s.neighbors+1]={port=p,mac=cm,name=str(t[base..'9.'..i]),remote_port=str(t[base..'7.'..i]),description=str(t[base..'10.'..i]),forwarding_capabilities={bridge=math.floor(byte/32)%2==1,wlan=math.floor(byte/16)%2==1}}
  end
 end)
 s.diagnostics={bridge_ports=0,mapped_bridge_ports=0,dynamic_macs=0}
 for _,idx in pairs(s.bridge)do s.diagnostics.bridge_ports=s.diagnostics.bridge_ports+1;if s.ports[idx]and s.ports[idx].mapping~='bridge_only'then s.diagnostics.mapped_bridge_ports=s.diagnostics.mapped_bridge_ports+1 end end
 for _ in pairs(s.fdb)do s.diagnostics.dynamic_macs=s.diagnostics.dynamic_macs+1 end
 local objectId=str(t['1.3.6.1.2.1.1.2.0'])
 local hasPvid=false
 for _,p in pairs(s.ports)do if p.pvid then hasPvid=true;break end end
 s.read_capabilities={
  object_id=objectId:match('^%.?%d[%d.]+$')and objectId or nil,
  port_map=s.diagnostics.mapped_bridge_ports>0,
  mac_table=s.diagnostics.dynamic_macs>0,
  vlan=next(s.vlans)~=nil or hasPvid,
  lldp=#s.neighbors>0
 }
 for _,configured in ipairs(type(meta.terminal_ports)=='table'and meta.terminal_ports or {})do
  if type(configured)=='string'then
   local wanted=configured:lower()
   for idx,p in pairs(s.ports)do
    if p.mapping~='bridge_only' and (idx:lower()==wanted or p.ifname and p.ifname:lower()==wanted or p.name and p.name:lower()==wanted)then
     p.confirmed_terminal=true;p.terminal_port_source='交换机配置中人工确认的物理终端接入口'
    end
   end
  end
 end
 s.available=s.name~=''or next(s.ports)~=nil
 return s
end
function M.decode_web(meta,now,probe)
 local sw=M.decode(meta,{})
 sw.web=true
 sw.web_url=meta.web_url
 sw.web_probe_status=type(probe)=='table'and probe.status or nil
 if type(probe)=='table'and (probe.status=='online'or probe.status=='offline')then
  sw.web_reachable=probe.status=='online'
  sw.web_http_status=tonumber(probe.http_status)
  sw.web_probe_at=now
 end
 sw.sampled_at=meta.web_at
 if now<meta.web_at or now-meta.web_at>=86400 then return sw end
 for line in meta.web_fdb:gmatch('[^\n]+')do
  local m,vid,p=line:match('^(%S+) (%d+) (%d+)$')
  if not m then m,p=line:match('^(%S+) (%d+)$')end
  if m then
   local idx='web'..p
   sw.ports[idx]={name='Web 端口 '..p,mapping='web_reported'}
   sw.fdb[m]=sw.fdb[m]or {};sw.fdb[m][idx]=true
   if vid then
    sw.fdb_vlans[m]=sw.fdb_vlans[m]or {}
    sw.fdb_vlans[m][vid]=sw.fdb_vlans[m][vid]or {}
    sw.fdb_vlans[m][vid][idx]=true
   end
  end
 end
 sw.available=next(sw.ports)~=nil
 return sw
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
 local routerMac,duplicated={},{};local physical=false;for _,n in ipairs(out.nodes)do if n.info.physical then physical=true end end
 local function localPorts(n,seen)
  seen=seen or {};if not n or seen[n.id]then return {}end;seen[n.id]=true;if n.info.physical then return {[n.id]=true}end
  local found={};local function addPorts(p)for id in pairs(localPorts(p,seen))do found[id]=true end end
  if n.lower and n.lower~=n.device then addPorts(map['if:'..n.lower])end
  if n.kind=='bridge'then for _,p in ipairs(out.nodes)do if p.master==n.device then addPorts(p)end end end
  return found
 end
 for _,n in ipairs(out.nodes)do if n.device and n.info.mac then
  local id=n.id;if physical then local ps=keys(localPorts(n));id=#ps==1 and ps[1]or nil end
  if id then local m=n.info.mac;if routerMac[m]and routerMac[m]~=id then duplicated[m]=true else routerMac[m]=id end end
 end end;for m in pairs(duplicated)do routerMac[m]=nil end
 for i,s in ipairs(switches)do
  s.id='switch:'..s.address;s.portids={}
  local state=s.web and s.web_reachable==true and 'web_online' or s.web and s.web_reachable==false and 'web_offline' or s.available and 'sampled' or 'unavailable'
  local n=add({id=s.id,parent='router',kind='switch',label=s.label~=''and s.label or s.name~=''and s.name or s.address,state=state,link='reachability',evidence=s.web and (s.web_reachable==true and 'Web 管理页返回 HTTP 响应；上联位置待识别' or s.web_reachable==false and 'Web 管理页本轮未响应；上联位置待识别' or 'Web 管理目标；上联位置待识别') or '只读 SNMP 管理目标；上联位置待识别',info={addresses={s.address},model=s.description,mac=s.mac,web_url=s.web and s.web_url or nil,web_reachable=s.web_reachable,web_http_status=s.web_http_status,web_probe_at=s.web_probe_at,sources={s.web and (s.web_reachable and 'Web 探测响应' or s.available and 'Web MAC 表快照' or 'Web 管理目标') or s.available and 'SNMP' or '配置目标'},sampled_at=s.sampled_at or out.sampled_at,management_interface=s.management_interface,management_ifindex=s.management_ifindex,management_iftype=s.management_iftype,chassis_id=s.mac,port_diagnostics=not s.web and s.diagnostics or nil,read_capabilities=s.read_capabilities}})
  if not s.web and s.diagnostics and s.diagnostics.mapped_bridge_ports<s.diagnostics.bridge_ports then out.warnings[#out.warnings+1]='交换机 '..s.address..' 只读端口诊断：bridgePort→ifIndex 映射 '..s.diagnostics.mapped_bridge_ports..'/'..s.diagnostics.bridge_ports..'；缺失时按交换机桥端口关联 MAC/VLAN，不把桥端口编号当作机箱物理口号。'end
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
   local n=add({id=s.id..':port:'..idx,parent=s.id,kind='switch_port',label=label,state=p.status==1 and 'up'or p.status==2 and 'down'or 'unknown',link='membership',evidence=s.web and 'Web 页面报告的端口号；机箱端口映射待核实'or p.mapping=='bridge_only'and '交换机 BRIDGE/Q-BRIDGE 桥端口；物理接口映射缺失，不等同于机箱口号'or 'SNMP IF-MIB 接口表及已读取的桥端口映射；接口不一定是机箱物理端口',info={ifindex=not s.web and p.mapping~='bridge_only'and idx or nil,bridge_port=p.bridge_port,port_mapping=p.mapping,pvid=p.pvid,mac=p.mac,speed_mbps=p.speed_mbps or p.speed and p.speed/1000000,rx_bytes=p.rx64 or p.rx32,tx_bytes=p.tx64 or p.tx32,counter_bits=p.rx64 and 64 or 32,iftype=p.iftype,sources={s.web and 'Web MAC 表快照'or p.mapping=='bridge_only'and 'SNMP BRIDGE/Q-BRIDGE 桥端口'or 'SNMP IF-MIB'},confirmed_terminal_port=not s.web and p.confirmed_terminal==true,terminal_port_source=p.terminal_port_source}})
   if n then totalPorts=totalPorts+1;s.portids[idx]=n.id end
  end
 end
 -- VLAN members are logical switch objects. They do not establish WAN/LAN roles.
 local vlanCount=0
 for _,sw in ipairs(switches)do
  for _,id in ipairs(keys(sw.vlans or {}))do
   if vlanCount>=32 then out.partial=true;break end
   local v=sw.vlans[id];local members,untagged={},{}
   local function label(p)local iface=sw.ports[p.port_key or p.ifindex];return iface and (iface.ifname or iface.name or 'ifIndex '..p.ifindex)or '桥端口 '..p.bridge_port..'（物理口未映射）'end
   for _,p in ipairs(v.ports)do members[#members+1]=label(p)end
   for _,p in ipairs(v.untagged)do untagged[#untagged+1]=label(p)end
   local n=add({id=sw.id..':vlan:'..id,parent=sw.id,kind='switch_vlan',label='VLAN '..id..(v.name~=''and ' · '..v.name or ''),state='sampled',link='membership',evidence=v.static and 'Q-BRIDGE 静态 VLAN 配置；不是当前流量观测'or 'Q-BRIDGE 当前 VLAN 表；不推测其 WAN/LAN 用途',info={vlan=v.id,fdb_id=v.fdb_id,ports=members,untagged_ports=untagged,sources={'SNMP Q-BRIDGE-MIB'}}})
   if n then vlanCount=vlanCount+1 end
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
   if #ps==1 and sw.portids[ps[1]]and(sw.ports[ps[1]].status==1 or sw.ports[ps[1]].mapping=='bridge_only'or sw.web)then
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
 -- Preserve all uniquely learned local-NIC ports for a switch carrying LAN and WAN.
 for _,sw in ipairs(switches)do
  local root=map[sw.id];if root then root.info.local_attachments={}
   for m,localid in pairs(routerMac)do
    local ports=keys(sw.fdb[m]or {})
    if #ports==1 and sw.portids[ports[1]]then
     local vids={};for vid,ps in pairs(sw.fdb_vlans[m]or {})do if ps[ports[1]]then vids[#vids+1]=tonumber(vid)end end;table.sort(vids)
     root.info.local_attachments[#root.info.local_attachments+1]={local_interface=localid,switch_port=sw.portids[ports[1]],vlans=vids,evidence='交换机动态 FDB 学习本机 MAC；表示端口下游，不保证直接接线'}
    end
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
  if unplaced and s.web and s.available then unplaced.info.web_snapshot=true end
  map[s.id].parent=unplaced and unplaced.id or 'router'
 end end
 -- De-duplicate local LLDP placeholders only when their chassis MAC resolves.
 local drop=managementCopies
 for _,n in ipairs(out.nodes)do if n.kind=='network_device'and n.link=='lldp'and ident[mac(n.info.chassis_id)]then drop[n.id]=true end end
 for _,s in ipairs(switches)do
  for i,v in ipairs(s.neighbors)do
   local parent=s.portids[v.port]
   local roles=type(v.forwarding_capabilities)=='table'and v.forwarding_capabilities or {}
   if parent and not (v.mac and (ident[v.mac]or routerMac[v.mac]))then add({id=s.id..':neighbor:'..i,parent=parent,kind=roles.wlan and 'wifi'or 'network_device',label=v.name~=''and v.name or v.mac or 'LLDP 邻居',state='neighbor',link='lldp',evidence='交换机 LLDP 邻居通告；未读取该邻居内部端口',info={mac=v.mac,remote_port=v.remote_port,description=v.description,forwarding_capabilities=roles,device_role=roles.wlan and 'AP'or roles.bridge and '二层转发设备'or nil,role_evidence=(roles.wlan or roles.bridge)and 'LLDP 已启用系统能力；不等同于终端无线关联记录'or nil,sources={'SNMP LLDP-MIB'}}})end
  end
 end
 local function ancestor(a,b)
  local seen={};while b and map[b]and not seen[b]do if a==b then return true end;seen[b]=true;b=map[b].parent end;return false
 end
 local observed,client_count={},out.counts.clients or 0
 for _,n in ipairs(out.nodes)do
  local m=mac(n.info.mac or n.info.chassis_id)
  if m then observed[m]=true end
 end
 for _,s in ipairs(switches)do
  if s.web then
   s.web_uplinks={}
   for m in pairs(s.fdb)do
    if routerMac[m]or duplicated[m]then
     for p in pairs(s.fdb[m])do s.web_uplinks[s.portids[p]or '']=true end
    end
   end
   for _,m in ipairs(keys(s.fdb))do
    local ports=keys(s.fdb[m])
    local p=#ports==1 and s.portids[ports[1]]
    if p and not s.web_uplinks[p] and not observed[m] and client_count<96 then
     add({id='client:'..m,parent='router',kind='client',label=m,state='sampled',link='reachability',
      evidence='Web MAC 表记录；接入方式未知',info={mac=m,addresses={},connection_medium='unresolved',sources={'Web MAC 表快照'},sampled_at=s.sampled_at}})
     observed[m]=true;client_count=client_count+1
    end
   end
  end
 end
 local learnedPorts={}
 for _,n in ipairs(out.nodes)do if n.kind=='client'and n.link~='wireless'then
  local candidates={}
  for _,s in ipairs(switches)do local ps=keys(s.fdb[n.info.mac]or {});if #ps==1 and s.portids[ps[1]]then candidates[#candidates+1]={s=s,p=s.portids[ps[1]]}end end
  local best={}
  for _,c in ipairs(candidates)do
   local valid=c.s.portids[c.s.inferred_uplink or '']~=c.p and not (c.s.web_uplinks and c.s.web_uplinks[c.p]);for _,other in ipairs(candidates)do if other~=c and not ancestor(other.s.id,c.s.id)then valid=false end end
   -- Do not place a client on an uplink or a known inter-switch port.
   for _,s in ipairs(switches)do if map[s.id]and map[s.id].parent==c.p then valid=false end end
   for _,v in ipairs(c.s.neighbors)do if c.s.portids[v.port]==c.p and v.mac and routerMac[v.mac]then valid=false end end
   if valid then best[#best+1]=c end
  end
  if #best==1 then
   local c=best[1]
   n.parent=c.p;n.link='learned';n.evidence='当前动态 FDB 唯一定位到此交换机端口；终端在线状态按本轮可达证据显示'
   n.info.sources=n.info.sources or {};n.info.sources[#n.info.sources+1]=c.s.web and 'Web MAC 表快照'or 'SNMP FDB'
   n.info.switch_vlans=keys(c.s.fdb_vlans[n.info.mac]or {})
   if c.s.web then n.info.connection_medium='unresolved';n.info.web_fdb_at=c.s.sampled_at end
   n.info.switch_id=c.s.id;n.info.switch_port=c.p;n.info.switch_fdb_at=c.s.sampled_at or out.sampled_at
   n.info.switch_ifindex=c.p:match(':port:(%d+)$')
   n.info.switch_port_key=c.p:match(':port:([^:]+)$')
   n.info.switch_bridge_port=c.s.ports[n.info.switch_port_key]and c.s.ports[n.info.switch_port_key].bridge_port
   local switchPortKey=c.p:match(':port:([^:]+)$');local actualPort=c.s.ports[switchPortKey]
   if actualPort and actualPort.confirmed_terminal and not c.s.web then
    n.info.confirmed_terminal_port=true;n.info.confirmed_terminal_port_id=c.p
    n.info.connection_medium='wired';n.info.medium_at=c.s.sampled_at or out.sampled_at
    n.info.medium_sources=n.info.medium_sources or {};n.info.medium_sources[#n.info.medium_sources+1]='动态 FDB 位于人工确认的物理终端接入口'
   end
   learnedPorts[c.p]=learnedPorts[c.p]or {};learnedPorts[c.p][#learnedPorts[c.p]+1]=n
  elseif #candidates>0 then n.info.switch_candidates=#candidates;n.evidence=n.evidence..'；交换机端口关联存在歧义，保留原位置'end
 end end
 -- Create a shared downstream group only from at least two current online
 -- terminal MACs learned on this same managed switch port.
 for p,clients in pairs(learnedPorts)do
  local active={};for _,n in ipairs(clients)do if onlineNow(n)then active[#active+1]=n end end
  local known=false;for _,n in ipairs(out.nodes)do if n.parent==p and(n.kind=='switch'or n.kind=='network_device'or n.kind=='wifi')then known=true end end
  if #active>=2 and not known then
   local g=add({id='group:'..p..':shared-fdb',parent=p,kind='group',label='下游设备 · 类型待识别',state='unknown',link='inference',evidence='本轮动态 FDB 在同一端口学习到 '..#active..' 台当前在线终端；可能连接交换机、AP 或 Mesh，类型尚未确认',info={shared_downstream=true,learned_clients=#active}})
   if g then for _,n in ipairs(active)do n.parent=g.id;n.info.shared_downstream_id=g.id end end
  end
 end
 local kept={};for _,n in ipairs(out.nodes)do if not drop[n.id]then kept[#kept+1]=n end end;out.nodes=kept
 out.counts.clients=0;for _,n in ipairs(kept)do if n.kind=='client'then out.counts.clients=out.counts.clients+1 end end
 out.counts.vlans=vlanCount;out.counts.nodes=#kept;out.counts.switches=#switches;out.counts.switch_ports=totalPorts
 local readable=0;for _,s in ipairs(switches)do if s.available then readable=readable+1 end end
 out.counts.readable_switches=readable;out.capabilities.remote_snmp=false;for _,s in ipairs(switches)do if s.available and not s.web then out.capabilities.remote_snmp=true end end
 out.warnings[2]='默认采集本机信息；配置交换机后增强读取远端接口、LLDP 与 MAC 表，缺失关系仍保留未知。不进行网络扫描或手动层级配置。'
 out.warnings[#out.warnings+1]='上联的 MAC/邻居交叉判断仅为虚线推断；多交换机候选不唯一时不推断层级。交换机使用只读 SNMP 或手动导入的 Web MAC 表快照。LLDP 用于邻居关系，FDB 只表示下游学习；未定位上联的交换机单独分组。'
 return out
end
-- Match AP management/chassis MACs to a single fresh switch FDB port after
-- vendor AP nodes have been normalized. FDB locates a forwarding path, not a
-- guaranteed direct cable; LLDP remains the stronger adjacency evidence.
function M.linkApNodes(out,switches)
 local map,aliases={},{}
 for _,node in ipairs(out.nodes)do
  map[node.id]=node
  if node.kind=='wifi' and type(node.info)=='table' and node.info.ap_source then
   local info=node.info;local seen={}
   local function addAlias(value)
    local m=mac(value)
    if m and not seen[m]then
     seen[m]=true;aliases[m]=aliases[m]or {};aliases[m][#aliases[m]+1]=node
    end
   end
   addAlias(info.ap_management_mac);addAlias(info.chassis_id);addAlias(info.mac)
  end
 end
 if out.partial==true then return out end
 local now=tonumber(out.sampled_at)
 if not now then return out end
 for _,node in ipairs(out.nodes)do
  if node.kind=='wifi' and type(node.info)=='table' and node.info.ap_source then
   local info=node.info;local parent=map[node.parent]
   local meshParent=node.link=='wireless' or parent and parent.kind=='wifi'
   local preserve=meshParent or (info.backhaul or info.backhaul_current) and meshParent
    or node.link=='lldp' or node.link=='learned' or node.link=='local'
    or parent and parent.kind=='switch_port'
   if not preserve then
    local candidates={}
    for m,owners in pairs(aliases)do
     local owns=false;for _,owner in ipairs(owners)do if owner==node then owns=true;break end end
     if owns and #owners==1 then
      for _,sw in ipairs(switches or {})do
       local sampled=tonumber(sw.sampled_at)or now
       local fresh=sampled<=now and now-sampled<=90
       if sw.id and fresh and sw.available then
        local ports=keys(sw.fdb and sw.fdb[m]or {})
        if #ports==1 then
         local idx=ports[1];local portId=sw.portids and sw.portids[idx];local port=portId and map[portId]
         local blocked=not port or port.kind~='switch_port' or port.state=='down'
          or port.info.port_mapping=='bridge_only' or tonumber(port.info.iftype)==161
          or not sw.web and not tonumber(port.info.ifindex)
          or sw.inferred_uplink and tostring(sw.inferred_uplink)==tostring(idx)
          or sw.web_uplinks and sw.web_uplinks[portId]
         if not blocked then
          for _,child in ipairs(out.nodes)do
           if child.parent==portId and (child.kind=='switch'
             or child.kind=='network_device' and child.info.role=='switch')then blocked=true;break end
          end
         end
         if not blocked then
          local vlanIds={}
          for vlan,portsByMac in pairs(sw.fdb_vlans and sw.fdb_vlans[m]or {})do
           if portsByMac[idx]then vlanIds[#vlanIds+1]=tostring(vlan)end
          end
          table.sort(vlanIds)
          local key=portId
          candidates[key]=candidates[key]or {switch=sw,port=port,idx=idx,mac=m,web=sw.web==true,vlans=vlanIds}
         end
        end
       end
      end
     end
    end
    local count,candidate=0,nil
    for _,value in pairs(candidates)do count=count+1;candidate=value end
    if count==1 and candidate then
     node.parent=candidate.port.id
     node.link=candidate.web and 'inference'or 'learned'
     info.ap_uplink_fdb=true;info.ap_uplink_port=candidate.port.id
     info.ap_uplink_switch=candidate.switch.id;info.ap_uplink_mac=candidate.mac;info.ap_uplink_vlans=candidate.vlans
     info.ap_uplink_fdb_at=tonumber(candidate.switch.sampled_at)or now
     info.ap_uplink_evidence_source=candidate.web and 'Web MAC 表快照' or '交换机当前 SNMP 动态 FDB'
     info.attachment_pending=nil;info.ap_uplink_pending=nil
     node.evidence=candidate.web
      and 'AP 管理 MAC 唯一出现在交换机 Web MAC 表端口；这是转发路径线索，端口直连关系仍待核实'
      or 'AP 管理 MAC/LLDP chassis MAC 唯一匹配交换机当前动态 FDB 端口；已定位转发路径，不等同于物理直连证明'
    end
   end
  end
 end
 return out
end
return M
