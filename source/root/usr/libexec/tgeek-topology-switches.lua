-- Root-only optional targets. No secrets or arbitrary command input reach RPC.
local json=require 'luci.jsonc'
local dir=arg[1];if type(dir)~='string'or not dir:match('^/var/run/tgeek%-topology/work%.[%w]+$')then os.exit(2)end
local function write(path,data)local f=io.open(path,'wb');if not f then return false end;f:write(data);f:close();return true end
local cfg=dofile('/usr/share/tgeek-panel/switch-config.lua')
local rows=cfg.read()
if not rows then write(dir..'/switch-error','交换机配置格式无效');return end
local count=0
for _,entry in ipairs(rows)do
 if count>=4 then write(dir..'/partial','');break end
 local n=cfg.normalize(entry)
 if n and n.enabled and n.version~='web' then
  local job=dir..'/switch-'..count
  local auth=n.version=='3'and ('defVersion 3\ndefSecurityName '..n.username..'\ndefSecurityLevel authPriv\ndefAuthType SHA\ndefPrivType AES\ndefAuthPassphrase '..n.password..'\ndefPrivPassphrase '..n.privacy_password..'\n')
   or ('defVersion 2c\ndefCommunity '..n.community..'\n')
  os.execute("mkdir -m 700 '"..job.."'")
  write(job..'/target',n.address);write(job..'/version',n.version);write(job..'/snmp.conf',auth)
  write(job..'/meta',json.stringify({address=n.address,label=n.label,terminal_ports=n.terminal_ports}))
  count=count+1
 elseif not n then write(dir..'/switch-error','交换机配置有无效地址或认证参数')end
end

-- Web management endpoints are probed independently from the optional MAC-table snapshot.
local webCount=0
for _,entry in ipairs(rows)do
 local n=cfg.normalize(entry)
 if n and n.enabled and n.version=='web' and webCount<4 then
  local job=dir..'/web-switch-'..webCount
  os.execute("mkdir -m 700 '"..job.."'")
  write(job..'/url',n.web_url)
  webCount=webCount+1
 end
end
