package.preload['luci.jsonc']=function()return {}end
local path='root/usr/share/tgeek-panel/'
local cfg=dofile(path..'switch-config.lua')
local snmp=dofile(path..'topology-snmp.lua')
local model=dofile(path..'topology-model.lua')
local function node(o,id)
 for _,n in ipairs(o.nodes)do if n.id==id then return n end end
end
local target=assert(cfg.normalize({
 address='192.0.2.20',version='web',web_url='http://192.0.2.20:8080/',web_at=1000,
 web_fdb='02:00:00:00:01:01\t\t7\n02:00:00:00:01:02 3 7\n02:00:00:00:01:03 2'
}))
assert(target.web_url=='http://192.0.2.20:8080')
assert(not cfg.web_fdb('02:00:00:00:01:03 4095 2'))
assert(not cfg.web_fdb('02:00:00:00:01:02 0'))
assert(not cfg.normalize({address=target.address,version='web',web_url='javascript:alert(1)'}))
assert(not snmp.decode_web(target,87400).available)
local sw=snmp.decode_web(target,1100)
assert(sw.ports.web7.mapping=='web_reported' and not sw.ports.web7.status)
assert(not sw.fdb_vlans['02:00:00:00:01:01'])
assert(sw.fdb_vlans['02:00:00:00:01:02']['3'].web7)
local snapshot={at=1100,links={{ifindex=2,ifname='eth0',address='02:00:00:00:00:01'}}}
local graph=snmp.merge(model.build(snapshot),{sw})
local camera=assert(node(graph,'client:02:00:00:00:01:02'))
assert(camera.info.connection_medium=='unresolved' and camera.info.switch_vlans[1]=='3')
assert(node(graph,camera.parent).info.shared_downstream)
assert(not node(graph,sw.id..':port:web7').info.ifindex)
assert(not graph.capabilities.remote_snmp)
assert(node(graph,'group:switch-unplaced').info.web_snapshot)
local access=dofile(path..'topology-access.lua')
access.finalizeClients(graph,function()return false end)
assert(node(graph,camera.id).state=='web_fdb_only','fresh Web snapshot visibility does not require an active neighbor')
graph.sampled_at=87400
access.finalizeClients(graph,function()return false end)
assert(not node(graph,camera.id),'expired Web snapshot cannot retain a client')
sw.fdb['02:00:00:00:00:01']={web7=true}
graph=snmp.merge(model.build(snapshot),{sw})
assert(not node(graph,'client:02:00:00:00:01:02'),'router-facing Web port must not generate terminal nodes')
print('PASS: Web login target validation, VLAN handling, shared downstream, expiry and uplink guard')
