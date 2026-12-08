-- TGEEK-owned connection settings only. No hardware/network configuration.
local json=require 'luci.jsonc'
local M={path='/etc/tgeek-panel/access-points.json'}
local function clean(v,max)return type(v)=='string'and #v<=(max or 128)and not v:find('[%z\1-\31\127]')and v or nil end
function M.normalize(c)
 if type(c)~='table'then return nil,'配置格式无效'end
 local address=clean(c.address,15)or '';local a,b,d,e=address:match('^(%d+)%.(%d+)%.(%d+)%.(%d+)$')
 a,b,d,e=tonumber(a),tonumber(b),tonumber(d),tonumber(e)
 if not a or a>255 or b>255 or d>255 or e>255 or not(a==10 or a==172 and b>=16 and b<=31 or a==192 and b==168)then return nil,'请输入实际局域网 IPv4 管理地址'end
 if address~=string.format('%d.%d.%d.%d',a,b,d,e)then return nil,'管理地址请使用不含前导零的点分十进制 IPv4'end
 local kind=c.kind or ((c.vendor=='asus'or c.vendor=='linksys'or c.vendor=='auto')and 'http')
 if kind~='http'and kind~='snmp'and kind~='ssh'and kind~='omada'then return nil,'不支持的只读连接方式'end
 local vendor=c.vendor or 'auto';if kind=='http'and vendor~='auto'and vendor~='asus'and vendor~='linksys'and vendor~='xiaomi'then return nil,'本机 API 支持自动、华硕、领势或小米'end
 local https=kind=='omada'or c.https==true;local port=tonumber(c.port)or(kind=='omada'and 8043 or kind=='snmp'and 161 or kind=='ssh'and 22 or https and 443 or 80)
 if port%1~=0 or port<1 or port>65535 then return nil,'端口无效'end
 local n={address=address,kind=kind,vendor=vendor,port=port,https=https,enabled=c.enabled~=false,mesh_credentials=kind=='http'and(vendor=='linksys'or vendor=='auto')and c.mesh_credentials~=false or false}
 if kind=='http'then
  n.username=clean(c.username or 'admin');n.password=clean(c.password)
  if not n.username or not n.password or #n.password<1 then return nil,'需要本机 API 的登录信息'end
 elseif kind=='omada'then
  n.vendor='omada';n.username=clean(c.username);n.password=clean(c.password)
  n.controller_id=clean(c.controller_id,64);n.site_id=clean(c.site_id,64)
  if not n.username or n.username==''or not n.password or n.password==''then return nil,'请输入 Omada API Client ID 和 Client Secret'end
  if not n.controller_id or not n.controller_id:match('^[%w_%-]+$')or not n.site_id or not n.site_id:match('^[%w_%-]+$')then return nil,'请输入有效的 Omada ID 和 Site ID'end
 elseif kind=='snmp'then
  n.community=clean(c.community);if not n.community or not n.community:match('^[%w_%.@%+%-%/=:]+$')or #n.community==0 then return nil,'需要有效的只读 SNMPv2c 团体名'end
 else
  n.username=clean(c.username,48);n.key_name=clean(c.key_name,64)
  if not n.username or not n.username:match('^[%w_][%w_.%-]*$')or not n.key_name or not n.key_name:match('^[%w_][%w_.%-]*$')then return nil,'SSH 需要只读账号及 TGEEK keys 目录内的密钥文件名'end
 end
 n.id=n.address..'-'..n.kind..'-'..n.port..(n.site_id and '-'..n.site_id or '')
 n.revision=type(c.revision)=='string'and c.revision:match('^%x+$')and #c.revision==32 and c.revision or 'legacy'
 return n
end
function M.revision()
 local f=io.open('/dev/urandom','rb');local bytes=f and f:read(16);if f then f:close()end
 return bytes and #bytes==16 and(bytes:gsub('.',function(c)return string.format('%02x',c:byte())end))or nil
end
function M.read()
 local f=io.open(M.path,'rb');if not f then return {},nil,''end;local b=f:read(16385)or '';f:close()
 if #b>16384 then return nil,'无线接入设置超出上限'end
 local ok,v=pcall(json.parse,b);if not ok or type(v)~='table'or not b:match('^%s*%[')then return nil,'无线接入设置格式无效'end
 return v,nil,b
end
function M.public(c,index)
 local n=M.normalize(c)
 if not n then
  local address=type(c)=='table'and clean(c.address,15)or ''
  return {id='legacy-'..index..'-'..(address:match('^[%d%.]+$')or ''),address=address,invalid=true}
 end
 return {id=n.id,address=n.address,kind=n.kind,vendor=n.vendor,port=n.port,https=n.https,username=n.username,key_name=n.key_name,controller_id=n.controller_id,site_id=n.site_id,enabled=n.enabled,mesh_credentials=n.mesh_credentials,credentials_configured=true}
end
function M.write(rows,expected)
 if #rows>4 then return nil,'最多接入四个主 Mesh / AC 数据来源'end
 if os.execute('test ! -L /etc/tgeek-panel && mkdir -m 700 /var/run/tgeek-wireless-admin 2>/dev/null')~=0 then return nil,'无线设置正在保存，请稍后重试'end
 local current=io.open(M.path,'rb');local body=current and(current:read(16385)or '')or '';if current then current:close()end
 if expected~=nil and body~=expected then os.execute('rmdir /var/run/tgeek-wireless-admin 2>/dev/null');return nil,'无线设置已被更新，请重新打开后保存'end
 local f=io.popen('mktemp /etc/tgeek-panel/.wireless.XXXXXX 2>/dev/null');local path=f and(f:read('*l')or '')or '';if f then f:close()end
 local success=false
 if path:match('^/etc/tgeek%-panel/%.wireless%.[%w]+$')then
  local w=io.open(path,'wb');if w then
   local wrote=w:write(#rows==0 and '[]'or json.stringify(rows))
   local closed=w:close()
   if wrote and closed then success=os.rename(path,M.path)and true or false end
  end
  if not success then os.remove(path)end
 end
 os.execute('rmdir /var/run/tgeek-wireless-admin 2>/dev/null')
 if not success then return nil,'无法保存 TGEEK 无线接入设置'end
 -- Drop only TGEEK normalized samples; no device service/config changes.
 local ok,previous=pcall(json.parse,body)
 if ok and type(previous)=='table'then for _,c in ipairs(previous)do local n=M.normalize(c);if n then os.remove('/var/run/tgeek-topology/wireless-'..n.id..'-'..n.revision..'.json')end end end
 os.remove('/var/run/tgeek-topology/time')
 return true
end
return M
