local json=require 'luci.jsonc'
local model=dofile('/usr/share/tgeek-panel/topology-model.lua')
local dir,mode=arg[1],arg[2];if type(dir)~='string'then os.exit(2)end
local partial=false
local function read(name,limit,keepPartial)
 local f=io.open(dir..'/'..name..'.status','rb');if f then local code=tonumber(f:read(16));f:close();if code~=0 then if keepPartial then partial=true else return nil end end end
 f=io.open(dir..'/'..name,'rb');if not f then return nil end
 local b=f:read((limit or 65536)+1)or '';f:close();if #b>(limit or 65536)then partial=true;return nil end;return b
end
local function parse(name,limit)local b=read(name,limit);if not b then return nil end;local ok,data=pcall(json.parse,b);return ok and type(data)=='table'and data or nil end
local s={at=os.time(),network=parse('network',262144),board=parse('board',65536),links=parse('links',262144),neighbors=parse('neighbors',524288),fdb=parse('fdb',524288),lldp=parse('lldp',262144),leases=read('leases',131072),physical=read('physical',16384),wifi={}}
local hosts=parse('static-hosts',131072)
s.static_hosts=hosts and hosts.values
for i=0,3 do local device=read('wifi-'..i..'.device',128);local data=parse('wifi-'..i,262144);if device and data then s.wifi[#s.wifi+1]={device=device:match('^%s*(.-)%s*$'),data=data}end end
s.partial=partial or read('partial')~=nil
s.capabilities={network=s.network~=nil,links=s.links~=nil,neighbors=s.neighbors~=nil,fdb=s.fdb~=nil,lldp=s.lldp~=nil,dhcp=s.leases~=nil,local_wifi=#s.wifi>0}
local result=model.build(s)
if not s.network and not s.links then
 print('{"status":"unavailable","reason":"本机网络接口资料不可读，不能生成拓扑"}')
 os.exit(1)
end
if mode=='preview'then
 local access=dofile('/usr/share/tgeek-panel/topology-access.lua')
 local evidence=dofile('/usr/share/tgeek-panel/topology-evidence.lua')
 result=access.finalizeClients(result,evidence.contains)
 result.collecting=true
 print(json.stringify(result))
 return
end
local snmp=dofile('/usr/share/tgeek-panel/topology-snmp.lua')
local switches={}
for i=0,3 do
 local prefix='switch-'..i..'/'
 local meta=parse(prefix..'meta',4096)
 if meta then
  local t={}
  for _,name in ipairs({'system','interfaces','ifx','bridge','bridge-map','fdb','qfdb','lldp','vlans','management'})do
   -- A bounded walk may time out after returning valid rows. Preserve these
   -- explicit values without treating omitted rows as proof of absence.
   local b=read(prefix..name,131072,true)
   if b then for oid,v in pairs(snmp.parse(b))do t[oid]=v end elseif name~='bridge-map'then result.partial=true end
  end
  local sw=snmp.decode(meta,t);switches[#switches+1]=sw
  if not sw.available then result.warnings[#result.warnings+1]='交换机 '..meta.address..' 未取得有效 SNMP 数据；请检查工具、只读权限、管理可达性和交换机功能开关。'end
 end
end
local config=dofile('/usr/share/tgeek-panel/switch-config.lua')
local webIndex=0
for _,entry in ipairs(config.read() or {})do
 local target=config.normalize(entry)
 if target and target.enabled and target.version=='web' and #switches<4 then
  local probe=parse('web-switch-'..webIndex..'/probe',1024)
  local sw=snmp.decode_web(target,s.at,probe)
  switches[#switches+1]=sw
  if sw.web_reachable==true and not sw.available then
   result.warnings[#result.warnings+1]='交换机 '..target.address..' 的 Web 管理页有响应，但没有可用的端口/MAC 表资料；在线状态与端口读取能力分开判断。'
  elseif sw.web_reachable==false then
   result.warnings[#result.warnings+1]='交换机 '..target.address..' 的 Web 管理页本轮未响应；这只表示当前 Web 探测失败，不足以证明设备掉电。'
  elseif not sw.available then
   result.warnings[#result.warnings+1]='交换机 '..target.address..' 的 Web MAC 表快照为空或超过 24 小时；当前在线状态未确认。'
  end
  webIndex=webIndex+1
 end
end
if #switches>0 then result=snmp.merge(result,switches)end
local configError=read('switch-error',1024);if configError then result.warnings[#result.warnings+1]=configError end
local networkModel=dofile('/usr/share/tgeek-panel/topology-networks.lua')
local docker={}
for i=0,3 do local d=parse('docker-'..i,131072);if d then for _,n in ipairs(d)do docker[#docker+1]=n end end end
result=networkModel.merge(result,{routes4=parse('routes4',65536),routes6=parse('routes6',65536),docker=docker})
local evidence=dofile('/usr/share/tgeek-panel/topology-evidence.lua')
result=evidence.enrich(result,s,switches)
local downstream=dofile('/usr/share/tgeek-panel/topology-downstream.lua')
result=downstream.merge(result)
local ap=dofile('/usr/share/tgeek-panel/topology-ap.lua')
local aps=parse('aps',131072)or {}
local apSnapshots={};for _,v in ipairs(type(aps.snapshots)=='table'and aps.snapshots or {})do apSnapshots[#apSnapshots+1]=v end
result.ap_sources=type(aps.diagnostics)=='table'and aps.diagnostics or {}
for _,d in ipairs(result.ap_sources)do if d.state=='unavailable' then result.warnings[#result.warnings+1]='AP/AC '..tostring(d.address or '')..' 本轮无线客户端表不可用；保留历史无线链路，不以 FDB 推断接入方式。'end end
local wirelessDiagnostics={}
local wirelessStatus=parse('wireless-status',4096)or {}
for i=0,3 do
 local v=parse('wireless-'..i..'/sample',131072)
 if v then apSnapshots[#apSnapshots+1]=v;if type(v.target)=='table'then wirelessDiagnostics[#wirelessDiagnostics+1]=v.target end
 else local c=parse('wireless-'..i..'/config',4096);if c then wirelessDiagnostics[#wirelessDiagnostics+1]={address=c.address,kind=c.kind,state='unavailable',reason='本轮采集超时或工具不可用，未返回有效客户端表'}end end
end
result=ap.merge(result,apSnapshots,evidence.contains)
result=snmp.linkApNodes(result,switches)
local pve=dofile('/usr/share/tgeek-panel/topology-pve.lua')
local pveData=parse('pve',262144)
local pveBase=pveData and pveData.available==true and json.stringify(result)or nil
local pveOK,merged=pcall(pve.merge,result,pveData,read('guest-id',128),evidence.contains)
if pveOK then result=merged else
 if pveBase then result=json.parse(pveBase)end
 result.capabilities.pve_topology=false;result.partial=true;result.warnings[#result.warnings+1]='PVE 可选网络资料不可解析，已保留基础拓扑'
end
result=downstream.merge(result)
local access=dofile('/usr/share/tgeek-panel/topology-access.lua')
result=access.merge(result,evidence.contains)
local wireless=dofile('/usr/share/tgeek-panel/topology-wireless.lua')
result=wireless.merge(result,apSnapshots,wirelessDiagnostics,evidence.contains)
if wirelessStatus.error then result.warnings[#result.warnings+1]='无线接入配置无法读取，请在无线识别入口检查'end
local apUnavailable=false;for _,d in ipairs(result.ap_sources or {})do if d.state=='unavailable'then apUnavailable=true end end
if tonumber(aps.attempted)and aps.attempted>0 and not result.capabilities.remote_ap and not apUnavailable then result.warnings[#result.warnings+1]='已配置 AP 未取得可关联的当前节点/终端资料；保留 LAN 接入，未虚构 Wi-Fi 或 Mesh 层级。ASUS/Linksys 适配为实验性，具体固件需实机验证。'end
local operators=parse('operators',16384)or {};result.capabilities.operator_lookup=operators.enabled==true
for _,n in ipairs(result.nodes)do if n.info.role=='uplink'then
 n.info.public_addresses={};n.info.operators={}
 for _,prefix in ipairs(type(n.info.addresses)=='table'and n.info.addresses or {})do local address=prefix:match('^([^/]+)');if evidence.public(address)then n.info.public_addresses[#n.info.public_addresses+1]=address end
  if operators.enabled then for _,o in ipairs(type(operators.addresses)=='table'and operators.addresses or {})do
   if o.address==address and type(o.holder)=='string'and type(o.at)=='number'and result.sampled_at>=o.at and result.sampled_at-o.at<86400 then
    n.info.operators[#n.info.operators+1]={address=address,holder=o.holder:sub(1,128),asn=tonumber(o.asn),at=o.at};n.info.operator=n.info.operator and n.info.operator..' / '..o.holder:sub(1,128)or o.holder:sub(1,128);n.info.operator_source='RIPEstat / RIS · 公网地址归属参考';n.info.operator_at=o.at
   end
  end end
 end
end end
local internet=dofile('/usr/share/tgeek-panel/topology-internet.lua')
local checkFile=io.open('/var/run/tgeek-internet/sample','rb');local checks
if checkFile then local body=checkFile:read(65537)or '';checkFile:close();if #body<=65536 then local ok,v=pcall(json.parse,body);if ok and type(v)=='table'then checks=v end end end
result=internet.enrich(result,s.network,parse('routes4',65536),parse('routes6',65536),s.links,checks)
local previous=parse('previous',196608);local interval=previous and type(previous.sampled_at)=='number'and result.sampled_at-previous.sampled_at
if interval and interval>=15 and interval<=300 then
 local old={};for _,n in ipairs(type(previous.nodes)=='table'and previous.nodes or {})do if type(n)=='table'then old[n.id]=n end end
 for _,n in ipairs(result.nodes)do local p=old[n.id];if p and type(p.info)=='table'then for _,direction in ipairs({'rx','tx'})do
  local value,prev=n.info[direction..'_bytes'],p.info[direction..'_bytes'];if type(value)=='number'and type(prev)=='number'and value<=9007199254740991 and prev<=9007199254740991 and value>=prev then n.info[direction..'_rate']=(value-prev)/interval;n.info.rate_interval=interval;n.info.activity_scope='此接口累计计数差值，不表示单台终端或单条连接出口'end
 end end end
end
result.partial=result.partial or partial
result=access.remember(result,previous);result=access.inferApUplinks(result,previous);result=access.finalizeClients(result,evidence.contains)
result=evidence.classify_shared(result)
local body=json.stringify(result)
if #body>196608 and pveBase and result.capabilities.pve_topology then
 result=json.parse(pveBase);result.partial=true;result.capabilities.pve_topology=false
 result.warnings[#result.warnings+1]='PVE 展开超过结果预算，已保留基础拓扑'
 result=access.merge(result,evidence.contains)
 result=wireless.merge(result,apSnapshots,wirelessDiagnostics,evidence.contains)
 result=internet.enrich(result,s.network,parse('routes4',65536),parse('routes6',65536),s.links,checks)
 result=access.remember(result,previous);result=access.inferApUplinks(result,previous);result=access.finalizeClients(result,evidence.contains);result=evidence.classify_shared(result);body=json.stringify(result)
end
if #body>196608 then print('{"status":"unavailable","reason":"拓扑结果超出安全上限"}');os.exit(1)else print(body)end
