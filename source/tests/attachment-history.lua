local access=dofile('root/usr/share/tgeek-panel/topology-access.lua')
local function graph(at,nodes)
 table.insert(nodes,1,{id='router',kind='router',info={}})
 return {sampled_at=at,nodes=nodes,counts={}}
end
local function ap(id)
 return {id=id,parent='router',kind='wifi',label=id,info={}}
end
local function client(parent,link,state)
 return {id='client:02:00:00:00:00:06',kind='client',parent=parent,link=link,state=state,
  label='test',info={mac='02:00:00:00:00:06'}}
end
local function find(out,id)
 for _,n in ipairs(out.nodes)do if n.id==id then return n end end
end
local function sample(now,old)
 return access.finalizeClients(access.remember(now,old),function()return false end)
end
local mac='client:02:00:00:00:00:06'
local original=graph(100,{ap('ap-a'),client('ap-a','wireless','associated')})
local static=client('router','reachability','unknown');static.info.static_binding=true
local gone=sample(graph(130,{static}),original)
assert(find(gone,mac).parent=='ap-a' and find(gone,mac).state=='history_only')
assert(find(gone,'ap-a').state=='history_only' and find(gone,mac).info.last_attachment_medium=='wireless')
local repeated=sample(graph(160,{}),gone)
assert(find(repeated,mac).info.last_attachment_at==100 and find(repeated,mac).parent=='ap-a')
local reconnect=sample(graph(190,{ap('ap-b'),client('ap-b','wireless','associated')}),repeated)
assert(find(reconnect,mac).parent=='ap-b' and not find(reconnect,mac).info.last_attachment_at)
local moved=sample(graph(220,{ap('ap-b')}),reconnect)
assert(find(moved,mac).parent=='ap-b' and find(moved,mac).info.last_attachment_at==190)
local ambiguous=sample(graph(250,{ap('ap-b'),client('router','reachability','recent')}),moved)
assert(find(ambiguous,mac).parent=='ap-b' and find(ambiguous,mac).state=='recent')
local web=client('router','learned','sampled');web.info.web_fdb_at=100
assert(not find(sample(graph(160,{}),graph(130,{web})),mac))
local port={id='port',parent='router',kind='switch_port',info={}}
local connected=sample(graph(300,{port,client('port','learned','unknown')}),nil)
assert(find(connected,mac).state=='fdb_observed')
local disconnected=sample(graph(330,{port}),connected)
assert(find(disconnected,mac).parent=='port' and find(disconnected,mac).state=='history_only')
local expired=sample(graph(191,{}),repeated)
assert(not find(expired,mac) and not find(expired,'ap-a'),'expired history does not recreate absent nodes')
local bound=client('router','reachability','unknown');bound.info.static_binding=true
assert(find(sample(graph(191,{bound}),repeated),mac).state=='static_only','independent static binding survives expiry')
local recentWireless=graph(310,{ap('ap-a'),client('ap-a','wireless','associated')})
local wiredResidue=client('port','learned','unknown')
wiredResidue.info.connection_medium='wired';wiredResidue.info.medium_at=340
local kept=sample(graph(340,{port,wiredResidue}),recentWireless)
assert(find(kept,mac).parent=='ap-a' and find(kept,mac).link=='remembered' and find(kept,mac).state=='history_only','leftover FDB must not turn an offline Wi-Fi device into wired')
local fdbOnly=client('port','learned','recent')
assert(find(sample(graph(370,{port,fdbOnly}),kept),mac).parent=='ap-a')
local genuinelyWired=client('port','learned','recent')
genuinelyWired.info.connection_medium='wired';genuinelyWired.info.medium_at=400
local migrated=sample(graph(400,{port,genuinelyWired}),kept)
assert(find(migrated,mac).parent=='port' and find(migrated,mac).link=='learned')
print('PASS: last observed attachment survives absence and static binding, changes on confirmed reconnect, excludes Web snapshots')
