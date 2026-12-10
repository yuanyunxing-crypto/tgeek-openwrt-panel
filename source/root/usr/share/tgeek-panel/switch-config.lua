local json=require 'luci.jsonc'
local M={}
local path='/etc/tgeek-panel/switches.json'
local function token(v,min,max)
 return type(v)=='string' and #v>=min and #v<=max and v:match('^[%w_%.@%+%-%/=:]+$') and v or nil
end
function M.web_fdb(value)
 if type(value)~='string' or #value>3500 then return end
 local result,seen={},{}
 for line in value:gmatch('[^\r\n]+')do
  line=line:match('^%s*(.-)%s*$')
  if line~=''then
   local m,vid,port=line:match('^(%S+)[%s,]+(%d+)[%s,]+(%d+)$')
   if not m then m,port=line:match('^(%S+)[%s,]+(%d+)$')end
   if not m or not m:match('^%x%x:%x%x:%x%x:%x%x:%x%x:%x%x$') then return end
   m=m:lower();port=tonumber(port);vid=tonumber(vid)
   if port<1 or port>65535 or (vid and (vid<1 or vid>4094)) or tonumber(m:sub(1,2),16)%2~=0 or m=='00:00:00:00:00:00' then return end
   local row=m..' '..(vid and vid..' 'or '')..port
   if not seen[row] then
    if #result>=80 then return end
    seen[row]=true;result[#result+1]=row
   end
  end
 end
 return table.concat(result,'\n')
end
function M.normalize(v)
 if type(v)~='table' then return end
 local terminalPorts,seen={},{}
 local rawPorts=''
 if type(v.terminal_ports)=='table'then
  local parts={};for _,value in ipairs(v.terminal_ports)do if type(value)~='string'then return end;parts[#parts+1]=value end;rawPorts=table.concat(parts,'\n')
 elseif type(v.terminal_ports)=='string'then rawPorts=v.terminal_ports end
 if #rawPorts>2048 then return end
 for value in rawPorts:gmatch('[^,;\r\n]+')do
  value=value:match('^%s*(.-)%s*$')
  if value~=''then
   if #value>64 or not value:match('^[%w_%.:%-/%]+$') or #terminalPorts>=32 then return end
   local key=value:lower();if not seen[key]then seen[key]=true;terminalPorts[#terminalPorts+1]=value end
  end
 end
 local a=type(v.address)=='string' and v.address or ''
 local x,y,z,w=a:match('^(%d+)%.(%d+)%.(%d+)%.(%d+)$')
 if not x or #a>15 or tonumber(x)<1 or tonumber(x)>223 or tonumber(y)>255 or tonumber(z)>255 or tonumber(w)>255 then return end
 if v.version~=nil and v.version~='2c' and v.version~='3' and v.version~='web' then return end
 local n={address=string.format('%d.%d.%d.%d',tonumber(x),tonumber(y),tonumber(z),tonumber(w)),
  version=v.version or '2c',label=type(v.label)=='string' and v.label:gsub('%c',' '):sub(1,80) or a,enabled=v.enabled~=false,terminal_ports=terminalPorts}
 if n.version=='web' then
  local url=type(v.web_url)=='string' and v.web_url or ''
  local scheme,host,port=url:match('^(https?)://([%d%.]+):(%d+)/?$')
  if not scheme then scheme,host=url:match('^(https?)://([%d%.]+)/?$');port='' end
  if not scheme or host~=n.address or (port~='' and (tonumber(port)<1 or tonumber(port)>65535)) then return end
  n.web_url=scheme..'://'..host..(port~='' and ':'..tonumber(port) or '')
  n.web_fdb=M.web_fdb(v.web_fdb or '')
  if not n.web_fdb then return end
  n.web_at=tonumber(v.web_at) or 0
 elseif n.version=='3' then
  n.username=token(v.username,1,32);n.password=token(v.password,8,128)
  n.privacy_password=token(v.privacy_password,8,128)
  if not n.username or not n.password or not n.privacy_password then return end
 else
  n.community=token(v.community,1,128)
  if not n.community then return end
 end
 return n
end
function M.read()
 local f=io.open(path,'rb');if not f then return {},'' end
 local raw=f:read(16385) or ''; f:close()
 if #raw>16384 or not raw:match('^%s*%[') then return nil end
 local ok,rows=pcall(json.parse,raw)
 if ok and type(rows)=='table' then return rows,raw end
end
function M.write(rows,expected)
 if os.execute('umask 077 && mkdir /var/run/tgeek-switch-admin 2>/dev/null')~=0 then return nil,'交换机配置正在保存' end
 local _,raw=M.read()
 local saved
 if raw==expected then
  local cmd=io.popen('mktemp /etc/tgeek-panel/.switches.XXXXXX')
  local tmp=cmd and cmd:read('*l');if cmd then cmd:close()end
  if tmp and tmp:match('^/etc/tgeek%-panel/%.switches%.[%w]+$') then
   local f=io.open(tmp,'wb')
   if f then
    local ok=f:write(#rows==0 and '[]' or json.stringify(rows))
    local closed=f:close()
    if ok and closed then saved=os.rename(tmp,path) end
   end
   if not saved then os.remove(tmp)end
  end
 end
 os.execute('rmdir /var/run/tgeek-switch-admin')
 if saved then os.remove('/var/run/tgeek-topology/time');return true end
 return nil,'配置已变化或写入失败，请重新打开'
end
return M
