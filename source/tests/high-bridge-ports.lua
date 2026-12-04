-- Reported bridge-port values; all MACs and management addresses are fictional.
local path=arg[1]or 'root/usr/share/tgeek-panel/'
local snmp=dofile(path..'topology-snmp.lua')
local model=dofile(path..'topology-model.lua')
local evidence=dofile(path..'topology-evidence.lua')
local function find(o,id)for _,n in ipairs(o.nodes)do if n.id==id then return n end end end
local meta={address='192.0.2.253',label='fixture-switch'}
local learned={5009,5009,5009,5011,5004,5011,5004,5008}
local body={'.1.3.6.1.2.1.1.5.0 = STRING: "fixture-switch"'}
for last,bp in ipairs(learned)do
 local suffix='2.0.0.0.0.'..last
 body[#body+1]='.1.3.6.1.2.1.17.4.3.1.2.'..suffix..' = INTEGER: '..bp
 body[#body+1]='.1.3.6.1.2.1.17.4.3.1.3.'..suffix..' = INTEGER: 3'
end
-- The reported Q-BRIDGE response has only six index octets: no FDB ID.
-- Retain the valid ordinary FDB without fabricating a VID or shifting the MAC.
body[#body+1]='.1.3.6.1.2.1.17.7.1.2.2.1.2.2.0.0.0.0.1 = INTEGER: 5009'
body[#body+1]='.1.3.6.1.2.1.17.7.1.2.2.1.3.2.0.0.0.0.1 = INTEGER: 3'
local raw=table.concat(body,'\n')..'\n'
local values=snmp.parse(raw)
local sw=snmp.decode(meta,values)
assert(sw.diagnostics.dynamic_macs==8,'reported high bridge ports must preserve all eight learned MACs')
for last,bp in ipairs(learned)do
 local m=string.format('02:00:00:00:00:%02x',last)
 assert(sw.fdb[m]['bp'..bp]and sw.ports['bp'..bp].mapping=='bridge_only')
end
assert(sw.diagnostics.bridge_ports==4 and sw.diagnostics.mapped_bridge_ports==0)
assert(not next(sw.fdb_vlans),'a malformed Q-FDB index must not imply a VLAN')
-- Neither low-numbered VLAN membership bits nor similarly numbered ifIndex
-- entries are evidence that bridge port 5009 is front-panel port 9.
values['1.3.6.1.2.1.17.7.1.4.3.1.1.1']='default'
values['1.3.6.1.2.1.17.7.1.4.3.1.2.1']=string.char(255,240)
values['1.3.6.1.2.1.17.7.1.4.3.1.4.1']=string.char(255,240)
values['1.3.6.1.2.1.2.2.1.2.5009']='unrelated-ifIndex'
sw=snmp.decode(meta,values)
assert(sw.bridge['5009']=='bp5009'and sw.bridge['9']=='bp9')
assert(not sw.fdb['02:00:00:00:00:01']['5009'])
assert(not next(sw.fdb_vlans))
local snapshot={at=1000,board={hostname='fixture-router'},
 links={{ifindex=1,ifname='accessNIC',address='02:00:00:00:00:01'}},
 physical='accessNIC\ti226\t0\t0\t2500\n',
 network={interface={{interface='office',device='accessNIC',l3_device='accessNIC',up=true,['ipv4-address']={{address='192.0.2.1',mask=24}}}}},
 neighbors={{dev='accessNIC',dst=meta.address,lladdr='02:00:00:00:ff:01'},
 {dev='accessNIC',dst='192.0.2.20',lladdr='02:00:00:00:00:04'},
 {dev='accessNIC',dst='192.0.2.21',lladdr='02:00:00:00:00:06'}}}
local out=evidence.enrich(snmp.merge(model.build(snapshot),{sw}),snapshot,{sw})
assert(find(out,sw.id).parent=='if:accessNIC')
local client=find(out,'client:02:00:00:00:00:04')
assert(client.info.switch_port==sw.id..':port:bp5011')
assert(client.info.switch_bridge_port=='5011'and not client.info.switch_ifindex)
assert(not client.info.logical_vlan_parent,'static VLAN 1 is not live terminal VLAN evidence')
assert(not client.info.wireless,'FDB alone must not label a terminal Wi-Fi')
-- Only explicit bridgePort -> ifIndex data resolves an interface name.
values['1.3.6.1.2.1.17.1.4.1.2.5011']=71
values['1.3.6.1.2.1.2.2.1.2.71']='Ethernet-port-A'
sw=snmp.decode(meta,values)
assert(sw.bridge['5011']=='71'and sw.fdb['02:00:00:00:00:04']['71'])
assert(sw.ports['71'].bridge_port=='5011'and sw.ports['71'].name=='Ethernet-port-A')
out=evidence.enrich(snmp.merge(model.build(snapshot),{sw}),snapshot,{sw})
client=find(out,'client:02:00:00:00:00:04')
assert(client.info.switch_ifindex=='71'and client.info.switch_bridge_port=='5011')
-- Standard Q-FDB joins still require an explicit FDB ID -> VID relation.
values['1.3.6.1.2.1.17.7.1.4.2.1.3.0.3']=900
values['1.3.6.1.2.1.17.7.1.4.2.1.4.0.3']=string.char(0)
values['1.3.6.1.2.1.17.7.1.2.2.1.2.900.2.0.0.0.0.4']=5011
values['1.3.6.1.2.1.17.7.1.2.2.1.3.900.2.0.0.0.0.4']=3
sw=snmp.decode(meta,values)
assert(sw.fdb_vlans['02:00:00:00:00:04']['3']['71'])
out=evidence.enrich(snmp.merge(model.build(snapshot),{sw}),snapshot,{sw})
client=find(out,'client:02:00:00:00:00:04')
assert(client.info.vlan==3 and client.info.logical_vlan_parent==sw.id..':vlan:3')
-- RFC 4188 bridge identifiers span 1..65535; keep invalid/static rows out.
for _,entry in ipairs({{1,true},{2048,true},{2049,true},{65535,true},{0,false},{65536,false},{-1,false},{5009.5,false}})do
 local t=snmp.parse('.1.3.6.1.2.1.17.4.3.1.2.2.0.0.0.1.1 = INTEGER: '..entry[1]..'\n.1.3.6.1.2.1.17.4.3.1.3.2.0.0.0.1.1 = INTEGER: 3\n')
 local decoded=snmp.decode(meta,t)
 assert((decoded.fdb['02:00:00:00:01:01']~=nil)==entry[2],'bridge identifier boundary '..entry[1])
end
local static=snmp.parse(raw:gsub('= INTEGER: 3\n','= INTEGER: 5\n'))
assert(snmp.decode(meta,static).diagnostics.dynamic_macs==0)
local malformedOnly=snmp.parse(body[#body-1]..'\n'..body[#body]..'\n')
assert(snmp.decode(meta,malformedOnly).diagnostics.dynamic_macs==0)
print('PASS: reported high bridge-port rows, eight retained MACs, unique switch/port attachment, explicit ifIndex mapping, conservative VLAN joins, no Wi-Fi invention, standard range and invalid/static rejection (MACs fictional; no device access)')
