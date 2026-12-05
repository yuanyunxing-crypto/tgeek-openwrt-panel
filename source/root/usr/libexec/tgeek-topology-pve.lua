-- Reuse the existing TGEEK PVE endpoint. Credentials stay in a private curl file.
local json=require 'luci.jsonc'
local dir=arg[1];if type(dir)~='string'or not dir:match('^/var/run/tgeek%-topology/work%.[%w]+$')then os.exit(2)end
local function config(key)local f=io.popen('uci -q get tgeek-panel.main.'..key..' 2>/dev/null');if not f then return end;local v=f:read(1025)or '';f:close();return v:match('^(.-)%s*$')end
local function unavailable(reason)
 local f=io.open(dir..'/pve','wb');if f then f:write(json.stringify({available=false,reason_code=reason,received_at=os.time()}));f:close()end
end
if config('pve_enabled')~='1'then return end
local url,token=config('pve_url'),config('pve_token')
local host,port
if type(url)=='string'then host,port=url:match('^https?://([%d.]+):(%d+)/metrics$')end
if not host and type(url)=='string'then host,port=url:match('^https?://(%[[%x:]+%]):(%d+)/metrics$')end
local ev=dofile('/usr/share/tgeek-panel/topology-evidence.lua')
local address=host and host:gsub('^%[',''):gsub('%]$','')
local private=false;for _,prefix in ipairs({'10.0.0.0/8','172.16.0.0/12','192.168.0.0/16','127.0.0.0/8','fc00::/7','fe80::/10'})do if ev.contains(prefix,address)then private=true end end
if not private or not tonumber(port)or tonumber(port)<1 or tonumber(port)>65535 then unavailable('unsupported_endpoint');return end
if type(token)~='string'or #token<32 or #token>256 or token:find('[%z\1-\31\127]')then unavailable('invalid_auth');return end
local function quote(v)return '"'..v:gsub('\\','\\\\'):gsub('"','\\"')..'"'end
local configfile,body=dir..'/pve-curl.conf',dir..'/pve-body'
local f=io.open(configfile,'wb');if not f then unavailable('private_file_unavailable');return end
f:write('silent\nfail\nconnect-timeout = 1\nmax-time = 3\nmax-filesize = 262144\nproxy = ""\nnoproxy = "*"\nurl = ',quote(url),'\nheader = ',quote('Authorization: Bearer '..token),'\noutput = ',quote(body),'\n');f:close()
local code=os.execute('timeout 4 curl -q --config '..configfile..' 2>/dev/null');os.remove(configfile)
local data
if code==0 then f=io.open(body,'rb');if f then local b=f:read(262145)or '';f:close();if #b<=262144 then local ok,v=pcall(json.parse,b);if ok and type(v)=='table'and type(v.topology)=='table'then data=v.topology end end end end
os.remove(body)
-- The normalizer validates every topology field; no metrics/credentials/raw body is forwarded.
if data then data.received_at=os.time();data.reader_address=address;f=io.open(dir..'/pve','wb');if f then f:write(json.stringify(data));f:close()end
else unavailable(code==0 and 'topology_not_provided'or 'request_failed')end
