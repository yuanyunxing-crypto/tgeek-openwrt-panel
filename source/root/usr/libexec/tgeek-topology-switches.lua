-- Root-only optional targets. No secrets or arbitrary command input reach RPC.
local json=require 'luci.jsonc'
local dir=arg[1];if type(dir)~='string'or not dir:match('^/var/run/tgeek%-topology/work%.[%w]+$')then os.exit(2)end
local function write(path,data)local f=io.open(path,'wb');if not f then return false end;f:write(data);f:close();return true end
local f=io.open('/etc/tgeek-panel/switches.json','rb');if not f then return end
local b=f:read(16385);f:close();if not b or #b>16384 then write(dir..'/switch-error','交换机配置超出上限');return end
local ok,c=pcall(json.parse,b);if not ok or type(c)~='table'then write(dir..'/switch-error','交换机配置格式无效');return end
local count=0
for _,v in ipairs(c)do
 if count>=4 then write(dir..'/partial','');break end
 if type(v)=='table'and v.enabled~=false then
  local a=type(v.address)=='string'and v.address or '';local x,y,z,w=a:match('^(%d+)%.(%d+)%.(%d+)%.(%d+)$')
  local community=type(v.community)=='string'and v.community or ''
  -- Deliberately bounded v2c subset, no config escapes or arbitrary hostnames.
  if x and tonumber(x)>0 and tonumber(x)<224 and tonumber(y)<256 and tonumber(z)<256 and tonumber(w)<256 and #a<=15 and #community>=1 and #community<=128 and community:match('^[%w_%.@%+%-%/=:]+$')then
   local job=dir..'/switch-'..count;os.execute("mkdir -m 700 '"..job.."'")
   write(job..'/target',a);write(job..'/snmp.conf','defVersion 2c\ndefCommunity '..community..'\ndontSavePersistentData yes\n')
   write(job..'/meta',json.stringify({address=a,label=type(v.label)=='string'and v.label:sub(1,80)or a}))
   count=count+1
  else write(dir..'/switch-error','交换机配置有无效地址或不支持的认证格式；本版支持 IPv4 和 SNMPv2c。')end
 end
end
