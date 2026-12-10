-- Private optional collectors. Fixed read-only vendor actions and RIPEstat URLs.
-- Never forward credentials, raw responses, cookies, subscription or PPP secrets.
local json=require 'luci.jsonc'
local evidence=dofile('/usr/share/tgeek-panel/topology-evidence.lua')
local ap=dofile('/usr/share/tgeek-panel/topology-ap.lua')
local dir=arg[1];if type(dir)~='string'or not dir:match('^/var/run/tgeek%-topology/work%.[%w]+$')then os.exit(2)end
local function read(path,limit)local f=io.open(path,'rb');if not f then return end;local s=f:read((limit or 65536)+1)or '';f:close();if #s>(limit or 65536)then return end;local ok,v=pcall(json.parse,s);return ok and type(v)=='table'and v or nil end
local function write(path,v)local f=io.open(path,'wb');if not f then return end;f:write(json.stringify(v));f:close()end
local function clean(v)return type(v)=='string'and #v<=128 and not v:find('[%z\1-\31\127]')and v or nil end
local function quote(v)return '"'..v:gsub('\\','\\\\'):gsub('"','\\"')..'"'end
local alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
local function base64(s)local out={};for i=1,#s,3 do local a,b,c=s:byte(i,i+2);local n=a*65536+(b or 0)*256+(c or 0);out[#out+1]=alphabet:sub(math.floor(n/262144)%64+1,math.floor(n/262144)%64+1)..alphabet:sub(math.floor(n/4096)%64+1,math.floor(n/4096)%64+1)..(b and alphabet:sub(math.floor(n/64)%64+1,math.floor(n/64)%64+1)or '=')..(c and alphabet:sub(n%64+1,n%64+1)or '=')end;return table.concat(out)end
local function request(url,headers,data)
 local config=dir..'/optional-curl.conf';local body=dir..'/optional-body'
 local f=io.open(config,'wb');if not f then return {}end
 f:write('silent\nfail\nconnect-timeout = 1\nmax-time = 2\nmax-filesize = 262144\nproxy = ""\nnoproxy = "*"\nurl = ',quote(url),'\noutput = ',quote(body),'\n')
 for _,h in ipairs(headers or {})do f:write('header = ',quote(h),'\n')end
 if data then f:write('request = "POST"\ndata = ',quote(data),'\n')end;f:close()
 local code=os.execute('timeout 3 curl -q --config '..config..' 2>/dev/null')
 local result=code==0 and read(body,262144)or nil;os.remove(config);os.remove(body);return result or {}
end
local at=os.time();local mode=arg[2]
if mode=='ap'then
 local config=read('/etc/tgeek-panel/access-points.json',8192)or {};local snapshots,diagnostics={},{};local attempted=0
 for _,c in ipairs(config)do
  local address=type(c)=='table'and clean(c.address);local user=type(c)=='table'and clean(c.username or 'admin');local password=type(c)=='table'and clean(c.password)
  local localIP=address and address:match('^%d+%.%d+%.%d+%.%d+$')and(evidence.contains('10.0.0.0/8',address)or evidence.contains('172.16.0.0/12',address)or evidence.contains('192.168.0.0/16',address))
  local vendor=type(c)=='table'and c.vendor
  if attempted<2 and localIP and user and password and (vendor=='linksys'or vendor=='asus')then
   attempted=attempted+1;local cache='/var/run/tgeek-topology/ap-'..address..'-'..vendor..'.json';local old=read(cache,131072)
   local sample
   if old and old.valid==true and type(old.at)=='number'and at>=old.at and at-old.at<60 and (vendor~='linksys'or old.controller_probe==true and old.address==address) then sample=old
   else
    local port=tonumber(c.port)or(c.https==true and 443 or 80)
    if port>=1 and port<=65535 and port%1==0 then
     local base=(c.https==true and 'https://'or 'http://')..address..':'..port
     if vendor=='linksys'then
      local auth='X-JNAP-Authorization: Basic '..base64(user..':'..password)
      local devices=request(base..'/JNAP/',{auth,'X-JNAP-Action: http://linksys.com/jnap/devicelist/GetDevices3','Content-Type: application/json'},'{}')
      local backhaul={};if devices.result=='OK'then backhaul=request(base..'/JNAP/',{auth,'X-JNAP-Action: http://linksys.com/jnap/nodes/diagnostics/GetBackhaulInfo','Content-Type: application/json'},'{}')end
      sample=ap.linksys(devices,backhaul,at,address);if sample then sample.controller_probe=devices.result=='OK'end
     else
      local ua='User-Agent: asusrouter-Android-DUTUtil-1.0.0.201'
      local encoded=base64(user..':'..password):gsub('+','%%2B'):gsub('/','%%2F'):gsub('=','%%3D')
      local login=request(base..'/login.cgi',{ua,'Content-Type: application/x-www-form-urlencoded'},'login_authorization='..encoded)
      local token=type(login.asus_token)=='string'and login.asus_token:match('^[%w_%-]+$')and #login.asus_token<=128 and login.asus_token
      if token then
       local headers={ua,'Cookie: asus_token='..token,'Content-Type: application/x-www-form-urlencoded'}
       local nodes=request(base..'/appGet.cgi',headers,'hook=get_cfg_clientlist()')
       local clients=request(base..'/appGet.cgi',headers,'hook=get_allclientlist()');sample=ap.asus(nodes,clients,at)
      end
     end
    end
    if sample and sample.valid==true then write(cache,sample)end
   end
   -- A failed poll is not an empty successful station table. Keep the last
   -- good cache on disk, but never feed it as current association evidence.
   if sample and sample.valid==true then
    snapshots[#snapshots+1]=sample
    diagnostics[#diagnostics+1]={address=address,vendor=vendor,state=sample==old and 'cached' or (#(sample.clients or {})>0 and 'ok' or 'ok_empty'),sampled_at=sample.at}
   else
    diagnostics[#diagnostics+1]={address=address,vendor=vendor,state='unavailable',reason='本轮 AP/AC 查询失败；最近成功样本未用于当前在线关联',last_good_at=old and old.at or nil}
   end
  end
 end
 write(dir..'/aps',{snapshots=snapshots,diagnostics=diagnostics,attempted=attempted,at=at})
elseif mode=='operator'then
 local config=read('/etc/tgeek-panel/topology.json',4096)or {};local result={enabled=config.operator_lookup==true,at=at,addresses={}}
 if result.enabled then
  local n=read(dir..'/network',262144)or {};local found={};local queries=0
  for _,iface in ipairs(type(n.interface)=='table'and n.interface or {})do if type(iface)=='table'then
   local default=false;for _,r in ipairs(type(iface.route)=='table'and iface.route or {})do if type(r)=='table'and tonumber(r.mask)==0 and(r.target=='0.0.0.0'or r.target=='::')then default=true end end
   if default and iface.up==true and iface.proto~='wireguard'and iface.proto~='openvpn'then
    for _,family in ipairs({'ipv4-address','ipv6-address'})do for _,a in ipairs(type(iface[family])=='table'and iface[family]or {})do
     local address=type(a)=='table'and a.address
     if evidence.public(address)and not found[address]and queries<2 then
      found[address]=true;queries=queries+1
      local cache='/var/run/tgeek-topology/owner-'..address:gsub(':','_')..'.json';local owner=read(cache,4096)
      if not(owner and type(owner.at)=='number'and at>=owner.at and at-owner.at<(owner.unavailable and 600 or 86400))then
       local ni=request('https://stat.ripe.net/data/network-info/data.json?resource='..address)
       local asns=type(ni.data)=='table'and ni.data.asns;local asn=type(asns)=='table'and #asns==1 and tonumber(asns[1])
       if asn and asn>0 and asn%1==0 then
        local detail=request('https://stat.ripe.net/data/as-overview/data.json?resource=AS'..string.format('%.0f',asn));local holder=type(detail.data)=='table'and clean(detail.data.holder)
        owner={address=address,at=at,asn=asn,holder=holder or 'AS'..string.format('%.0f',asn),source='RIPEstat / RIS · 地址归属参考'};write(cache,owner)
       end
      end
      if not owner then owner={address=address,at=at,unavailable=true};write(cache,owner)end
      if owner and owner.holder and owner.address==address then result.addresses[#result.addresses+1]=owner end
     end
    end end
   end
  end end
 end
 write(dir..'/operators',result)
end
