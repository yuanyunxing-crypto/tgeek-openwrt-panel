-- Only fixed HTTPS read endpoints; curl binds a discovered WAN device/family.
local json=require 'luci.jsonc'
local inventory=dofile('/usr/share/tgeek-panel/topology-internet.lua')
local evidence=dofile('/usr/share/tgeek-panel/topology-evidence.lua')
local dir=arg[1];if type(dir)~='string'or not dir:match('^/var/run/tgeek%-internet/work%.[%w]+$')then os.exit(2)end
local function raw(path,limit)local f=io.open(path,'rb');if not f then return end;local b=f:read(limit+1)or '';f:close();if #b<=limit then return b end end
local function read(path,limit)local b=raw(path,limit);if b then local ok,v=pcall(json.parse,b);if ok and type(v)=='table'then return v end end end
local function write(path,v)local f=io.open(path,'wb');if f then f:write(json.stringify(v));f:close()end end
local function quote(s)return '"'..s:gsub('\\','\\\\'):gsub('"','\\"')..'"'end
local function clean(s)return type(s)=='string'and #s<=128 and not s:find('[%z\1-\31\127]')and s or nil end
local started=os.time();local calls,owners=0,0
local function request(url,wan)
 if os.time()-started>=18 then return nil,nil,'budget'end
 local config,body,meta=dir..'/curl.conf',dir..'/body',dir..'/meta'
 os.remove(body);os.remove(meta)
 local f=io.open(config,'wb');if not f then return nil,nil,'unavailable'end
 f:write('silent\nfail\nconnect-timeout = 1\nmax-time = 2\nmax-filesize = 16384\nproxy = ""\nnoproxy = "*"\nproto = "=https"\nurl = ',quote(url),'\noutput = ',quote(body),'\nwrite-out = "%{local_ip}"\n')
 if wan then f:write('interface = ',quote('if!'..wan.device),'\n',wan.family==4 and 'ipv4\n'or 'ipv6\n')end
 f:close()
 local code=os.execute('timeout 3 curl -q --config '..config..' > '..meta..' 2>/dev/null')
 local data=code==0 and raw(body,16384)or nil;local localIP=raw(meta,128)
 os.remove(config);os.remove(body);os.remove(meta)
 return data,localIP,code
end
local function same(a,b,f)return inventory.ip(a)and inventory.ip(b)and evidence.contains(a..(f==4 and '/32'or '/128'),b)end
local function sourceMatches(r,source)
 for _,address in ipairs(r.source_addresses or {})do if same(address,source,r.family)then return true end end;return false
end
local function owner(address)
 if not evidence.public(address)then return end
 local cache='/var/run/tgeek-internet/owner-'..address:gsub(':','_')..'.json';local old=read(cache,4096);local now=os.time()
 if old and old.address==address and type(old.at)=='number'and now>=old.at and now-old.at<(old.holder and 86400 or 600)then return old end
 if owners>=2 or os.time()-started>=14 then return end;owners=owners+1
 local body=request('https://stat.ripe.net/data/network-info/data.json?resource='..address);local ok,n=pcall(json.parse,body or '')
 local asns=ok and type(n)=='table'and type(n.data)=='table'and n.data.asns;local asn=type(asns)=='table'and #asns==1 and tonumber(asns[1])
 local result={address=address,at=os.time()}
 if asn and asn>0 and asn<=4294967295 and asn%1==0 then
  local detail=request('https://stat.ripe.net/data/as-overview/data.json?resource=AS'..string.format('%.0f',asn));local valid,v=pcall(json.parse,detail or '')
  result.asn=asn;result.holder=valid and type(v)=='table'and type(v.data)=='table'and clean(v.data.holder)or nil
 end
 write(cache,result);return result
end
local network=read(dir..'/network',262144)
if not network then print('{"status":"unavailable","reason":"本机接口资料不可读，未发送互联网请求"}');return end
local records=inventory.inventory(network,read(dir..'/routes4',65536),read(dir..'/routes6',65536),read(dir..'/links',262144))
if #records==0 then print('{"status":"ok","sampled_at":'..os.time()..',"interfaces":[]}');return end
local previous=read('/var/run/tgeek-internet/sample',65536)or {}
local result={status='ok',sampled_at=os.time(),interfaces={},source='指定 WAN 接口的 HTTPS 检测；不代表所有终端连接出口'}
-- Oldest or never-tested paths first, bounded to four interface/family checks.
local ages={};for _,r in ipairs(type(previous.interfaces)=='table'and previous.interfaces or {})do if type(r)=='table'and type(r.signature)=='string'and type(r.checked_at)=='number'and r.status~='pending'then ages[r.signature]=r.checked_at end end
table.sort(records,function(a,b)local aa,bb=ages[a.signature]or 0,ages[b.signature]or 0;if aa~=bb then return aa<bb end;return a.signature<b.signature end)
for _,r in ipairs(records)do
 local now=os.time();local current=inventory.combine(r,previous,now)
 if r.up==false or not r.default_route then current.reason=r.up==false and 'netifd 报告接口未连接'or '当前未发现此地址族的默认路由'
 elseif current.checked_at and now-current.checked_at<60 and current.status~='pending'then
  -- Reusing a check retains its timestamp; an address/route change breaks the signature.
 elseif calls>=4 or now-started>=14 then
  if not current.checked_at then current.status='pending'end
  current.reason='本轮检测数量或时间上限；保留上次检测时间，未检测的路径后续优先处理'
 else
  current.checked_at=now;current.public_ip=nil;current.local_ip=nil;current.owner=nil;current.owner_address=nil;current.asn=nil;current.owner_at=nil;current.owner_source=nil;current.owner_basis=nil
  local usable=false;for _,a in ipairs(r.source_addresses or {})do if r.family==4 and inventory.ip(a)and not evidence.contains('127.0.0.0/8',a)and not evidence.contains('169.254.0.0/16',a)and not evidence.contains('0.0.0.0/8',a)or r.family==6 and(evidence.public(a)or evidence.contains('fc00::/7',a))then usable=true end end
  if not usable then current.status='no_address';current.reason='此接口没有可用的本地址族源地址，未发送检测'
  elseif r.up~=true then current.status='unavailable';current.reason='接口连接状态不可读，未把当前路由当作联网证明'
  else
   calls=calls+1;current.status='failed';current.reason='HTTPS 检测未成功；可能是目标、DNS、TLS 或线路问题，不等于整条线路断网'
   for _,endpoint in ipairs({'https://one.one.one.one/cdn-cgi/trace',r.family==4 and 'https://api.ipify.org?format=json'or 'https://api6.ipify.org?format=json'})do
    local body,source,code=request(endpoint,r)
    if body then
     local address=body:match('[\r\n]ip=([^\r\n]+)')or body:match('^ip=([^\r\n]+)');if not address then local ok,v=pcall(json.parse,body);address=ok and type(v)=='table'and v.ip or nil end
     if inventory.ip(address)and evidence.public(address)and(address:find(':',1,true)~=nil)==(r.family==6)and sourceMatches(r,source)then
      current.status='online';current.reason='指定接口完成已校验证书的 HTTPS 请求，源地址与当前接口相符';current.public_ip=address;current.local_ip=source;current.source=endpoint:find('ipify',1,true)and 'ipify / HTTPS'or 'Cloudflare trace / HTTPS';break
     else current.reason='检测响应或本机源地址无法与此 WAN 唯一对应，未使用返回的公网地址'end
    elseif code==256 or code==512 or code==11520 or code==15360 or code==19712 or code==32512 then current.status='unavailable';current.reason='curl、HTTPS、证书或接口绑定能力不可用；不回退到其他 WAN'end
   end
  end
 end
 local address=current.public_ip;local basis='公网检测地址归属'
 if not address then for _,prefix in ipairs(r.addresses)do local a=prefix:match('^([^/]+)');if evidence.public(a)then address=a;basis='接口地址归属（未检测公网出口）';break end end end
 if address and r.up==true and current.status~='pending'and(current.owner_address~=address or not current.owner_at or os.time()-current.owner_at>=86400)then
  local o=owner(address);if o and o.holder then current.owner=o.holder;current.owner_address=address;current.asn=o.asn;current.owner_at=o.at;current.owner_source='RIPEstat / RIS';current.owner_basis=basis end
 end
 result.interfaces[#result.interfaces+1]=current
end
result.sampled_at=os.time();print(json.stringify(result))
