local json=require 'luci.jsonc'
local model=dofile('/usr/share/tgeek-panel/topology-model.lua')
local dir=arg[1];if type(dir)~='string'then os.exit(2)end
local partial=false
local function read(name,limit)
 local f=io.open(dir..'/'..name..'.status','rb');if f then local code=tonumber(f:read(16));f:close();if code~=0 then return nil end end
 f=io.open(dir..'/'..name,'rb');if not f then return nil end
 local b=f:read((limit or 65536)+1)or '';f:close();if #b>(limit or 65536)then partial=true;return nil end;return b
end
local function parse(name,limit)local b=read(name,limit);if not b then return nil end;local ok,data=pcall(json.parse,b);return ok and type(data)=='table'and data or nil end
local s={at=os.time(),network=parse('network',262144),board=parse('board',65536),links=parse('links',262144),neighbors=parse('neighbors',524288),fdb=parse('fdb',524288),lldp=parse('lldp',262144),leases=read('leases',131072),wifi={}}
for i=0,3 do local device=read('wifi-'..i..'.device',128);local data=parse('wifi-'..i,262144);if device and data then s.wifi[#s.wifi+1]={device=device:match('^%s*(.-)%s*$'),data=data}end end
s.partial=partial or read('partial')~=nil
s.capabilities={network=s.network~=nil,links=s.links~=nil,neighbors=s.neighbors~=nil,fdb=s.fdb~=nil,lldp=s.lldp~=nil,dhcp=s.leases~=nil,local_wifi=#s.wifi>0}
local result=model.build(s)
if not s.network and not s.links then result.status='unavailable';result.reason='本机网络接口资料不可读，不能生成拓扑'end
local snmp=dofile('/usr/share/tgeek-panel/topology-snmp.lua')
local switches={}
for i=0,3 do
 local prefix='switch-'..i..'/'
 local meta=parse(prefix..'meta',1024)
 if meta then
  local t={}
  for _,name in ipairs({'system','interfaces','ifx','bridge','fdb','qfdb','lldp','vlans','management'})do
   local b=read(prefix..name,131072)
   if b then for oid,v in pairs(snmp.parse(b))do t[oid]=v end else result.partial=true end
  end
  local sw=snmp.decode(meta,t);switches[#switches+1]=sw
  if not sw.available then result.warnings[#result.warnings+1]='交换机 '..meta.address..' 未取得有效 SNMP 数据；请检查工具、只读权限、管理可达性和交换机功能开关。'end
 end
end
if #switches>0 then result=snmp.merge(result,switches)end
local configError=read('switch-error',1024);if configError then result.warnings[#result.warnings+1]=configError end
local networkModel=dofile('/usr/share/tgeek-panel/topology-networks.lua')
local docker={}
for i=0,3 do local d=parse('docker-'..i,131072);if d then for _,n in ipairs(d)do docker[#docker+1]=n end end end
result=networkModel.merge(result,{routes4=parse('routes4',65536),routes6=parse('routes6',65536),docker=docker})
local body=json.stringify(result)
if #body>196608 then print('{"status":"unavailable","reason":"拓扑结果超出安全上限"}')else print(body)end
