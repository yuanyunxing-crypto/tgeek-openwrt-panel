local json=require 'luci.jsonc'
local M={}
local path='/etc/tgeek-panel/switches.json'
local function token(v,min,max)
 return type(v)=='string' and #v>=min and #v<=max and v:match('^[%w_%.@%+%-%/=:]+$') and v or nil
end
function M.normalize(v)
 if type(v)~='table' then return end
 local a=type(v.address)=='string' and v.address or ''
 local x,y,z,w=a:match('^(%d+)%.(%d+)%.(%d+)%.(%d+)$')
 if not x or #a>15 or tonumber(x)<1 or tonumber(x)>223 or tonumber(y)>255 or tonumber(z)>255 or tonumber(w)>255 then return end
 if v.version~=nil and v.version~='2c' and v.version~='3' then return end
 local n={address=string.format('%d.%d.%d.%d',tonumber(x),tonumber(y),tonumber(z),tonumber(w)),
  version=v.version or '2c',label=type(v.label)=='string' and v.label:gsub('%c',' '):sub(1,80) or a,enabled=v.enabled~=false}
 if n.version=='3' then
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
