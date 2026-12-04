-- Offline operator prefix reference. No network, external command or secret.
local M={}
local json=require 'luci.jsonc'
local evidence=dofile('/usr/share/tgeek-panel/topology-evidence.lua')
local root='/usr/share/tgeek-panel/isp/'
local providers={{key='chinanet',label='中国电信'},{key='unicom',label='中国联通'},{key='cmcc',label='中国移动'}}
local function read(path,limit)local f=io.open(path,'rb');if not f then return end;local b=f:read(limit+1)or '';f:close();if #b<=limit then return b end end
local function object(path,limit)local b=read(path,limit);if b then local ok,v=pcall(json.parse,b);if ok and type(v)=='table'then return v end end end
local meta=object(root..'metadata.json',8192)or {}
local valid=type(meta.ref)=='string'and meta.ref:match('^[a-f0-9]+$')and #meta.ref==40 and type(meta.snapshot_at)=='string'
local lists={}
function M.lookup(address,now)
 if not valid or not evidence.public(address)then return end
 local cache='/var/run/tgeek-topology/isp-'..address:gsub(':','_')..'.json'
 local old=object(cache,8192)
 if old and old.version==meta.ref and old.address==address and type(old.providers)=='table'and type(old.prefixes)=='table'and type(old.at)=='number'and now>=old.at and now-old.at<86400 then return old end
 local family=address:find(':',1,true)and '6'or ''
 local result={address=address,at=now,version=meta.ref,database_at=meta.snapshot_at,source='本地地址库 · gaoyifan/china-operator-ip',providers={},prefixes={}}
 for _,provider in ipairs(providers)do
  local name=provider.key..family..'.txt'
  if lists[name]==nil then
   local body=read(root..name,262144);lists[name]=body and {}or false
   if body then local count=0;for prefix in body:gmatch('[^\r\n]+')do
    count=count+1;if count>20000 then lists[name]=false;break end
    if #prefix<=49 and prefix:match('^[%x:./]+$')then lists[name][#lists[name]+1]=prefix end
   end end
  end
  local best,mask
  for _,prefix in ipairs(lists[name]or {})do
   local length=tonumber(prefix:match('/(%d+)$'))
   if length and(not mask or length>mask)and evidence.contains(prefix,address)then best=prefix;mask=length end
  end
  if best then result.providers[#result.providers+1]=provider.label;result.prefixes[#result.prefixes+1]=best end
 end
 if #result.providers>0 then result.label=table.concat(result.providers,' / ');result.multiple=#result.providers>1 end
 -- Cache a reference lookup without changing the source snapshot date.
 local f=io.open(cache,'wb');if f then f:write(json.stringify(result));f:close()end
 return result
end
function M.enrich(records,now)
 for _,r in ipairs(records)do
  local names,prefixes,addresses={}, {}, {};local seen={}
  local candidates={};for _,prefix in ipairs(type(r.addresses)=='table'and r.addresses or {})do candidates[#candidates+1]={prefix=prefix,basis='WAN 接口地址'}end
  if r.family==6 then for _,prefix in ipairs(type(r.delegated_prefixes)=='table'and r.delegated_prefixes or {})do candidates[#candidates+1]={prefix=prefix,basis='WAN 委派 IPv6 前缀'}end end
  local bases={};local seenBases={}
  for _,candidate in ipairs(candidates)do local prefix=candidate.prefix
   local address=type(prefix)=='string'and prefix:match('^([^/]+)');local found=address and M.lookup(address,now)
   if found and found.label then
    addresses[#addresses+1]=candidate.basis=='WAN 委派 IPv6 前缀'and prefix or address
    if not seenBases[candidate.basis]then seenBases[candidate.basis]=true;bases[#bases+1]=candidate.basis end
    for _,label in ipairs(found.providers)do if not seen[label]then seen[label]=true;names[#names+1]=label end end
    for _,p in ipairs(found.prefixes)do prefixes[#prefixes+1]=p end
    r.wan_operator_at=r.wan_operator_at and math.min(r.wan_operator_at,found.at)or found.at
   end
  end
  if #names>0 then
   r.wan_operator=table.concat(names,' / ');r.wan_operator_multi=#names>1;r.wan_operator_addresses=addresses;r.wan_operator_prefixes=prefixes
   r.wan_operator_basis=table.concat(bases,' / ')
   r.wan_operator_source='本地地址库 · gaoyifan/china-operator-ip';r.wan_operator_database_at=meta.snapshot_at
  end
 end
 return records
end
M.available=not not valid
return M
