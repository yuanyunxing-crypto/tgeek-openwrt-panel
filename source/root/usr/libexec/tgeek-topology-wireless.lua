-- Explicit local targets only. Fixed read-only HTTP/SNMP/SSH operations.
local json=require 'luci.jsonc'
local settings=dofile('/usr/share/tgeek-panel/wireless-config.lua')
local ap=dofile('/usr/share/tgeek-panel/topology-ap.lua')
local wireless=dofile('/usr/share/tgeek-panel/topology-wireless.lua')
local dir,mode=arg[1],arg[2]
if type(dir)~='string'then os.exit(2)end
local function read(path,limit,raw)
 local f=io.open(path,'rb');if not f then return end;local b=f:read((limit or 131072)+1)or '';f:close();if #b>(limit or 131072)then return end
 if raw then return b end;local ok,v=pcall(json.parse,b);return ok and type(v)=='table'and v or nil
end
local function write(path,v)local f=io.open(path,'wb');if f then f:write(json.stringify(v));f:close()end end
if mode=='prepare'then
 if not dir:match('^/var/run/tgeek%-topology/work%.[%w]+$')then os.exit(2)end
 local rows,err=settings.read();if not rows then write(dir..'/wireless-status',{error=err});return end
 local count=0
 for _,c in ipairs(rows)do local n=settings.normalize(c);if n and n.enabled and count<4 then
  local job=dir..'/wireless-'..count
  if os.execute("mkdir -m 700 '"..job.."'")==0 then write(job..'/config',n);count=count+1 end
 end end
 write(dir..'/wireless-status',{configured=count});return
end
if mode~='collect'or not dir:match('^/var/run/tgeek%-topology/work%.[%w]+/wireless%-%d$')then os.exit(2)end
local c=settings.normalize(read(dir..'/config',4096));if not c then return end
local now=os.time();local cache='/var/run/tgeek-topology/wireless-'..c.id..'-'..c.revision..'.json'
local previous=read(cache,131072)
if previous and type(previous.at)=='number'and previous.at<=now and now-previous.at<60 then write(dir..'/sample',previous);os.remove(dir..'/config');return end
local function quote(v)return '"'..v:gsub('\','\\\'):gsub('"','\\"')..'"'end
local function shell(v)return "'"..v:gsub("'","'\''").."'"end
local function private4(v)
 if type(v)~='string'then return false end
 local a,b,d,e=v:match('^(%d+)%.(%d+)%.(%d+)%.(%d+)$')
 a,b,d,e=tonumber(a),tonumber(b),tonumber(d),tonumber(e)
 if not a or a>255 or b>255 or d>255 or e>255 then return false end
 return a==10 or(a==172 and b>=16 and b<=31)or(a==192 and b==168)
end
local function management_probe(address)
 if not private4(address)then return false end
 local scheme=c.https and 'https://'or 'http://'
 local target=scheme..address..':'..c.port..'/'
 local p=io.popen('timeout 2 curl -q --silent --connect-timeout 1 --max-time 1 --output /dev/null --write-out \'%{http_code}\' --noproxy \'*\' '..shell(target)..' 2>/dev/null')
 local code=p and tonumber(p:read(16)or '')or nil;if p then p:close()end
 return code and code>=100 and code<600 and true or false
end
local function http(path,headers,data,raw)
 local f=io.open(dir..'/curl.conf','wb');if not f then return {}end
 local base=(c.https and 'https://'or 'http://')..c.address..':'..c.port
 f:write('silent\nfail\nconnect-timeout = 1\nmax-time = 2\nmax-filesize = 262144\nproxy = ""\nnoproxy = "*"\nurl = ',quote(base..path),'\noutput = ',quote(dir..'/body'),'\n')
 for _,h in ipairs(headers or {})do f:write('header = ',quote(h),'\n')end
 if data then f:write('request = "POST"\ndata = ',quote(data),'\n')end;f:close()
 local code=os.execute('timeout 3 curl -q --config '..shell(dir..'/curl.conf')..' 2>/dev/null')
 local v=code==0 and read(dir..'/body',262144,raw)or nil;os.remove(dir..'/curl.conf');os.remove(dir..'/body');return v or(raw and ''or {})
end
local alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
local function base64(s)local o={};for i=1,#s,3 do local a,b,d=s:byte(i,i+2);local n=a*65536+(b or 0)*256+(d or 0);o[#o+1]=alphabet:sub(math.floor(n/262144)%64+1,math.floor(n/262144)%64+1)..alphabet:sub(math.floor(n/4096)%64+1,math.floor(n/4096)%64+1)..(b and alphabet:sub(math.floor(n/64)%64+1,math.floor(n/64)%64+1)or '=')..(d and alphabet:sub(n%64+1,n%64+1)or '=')end;return table.concat(o)end
local sample={at=now,nodes={},clients={},valid=false};local reason='本轮未取得当前客户端表'
if c.kind=='http'then
 local vendor=c.vendor
 if vendor=='auto'then
  local page=http('/Main_Login.asp',{},nil,true):lower()
  if page:find('asus',1,true)and(page:find('login_authorization',1,true)or page:find('asusrouter',1,true))then vendor='asus'
  else local info=http('/JNAP/',{'X-JNAP-Action: http://linksys.com/jnap/core/GetDeviceInfo','Content-Type: application/json'},'{}');if info.result=='OK'and type(info.output)=='table'then vendor='linksys'end end
 end
 if vendor=='linksys'then
  local auth='X-JNAP-Authorization: Basic '..base64(c.username..':'..c.password)
  local devices=http('/JNAP/',{auth,'X-JNAP-Action: http://linksys.com/jnap/devicelist/GetDevices3','Content-Type: application/json'},'{}')
  local backhaul={};if devices.result=='OK'then backhaul=http('/JNAP/',{auth,'X-JNAP-Action: http://linksys.com/jnap/nodes/diagnostics/GetBackhaulInfo','Content-Type: application/json'},'{}')end
  sample=ap.linksys(devices,backhaul,now);reason='领势本机 API 未返回有效当前设备表；核对认证与固件接口'
 elseif vendor=='xiaomi'then
  local init=http('/cgi-bin/luci/api/xqsystem/init_info')
  local page=http('/cgi-bin/luci/web',{},nil,true)
  local key=type(page)=='string'and (page:match("key%s*:%s*'([^']+)'")or page:match('key%s*:%s*"([^"]+)"'))
  local deviceId=type(page)=='string'and (page:match("deviceId%s*=%s*'([^']+)'")or page:match('deviceId%s*=%s*"([^"]+)"'))
  local loginOk=false
  if init.code==0 and type(key)=='string'and key:match('^[%w_%-]+$')and #key<=256 and type(deviceId)=='string'and deviceId:match('^[%w_%-]+$')and #deviceId<=64 then
   local hashCommand=(init.newEncryptMode==1 or init.newEncryptMode=='1')and 'sha256sum'or 'sha1sum'
   if os.execute('command -v '..hashCommand..' >/dev/null 2>&1')==0 then
    local nonce='0_'..deviceId..'_'..tostring(now)..'_'..tostring(now%9973)
    local function digest(value)
     local f=io.open(dir..'/hashin','wb');if not f then return end;f:write(value);f:close()
     local p=io.popen(hashCommand..' '..shell(dir..'/hashin')..' 2>/dev/null')
     local line=p and p:read('*l')or '';if p then p:close()end
     return line:match('^(%x+)')
    end
    local inner=digest(c.password..key);local proof=inner and digest(nonce..inner)
    if proof then
     local login=http('/cgi-bin/luci/api/xqsystem/login',{'Content-Type: application/x-www-form-urlencoded'},
      'username=admin&password='..proof..'&logtype=2&nonce='..nonce)
     local token=type(login.token)=='string'and #login.token<=128 and login.token:match('^[%x]+$')and login.token
     if token then
      local prefix='/cgi-bin/luci/;stok='..token..'/api/misystem/'
      local devices=http(prefix..'devicelist?mlo=1')
      local status=http(prefix..'status')
      sample=ap.xiaomi(devices,init,now,c.address,status);loginOk=sample.valid==true
     end
    end
   end
  end
  reason=loginOk and '小米 MiWiFi 当前设备表' or '小米 MiWiFi API 未返回有效设备表；核对管理地址、密码及固件接口'
 elseif vendor=='asus'then
  local ua='User-Agent: asusrouter-Android-DUTUtil-1.0.0.201';local encoded=base64(c.username..':'..c.password):gsub('+','%%2B'):gsub('/','%%2F'):gsub('=','%%3D')
  local login=http('/login.cgi',{ua,'Content-Type: application/x-www-form-urlencoded'},'login_authorization='..encoded)
  local token=type(login.asus_token)=='string'and #login.asus_token<=128 and login.asus_token:match('^[%w_%-]+$')and login.asus_token
  if token then local headers={ua,'Cookie: asus_token='..token,'Content-Type: application/x-www-form-urlencoded'}
   local nodes=http('/appGet.cgi',headers,'hook=get_cfg_clientlist()');local clients=http('/appGet.cgi',headers,'hook=get_allclientlist()');local current=http('/appGet.cgi',headers,'hook=get_clientlist()')
   sample=ap.asus(nodes,clients,now,current)
  end
  reason='华硕本机 API 未返回有效当前客户端表；核对认证与固件接口'
 else reason='未识别本机 API；可在无线识别入口指定华硕或领势，型号无需填写'end
elseif c.kind=='omada'then
 local login=http('/openapi/authorize/token?grant_type=client_credentials',{'Content-Type: application/json'},
  json.stringify({omadacId=c.controller_id,client_id=c.username,client_secret=c.password}))
 local token=login.errorCode==0 and type(login.result)=='table'and login.result.accessToken
 reason='Omada 认证失败；检查管理端口、HTTPS 证书和 Client 凭据'
 if type(token)=='string'and #token<=2048 and token:match('^[%w._~+/%-=]+$')then
  local headers={'Authorization: AccessToken='..token}
  local path='/openapi/v1/'..c.controller_id..'/sites/'..c.site_id..'/clients?pageSize=50&page='
  local first=http(path..'1',headers)
  local current=wireless.omada(first,now)
  reason='Omada 未返回当前客户端表；检查 Site ID 和站点客户端查看权限'
  if current then
   sample=current
   local total=tonumber(first.result.totalRows)
   if (total and total>#first.result.data)or(not total and #first.result.data==50)then
    local second=http(path..'2',headers)
    local updated=wireless.omada(second,now,sample)
    if not updated or(total and total>#first.result.data+#second.result.data)then sample.truncated=true end
   end
  end
 end
elseif c.kind=='snmp'then
 local f=io.open(dir..'/snmp.conf','wb');if f then f:write('defVersion 2c\ndefCommunity '..c.community..'\n');f:close()end
 local cli
 if os.execute('command -v snmpbulkwalk >/dev/null 2>&1')==0 then cli='snmpbulkwalk -Cr12'elseif os.execute('command -v snmpwalk >/dev/null 2>&1')==0 then cli='snmpwalk'end
 if cli then
  local command='SNMPCONFPATH='..shell(dir)..' SNMP_PERSISTENT_DIR='..shell(dir)..' MIBS= timeout 3 '..cli..' -v 2c -t .6 -r 0 -On -Ox -m '..shell('')..' '..shell('udp:'..c.address..':'..c.port)..' .1.3.6.1.4.1.25506.2.75.3.1.1.1.5 2>/dev/null | head -c 131073 > '..shell(dir..'/table')
  os.execute(command);sample=wireless.h3c(read(dir..'/table',131072,true),now)
  reason='未读到 H3C 当前无线关联 MAC；可能为空、未支持该表或只读权限不足'
 else reason='缺少 snmpwalk / snmpbulkwalk，无法读取 AC 无线关联表'end
 os.remove(dir..'/snmp.conf');os.remove(dir..'/table')
else
 local key='/etc/tgeek-panel/keys/'..c.key_name;local known='/etc/tgeek-panel/keys/known_hosts';local f=io.open(key,'rb');local hasKey=f~=nil;if f then f:close()end;f=io.open(known,'rb');local hasKnown=f~=nil;if f then f:close()end
 local probe=io.popen('ssh -V 2>&1');local version=probe and(probe:read(128)or '')or '';if probe then probe:close()end
 if hasKey and hasKnown and version:find('OpenSSH',1,true)then
  local prefix='timeout 5 ssh -F /dev/null -oBatchMode=yes -oIdentitiesOnly=yes -oIdentityAgent=none -oStrictHostKeyChecking=yes -oGlobalKnownHostsFile=/dev/null -oUserKnownHostsFile='..shell(known)..' -oConnectTimeout=2 -oClearAllForwardings=yes -oForwardAgent=no -oControlMaster=no -oControlPath=none -oProxyCommand=none -i '..shell(key)..' -p '..c.port..' '..shell(c.username..'@'..c.address)..' '
  for _,flavor in ipairs({'ruijie','h3c'})do
   local command=flavor=='ruijie'and 'show ac-config client'or 'display wlan client'
   os.execute(prefix..shell(command)..' 2>/dev/null | head -c 131073 > '..shell(dir..'/table'))
   sample=wireless.cli(read(dir..'/table',131072,true),now,flavor);if sample.valid then break end
  end
  reason='未取得锐捷/H3C 当前无线客户端表；核对只读账号、主机密钥与命令权限'
 else reason='SSH 采集需要 OpenSSH 客户端、TGEEK 专用私钥及已核对的 known_hosts'end
 os.remove(dir..'/table')
end
sample.target={id=c.id,address=c.address,kind=c.kind,state=sample.valid and 'readable'or 'unavailable',reason=sample.valid and (sample.truncated and '当前客户端表部分可读' or '当前客户端表本轮可读')or reason}
write(cache,sample);write(dir..'/sample',sample);os.remove(dir..'/config')
)
 a,b,d,e=tonumber(a),tonumber(b),tonumber(d),tonumber(e)
 if not a or a>255 or b>255 or d>255 or e>255 then return false end
 return a==10 or(a==172 and b>=16 and b<=31)or(a==192 and b==168)
end
local function management_probe(address)
 if not private4(address)then return false end
 local scheme=c.https and 'https://'or 'http://'
 local target=scheme..address..':'..c.port..'/'
 local p=io.popen('timeout 2 curl -q --silent --connect-timeout 1 --max-time 1 --output /dev/null --write-out \'%{http_code}\' --noproxy \'*\' '..shell(target)..' 2>/dev/null')
 local code=p and tonumber(p:read(16)or '')or nil;if p then p:close()end
 return code and code>=100 and code<600 and true or false
end
local function http(path,headers,data,raw)
 local f=io.open(dir..'/curl.conf','wb');if not f then return {}end
 local base=(c.https and 'https://'or 'http://')..c.address..':'..c.port
 f:write('silent\nfail\nconnect-timeout = 1\nmax-time = 2\nmax-filesize = 262144\nproxy = ""\nnoproxy = "*"\nurl = ',quote(base..path),'\noutput = ',quote(dir..'/body'),'\n')
 for _,h in ipairs(headers or {})do f:write('header = ',quote(h),'\n')end
 if data then f:write('request = "POST"\ndata = ',quote(data),'\n')end;f:close()
 local code=os.execute('timeout 3 curl -q --config '..shell(dir..'/curl.conf')..' 2>/dev/null')
 local v=code==0 and read(dir..'/body',262144,raw)or nil;os.remove(dir..'/curl.conf');os.remove(dir..'/body');return v or(raw and ''or {})
end
local alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
local function base64(s)local o={};for i=1,#s,3 do local a,b,d=s:byte(i,i+2);local n=a*65536+(b or 0)*256+(d or 0);o[#o+1]=alphabet:sub(math.floor(n/262144)%64+1,math.floor(n/262144)%64+1)..alphabet:sub(math.floor(n/4096)%64+1,math.floor(n/4096)%64+1)..(b and alphabet:sub(math.floor(n/64)%64+1,math.floor(n/64)%64+1)or '=')..(d and alphabet:sub(n%64+1,n%64+1)or '=')end;return table.concat(o)end
local sample={at=now,nodes={},clients={},valid=false};local reason='本轮未取得当前客户端表'
if c.kind=='http'then
 local vendor=c.vendor
 if vendor=='auto'then
  local page=http('/Main_Login.asp',{},nil,true):lower()
  if page:find('asus',1,true)and(page:find('login_authorization',1,true)or page:find('asusrouter',1,true))then vendor='asus'
  else local info=http('/JNAP/',{'X-JNAP-Action: http://linksys.com/jnap/core/GetDeviceInfo','Content-Type: application/json'},'{}');if info.result=='OK'and type(info.output)=='table'then vendor='linksys'end end
 end
 if vendor=='linksys'then
  local auth='X-JNAP-Authorization: Basic '..base64(c.username..':'..c.password)
  local devices=http('/JNAP/',{auth,'X-JNAP-Action: http://linksys.com/jnap/devicelist/GetDevices3','Content-Type: application/json'},'{}')
  local backhaul={};if devices.result=='OK'then backhaul=http('/JNAP/',{auth,'X-JNAP-Action: http://linksys.com/jnap/nodes/diagnostics/GetBackhaulInfo','Content-Type: application/json'},'{}')end
  sample=ap.linksys(devices,backhaul,now,c.address)
  if sample.valid then
   sample.controller_address=c.address
   local attempts=0
   for _,node in ipairs(sample.nodes)do if not node.controller and attempts<2 then
    for _,address in ipairs(node.addresses or {})do if private4(address)then
     attempts=attempts+1
     if management_probe(address)then node.management_reachable=true;node.management_evidence='Mesh 节点管理 IP 本轮定向 HTTP 响应（未发送账号密码）';node.online=true end
     break
    end end
   end end
  end
  reason='领势本机 API 未返回有效当前设备表；核对认证与固件接口'
 elseif vendor=='xiaomi'then
  local init=http('/cgi-bin/luci/api/xqsystem/init_info')
  local page=http('/cgi-bin/luci/web',{},nil,true)
  local key=type(page)=='string'and (page:match("key%s*:%s*'([^']+)'")or page:match('key%s*:%s*"([^"]+)"'))
  local deviceId=type(page)=='string'and (page:match("deviceId%s*=%s*'([^']+)'")or page:match('deviceId%s*=%s*"([^"]+)"'))
  local loginOk=false
  if init.code==0 and type(key)=='string'and key:match('^[%w_%-]+$')and #key<=256 and type(deviceId)=='string'and deviceId:match('^[%w_%-]+$')and #deviceId<=64 then
   local hashCommand=(init.newEncryptMode==1 or init.newEncryptMode=='1')and 'sha256sum'or 'sha1sum'
   if os.execute('command -v '..hashCommand..' >/dev/null 2>&1')==0 then
    local nonce='0_'..deviceId..'_'..tostring(now)..'_'..tostring(now%9973)
    local function digest(value)
     local f=io.open(dir..'/hashin','wb');if not f then return end;f:write(value);f:close()
     local p=io.popen(hashCommand..' '..shell(dir..'/hashin')..' 2>/dev/null')
     local line=p and p:read('*l')or '';if p then p:close()end
     return line:match('^(%x+)')
    end
    local inner=digest(c.password..key);local proof=inner and digest(nonce..inner)
    if proof then
     local login=http('/cgi-bin/luci/api/xqsystem/login',{'Content-Type: application/x-www-form-urlencoded'},
      'username=admin&password='..proof..'&logtype=2&nonce='..nonce)
     local token=type(login.token)=='string'and #login.token<=128 and login.token:match('^[%x]+$')and login.token
     if token then
      local prefix='/cgi-bin/luci/;stok='..token..'/api/misystem/'
      local devices=http(prefix..'devicelist?mlo=1')
      local status=http(prefix..'status')
      sample=ap.xiaomi(devices,init,now,c.address,status);loginOk=sample.valid==true
     end
    end
   end
  end
  reason=loginOk and '小米 MiWiFi 当前设备表' or '小米 MiWiFi API 未返回有效设备表；核对管理地址、密码及固件接口'
 elseif vendor=='asus'then
  local ua='User-Agent: asusrouter-Android-DUTUtil-1.0.0.201';local encoded=base64(c.username..':'..c.password):gsub('+','%%2B'):gsub('/','%%2F'):gsub('=','%%3D')
  local login=http('/login.cgi',{ua,'Content-Type: application/x-www-form-urlencoded'},'login_authorization='..encoded)
  local token=type(login.asus_token)=='string'and #login.asus_token<=128 and login.asus_token:match('^[%w_%-]+$')and login.asus_token
  if token then local headers={ua,'Cookie: asus_token='..token,'Content-Type: application/x-www-form-urlencoded'}
   local nodes=http('/appGet.cgi',headers,'hook=get_cfg_clientlist()');local clients=http('/appGet.cgi',headers,'hook=get_allclientlist()');local current=http('/appGet.cgi',headers,'hook=get_clientlist()')
   sample=ap.asus(nodes,clients,now,current)
  end
  reason='华硕本机 API 未返回有效当前客户端表；核对认证与固件接口'
 else reason='未识别本机 API；可在无线识别入口指定华硕或领势，型号无需填写'end
elseif c.kind=='omada'then
 local login=http('/openapi/authorize/token?grant_type=client_credentials',{'Content-Type: application/json'},
  json.stringify({omadacId=c.controller_id,client_id=c.username,client_secret=c.password}))
 local token=login.errorCode==0 and type(login.result)=='table'and login.result.accessToken
 reason='Omada 认证失败；检查管理端口、HTTPS 证书和 Client 凭据'
 if type(token)=='string'and #token<=2048 and token:match('^[%w._~+/%-=]+$')then
  local headers={'Authorization: AccessToken='..token}
  local path='/openapi/v1/'..c.controller_id..'/sites/'..c.site_id..'/clients?pageSize=50&page='
  local first=http(path..'1',headers)
  local current=wireless.omada(first,now)
  reason='Omada 未返回当前客户端表；检查 Site ID 和站点客户端查看权限'
  if current then
   sample=current
   local total=tonumber(first.result.totalRows)
   if (total and total>#first.result.data)or(not total and #first.result.data==50)then
    local second=http(path..'2',headers)
    local updated=wireless.omada(second,now,sample)
    if not updated or(total and total>#first.result.data+#second.result.data)then sample.truncated=true end
   end
  end
 end
elseif c.kind=='snmp'then
 local f=io.open(dir..'/snmp.conf','wb');if f then f:write('defVersion 2c\ndefCommunity '..c.community..'\n');f:close()end
 local cli
 if os.execute('command -v snmpbulkwalk >/dev/null 2>&1')==0 then cli='snmpbulkwalk -Cr12'elseif os.execute('command -v snmpwalk >/dev/null 2>&1')==0 then cli='snmpwalk'end
 if cli then
  local command='SNMPCONFPATH='..shell(dir)..' SNMP_PERSISTENT_DIR='..shell(dir)..' MIBS= timeout 3 '..cli..' -v 2c -t .6 -r 0 -On -Ox -m '..shell('')..' '..shell('udp:'..c.address..':'..c.port)..' .1.3.6.1.4.1.25506.2.75.3.1.1.1.5 2>/dev/null | head -c 131073 > '..shell(dir..'/table')
  os.execute(command);sample=wireless.h3c(read(dir..'/table',131072,true),now)
  reason='未读到 H3C 当前无线关联 MAC；可能为空、未支持该表或只读权限不足'
 else reason='缺少 snmpwalk / snmpbulkwalk，无法读取 AC 无线关联表'end
 os.remove(dir..'/snmp.conf');os.remove(dir..'/table')
else
 local key='/etc/tgeek-panel/keys/'..c.key_name;local known='/etc/tgeek-panel/keys/known_hosts';local f=io.open(key,'rb');local hasKey=f~=nil;if f then f:close()end;f=io.open(known,'rb');local hasKnown=f~=nil;if f then f:close()end
 local probe=io.popen('ssh -V 2>&1');local version=probe and(probe:read(128)or '')or '';if probe then probe:close()end
 if hasKey and hasKnown and version:find('OpenSSH',1,true)then
  local prefix='timeout 5 ssh -F /dev/null -oBatchMode=yes -oIdentitiesOnly=yes -oIdentityAgent=none -oStrictHostKeyChecking=yes -oGlobalKnownHostsFile=/dev/null -oUserKnownHostsFile='..shell(known)..' -oConnectTimeout=2 -oClearAllForwardings=yes -oForwardAgent=no -oControlMaster=no -oControlPath=none -oProxyCommand=none -i '..shell(key)..' -p '..c.port..' '..shell(c.username..'@'..c.address)..' '
  for _,flavor in ipairs({'ruijie','h3c'})do
   local command=flavor=='ruijie'and 'show ac-config client'or 'display wlan client'
   os.execute(prefix..shell(command)..' 2>/dev/null | head -c 131073 > '..shell(dir..'/table'))
   sample=wireless.cli(read(dir..'/table',131072,true),now,flavor);if sample.valid then break end
  end
  reason='未取得锐捷/H3C 当前无线客户端表；核对只读账号、主机密钥与命令权限'
 else reason='SSH 采集需要 OpenSSH 客户端、TGEEK 专用私钥及已核对的 known_hosts'end
 os.remove(dir..'/table')
end
sample.target={id=c.id,address=c.address,kind=c.kind,state=sample.valid and 'readable'or 'unavailable',reason=sample.valid and (sample.truncated and '当前客户端表部分可读' or '当前客户端表本轮可读')or reason}
write(cache,sample);write(dir..'/sample',sample);os.remove(dir..'/config')
)
 a,b,d,e=tonumber(a),tonumber(b),tonumber(d),tonumber(e)
 if not a or a>255 or b>255 or d>255 or e>255 then return false end
 return a==10 or(a==172 and b>=16 and b<=31)or(a==192 and b==168)
end
local function management_probe(address)
 if not private4(address)then return false end
 local scheme=c.https and 'https://'or 'http://'
 local target=scheme..address..':'..c.port..'/'
 local p=io.popen('timeout 2 curl -q --silent --connect-timeout 1 --max-time 1 --output /dev/null --write-out \'%{http_code}\' --noproxy \'*\' '..shell(target)..' 2>/dev/null')
 local code=p and tonumber(p:read(16)or '')or nil;if p then p:close()end
 return code and code>=100 and code<600 and true or false
end
local function http(path,headers,data,raw)
 local f=io.open(dir..'/curl.conf','wb');if not f then return {}end
 local base=(c.https and 'https://'or 'http://')..c.address..':'..c.port
 f:write('silent\nfail\nconnect-timeout = 1\nmax-time = 2\nmax-filesize = 262144\nproxy = ""\nnoproxy = "*"\nurl = ',quote(base..path),'\noutput = ',quote(dir..'/body'),'\n')
 for _,h in ipairs(headers or {})do f:write('header = ',quote(h),'\n')end
 if data then f:write('request = "POST"\ndata = ',quote(data),'\n')end;f:close()
 local code=os.execute('timeout 3 curl -q --config '..shell(dir..'/curl.conf')..' 2>/dev/null')
 local v=code==0 and read(dir..'/body',262144,raw)or nil;os.remove(dir..'/curl.conf');os.remove(dir..'/body');return v or(raw and ''or {})
end
local alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
local function base64(s)local o={};for i=1,#s,3 do local a,b,d=s:byte(i,i+2);local n=a*65536+(b or 0)*256+(d or 0);o[#o+1]=alphabet:sub(math.floor(n/262144)%64+1,math.floor(n/262144)%64+1)..alphabet:sub(math.floor(n/4096)%64+1,math.floor(n/4096)%64+1)..(b and alphabet:sub(math.floor(n/64)%64+1,math.floor(n/64)%64+1)or '=')..(d and alphabet:sub(n%64+1,n%64+1)or '=')end;return table.concat(o)end
local sample={at=now,nodes={},clients={},valid=false};local reason='本轮未取得当前客户端表'
if c.kind=='http'then
 local vendor=c.vendor
 if vendor=='auto'then
  local page=http('/Main_Login.asp',{},nil,true):lower()
  if page:find('asus',1,true)and(page:find('login_authorization',1,true)or page:find('asusrouter',1,true))then vendor='asus'
  else local info=http('/JNAP/',{'X-JNAP-Action: http://linksys.com/jnap/core/GetDeviceInfo','Content-Type: application/json'},'{}');if info.result=='OK'and type(info.output)=='table'then vendor='linksys'end end
 end
 if vendor=='linksys'then
  local auth='X-JNAP-Authorization: Basic '..base64(c.username..':'..c.password)
  local devices=http('/JNAP/',{auth,'X-JNAP-Action: http://linksys.com/jnap/devicelist/GetDevices3','Content-Type: application/json'},'{}')
  local backhaul={};if devices.result=='OK'then backhaul=http('/JNAP/',{auth,'X-JNAP-Action: http://linksys.com/jnap/nodes/diagnostics/GetBackhaulInfo','Content-Type: application/json'},'{}')end
  sample=ap.linksys(devices,backhaul,now);reason='领势本机 API 未返回有效当前设备表；核对认证与固件接口'
 elseif vendor=='xiaomi'then
  local init=http('/cgi-bin/luci/api/xqsystem/init_info')
  local page=http('/cgi-bin/luci/web',{},nil,true)
  local key=type(page)=='string'and (page:match("key%s*:%s*'([^']+)'")or page:match('key%s*:%s*"([^"]+)"'))
  local deviceId=type(page)=='string'and (page:match("deviceId%s*=%s*'([^']+)'")or page:match('deviceId%s*=%s*"([^"]+)"'))
  local loginOk=false
  if init.code==0 and type(key)=='string'and key:match('^[%w_%-]+$')and #key<=256 and type(deviceId)=='string'and deviceId:match('^[%w_%-]+$')and #deviceId<=64 then
   local hashCommand=(init.newEncryptMode==1 or init.newEncryptMode=='1')and 'sha256sum'or 'sha1sum'
   if os.execute('command -v '..hashCommand..' >/dev/null 2>&1')==0 then
    local nonce='0_'..deviceId..'_'..tostring(now)..'_'..tostring(now%9973)
    local function digest(value)
     local f=io.open(dir..'/hashin','wb');if not f then return end;f:write(value);f:close()
     local p=io.popen(hashCommand..' '..shell(dir..'/hashin')..' 2>/dev/null')
     local line=p and p:read('*l')or '';if p then p:close()end
     return line:match('^(%x+)')
    end
    local inner=digest(c.password..key);local proof=inner and digest(nonce..inner)
    if proof then
     local login=http('/cgi-bin/luci/api/xqsystem/login',{'Content-Type: application/x-www-form-urlencoded'},
      'username=admin&password='..proof..'&logtype=2&nonce='..nonce)
     local token=type(login.token)=='string'and #login.token<=128 and login.token:match('^[%x]+$')and login.token
     if token then
      local prefix='/cgi-bin/luci/;stok='..token..'/api/misystem/'
      local devices=http(prefix..'devicelist?mlo=1')
      local status=http(prefix..'status')
      sample=ap.xiaomi(devices,init,now,c.address,status);loginOk=sample.valid==true
     end
    end
   end
  end
  reason=loginOk and '小米 MiWiFi 当前设备表' or '小米 MiWiFi API 未返回有效设备表；核对管理地址、密码及固件接口'
 elseif vendor=='asus'then
  local ua='User-Agent: asusrouter-Android-DUTUtil-1.0.0.201';local encoded=base64(c.username..':'..c.password):gsub('+','%%2B'):gsub('/','%%2F'):gsub('=','%%3D')
  local login=http('/login.cgi',{ua,'Content-Type: application/x-www-form-urlencoded'},'login_authorization='..encoded)
  local token=type(login.asus_token)=='string'and #login.asus_token<=128 and login.asus_token:match('^[%w_%-]+$')and login.asus_token
  if token then local headers={ua,'Cookie: asus_token='..token,'Content-Type: application/x-www-form-urlencoded'}
   local nodes=http('/appGet.cgi',headers,'hook=get_cfg_clientlist()');local clients=http('/appGet.cgi',headers,'hook=get_allclientlist()');local current=http('/appGet.cgi',headers,'hook=get_clientlist()')
   sample=ap.asus(nodes,clients,now,current)
  end
  reason='华硕本机 API 未返回有效当前客户端表；核对认证与固件接口'
 else reason='未识别本机 API；可在无线识别入口指定华硕或领势，型号无需填写'end
elseif c.kind=='omada'then
 local login=http('/openapi/authorize/token?grant_type=client_credentials',{'Content-Type: application/json'},
  json.stringify({omadacId=c.controller_id,client_id=c.username,client_secret=c.password}))
 local token=login.errorCode==0 and type(login.result)=='table'and login.result.accessToken
 reason='Omada 认证失败；检查管理端口、HTTPS 证书和 Client 凭据'
 if type(token)=='string'and #token<=2048 and token:match('^[%w._~+/%-=]+$')then
  local headers={'Authorization: AccessToken='..token}
  local path='/openapi/v1/'..c.controller_id..'/sites/'..c.site_id..'/clients?pageSize=50&page='
  local first=http(path..'1',headers)
  local current=wireless.omada(first,now)
  reason='Omada 未返回当前客户端表；检查 Site ID 和站点客户端查看权限'
  if current then
   sample=current
   local total=tonumber(first.result.totalRows)
   if (total and total>#first.result.data)or(not total and #first.result.data==50)then
    local second=http(path..'2',headers)
    local updated=wireless.omada(second,now,sample)
    if not updated or(total and total>#first.result.data+#second.result.data)then sample.truncated=true end
   end
  end
 end
elseif c.kind=='snmp'then
 local f=io.open(dir..'/snmp.conf','wb');if f then f:write('defVersion 2c\ndefCommunity '..c.community..'\n');f:close()end
 local cli
 if os.execute('command -v snmpbulkwalk >/dev/null 2>&1')==0 then cli='snmpbulkwalk -Cr12'elseif os.execute('command -v snmpwalk >/dev/null 2>&1')==0 then cli='snmpwalk'end
 if cli then
  local command='SNMPCONFPATH='..shell(dir)..' SNMP_PERSISTENT_DIR='..shell(dir)..' MIBS= timeout 3 '..cli..' -v 2c -t .6 -r 0 -On -Ox -m '..shell('')..' '..shell('udp:'..c.address..':'..c.port)..' .1.3.6.1.4.1.25506.2.75.3.1.1.1.5 2>/dev/null | head -c 131073 > '..shell(dir..'/table')
  os.execute(command);sample=wireless.h3c(read(dir..'/table',131072,true),now)
  reason='未读到 H3C 当前无线关联 MAC；可能为空、未支持该表或只读权限不足'
 else reason='缺少 snmpwalk / snmpbulkwalk，无法读取 AC 无线关联表'end
 os.remove(dir..'/snmp.conf');os.remove(dir..'/table')
else
 local key='/etc/tgeek-panel/keys/'..c.key_name;local known='/etc/tgeek-panel/keys/known_hosts';local f=io.open(key,'rb');local hasKey=f~=nil;if f then f:close()end;f=io.open(known,'rb');local hasKnown=f~=nil;if f then f:close()end
 local probe=io.popen('ssh -V 2>&1');local version=probe and(probe:read(128)or '')or '';if probe then probe:close()end
 if hasKey and hasKnown and version:find('OpenSSH',1,true)then
  local prefix='timeout 5 ssh -F /dev/null -oBatchMode=yes -oIdentitiesOnly=yes -oIdentityAgent=none -oStrictHostKeyChecking=yes -oGlobalKnownHostsFile=/dev/null -oUserKnownHostsFile='..shell(known)..' -oConnectTimeout=2 -oClearAllForwardings=yes -oForwardAgent=no -oControlMaster=no -oControlPath=none -oProxyCommand=none -i '..shell(key)..' -p '..c.port..' '..shell(c.username..'@'..c.address)..' '
  for _,flavor in ipairs({'ruijie','h3c'})do
   local command=flavor=='ruijie'and 'show ac-config client'or 'display wlan client'
   os.execute(prefix..shell(command)..' 2>/dev/null | head -c 131073 > '..shell(dir..'/table'))
   sample=wireless.cli(read(dir..'/table',131072,true),now,flavor);if sample.valid then break end
  end
  reason='未取得锐捷/H3C 当前无线客户端表；核对只读账号、主机密钥与命令权限'
 else reason='SSH 采集需要 OpenSSH 客户端、TGEEK 专用私钥及已核对的 known_hosts'end
 os.remove(dir..'/table')
end
sample.target={id=c.id,address=c.address,kind=c.kind,state=sample.valid and 'readable'or 'unavailable',reason=sample.valid and (sample.truncated and '当前客户端表部分可读' or '当前客户端表本轮可读')or reason}
write(cache,sample);write(dir..'/sample',sample);os.remove(dir..'/config')
