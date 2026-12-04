local json=dofile('flowmap-open/test-vendor/dkjson.lua')
package.preload['luci.jsonc']=function()return {parse=json.decode,stringify=json.encode} end
local fixture={devlist={
 {mac='AA:BB',ip='192.0.2.2',hostname='*',nickname='',applist={{id=1002,name='Chat'},{id=1002,name='Chat'}}},
 {mac='CC:DD',ip='192.0.2.3',hostname='PC',nickname='Desk',applist={{id=7002,name='Store'}}},
 {mac='EE:FF',ip='192.0.2.4',applist={}}
}}
local calls=0
io.popen=function(cmd)
 calls=calls+1;assert(cmd=='PATH=/usr/sbin:/usr/bin:/sbin:/bin ubus -t 2 call appfilter dev_list 2>/dev/null')
 return {read=function()return json.encode(fixture)end,close=function()end}
end
local result
io.write=function(value)result=json.decode(value)end
arg={}
local helper='overview-oaf163/root/usr/libexec/tgeek-overview-oaf6'
dofile(helper)
assert(calls==1 and result.status=='ok' and #result.list==2)
assert(result.list[1].appname=='Chat' and result.list[1].ip=='192.0.2.2' and result.list[1].hostname=='')
assert(result.list[2].hostname=='Desk')
assert(result.list[1].up==nil and result.list[1].down==nil)
fixture={devlist={}};dofile(helper);assert(result.status=='ok' and #result.list==0)
fixture={};dofile(helper);assert(result.status=='unavailable')
print('PASS: OAF6 verified devlist/applist schema, single read, deduplication, names, valid empty and invalid schema; no invented bytes')
