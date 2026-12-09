local json=dofile(arg[1]or 'tests/vendor/dkjson.lua')
package.preload['luci.jsonc']=function()return {parse=json.decode,stringify=json.encode} end
local fixture={devlist={
 {mac='AA:BB',ip='192.0.2.2',hostname='*',nickname='',applist={{id=1002,name='Chat'},{id=1002,name='Chat'}}},
 {mac='CC:DD',ip='192.0.2.3',hostname='PC',nickname='Desk',applist={{id=7002,name='Store'}}},
 {mac='EE:FF',ip='192.0.2.4',applist={}}
}}
local calls=0
io.popen=function(cmd)
 calls=calls+1
 if cmd=='PATH=/usr/sbin:/usr/bin:/sbin:/bin ubus -t 1 -v list appfilter 2>/dev/null' then
  return {read=function()return "'appfilter'\n\t'dev_list'\n"end,close=function()end}
 end
 assert(cmd=="PATH=/usr/sbin:/usr/bin:/sbin:/bin ubus -t 2 call appfilter dev_list '{}' 2>/dev/null")
 return {read=function()return json.encode(fixture)end,close=function()end}
end
local result
io.write=function(value)result=json.decode(value)end
arg={}
local helper='root/usr/libexec/tgeek-overview-oaf6'
dofile(helper)
assert(calls==2 and result.status=='ok' and #result.list==2 and #result.users==3)
assert(result.list[1].appname=='Chat' and result.list[1].ip=='192.0.2.2' and result.list[1].hostname=='')
assert(result.list[2].hostname=='Desk')
local usersByIp={};for _,user in ipairs(result.users)do usersByIp[user.ip]=user end
assert(usersByIp['192.0.2.2'].hostname=='')
assert(usersByIp['192.0.2.3'].nickname=='Desk' and usersByIp['192.0.2.3'].hostname=='PC')
assert(result.list[1].up==nil and result.list[1].down==nil)
fixture={devices={{macaddr='02:00:00:00:00:01',ipaddr='192.0.2.8',nickname='Tablet',apps={{app_id=43,app_name='Browser'}}}}};dofile(helper)
assert(result.status=='ok' and #result.list==1 and result.list[1].appid==43 and result.list[1].appname=='Browser')
assert(#result.users==1 and result.users[1].nickname=='Tablet')
fixture={devlist={}};dofile(helper);assert(result.status=='ok' and #result.list==0 and #result.users==0)
fixture={};dofile(helper);assert(result.status=='unavailable')
print('PASS: OAF method discovery, legacy and alternate list schemas, deduplication, names, valid empty and invalid schema; no invented bytes')
