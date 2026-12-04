local path=arg[1]or 'root/usr/share/tgeek-panel/'
local model=dofile(path..'topology-model.lua');local snmp=dofile(path..'topology-snmp.lua');local evidence=dofile(path..'topology-evidence.lua')
local function find(o,id)for _,n in ipairs(o.nodes)do if n.id==id then return n end end end
local function snapshot()
 return {at=1000,board={hostname='router'},links={{ifindex=1,ifname='lanDev',address='02:00:00:00:00:01'}},network={interface={{interface='office',device='lanDev',l3_device='lanDev',up=true,['ipv4-address']={{address='192.168.5.1',mask=24}}}}},neighbors={{dev='lanDev',dst='192.168.5.253',lladdr='02:00:00:00:ff:01'},{dev='lanDev',dst='192.168.5.10',lladdr='02:00:00:00:01:01'},{dev='lanDev',dst='192.168.5.11',lladdr='02:00:00:00:01:02'}}}
end
local function tableData(vlans)
 local t={['1.3.6.1.2.1.1.5.0']='switch-test',['1.3.6.1.2.1.17.4.3.1.2.2.0.0.0.0.1']=1,['1.3.6.1.2.1.17.4.3.1.3.2.0.0.0.0.1']=3}
 for _,last in ipairs({1,2})do t['1.3.6.1.2.1.17.4.3.1.2.2.0.0.0.1.'..last]=7;t['1.3.6.1.2.1.17.4.3.1.3.2.0.0.0.1.'..last]=3 end
 if vlans then
  t['1.3.6.1.2.1.17.7.1.4.3.1.1.1']='default';t['1.3.6.1.2.1.17.7.1.4.3.1.2.1']=string.char(0x82);t['1.3.6.1.2.1.17.7.1.4.3.1.4.1']=string.char(0x82)
 end
 return t
end
local t=tableData(true);local sw=snmp.decode({address='192.168.5.253',label='core'},t)
assert(sw.bridge['7']=='bp7'and sw.ports.bp7.mapping=='bridge_only'and not sw.vlans['1'].ports[2].ifindex)
assert(sw.fdb['02:00:00:00:01:01'].bp7 and sw.diagnostics.mapped_bridge_ports==0)
local s=snapshot();local o=snmp.merge(model.build(s),{sw});o=evidence.enrich(o,s,{sw});local client=find(o,'client:02:00:00:00:01:01')
assert(find(o,sw.id).parent=='if:lanDev'and client.info.switch_port==sw.id..':port:bp7')
assert(not client.info.switch_ifindex and client.info.switch_bridge_port=='7'and not client.info.logical_vlan_parent,'static VLAN/PVID is not live MAC VLAN proof')
local group=find(o,client.info.shared_downstream_id);assert(group and group.info.shared_downstream and group.info.learned_clients==2 and group.link=='inference')
assert(not find(o,sw.id..':port:bp7').info.ifindex,'bridge number must not be fabricated as ifIndex')
-- The same port grouping works without any VLAN configuration.
sw=snmp.decode({address='192.168.5.253',label='plain'},tableData(false));o=snmp.merge(model.build(s),{sw});assert(find(o,'client:02:00:00:00:01:01').info.switch_port==sw.id..':port:bp7')
-- Q-FDB ID 500 maps explicitly to VID 1; physical ifIndex remains unavailable.
t=tableData(true);t['1.3.6.1.2.1.17.7.1.4.2.1.3.0.1']=500;t['1.3.6.1.2.1.17.7.1.4.2.1.4.0.1']=string.char(0x82)
t['1.3.6.1.2.1.17.7.1.2.2.1.2.500.2.0.0.0.1.1']=7;t['1.3.6.1.2.1.17.7.1.2.2.1.3.500.2.0.0.0.1.1']=3
sw=snmp.decode({address='192.168.5.253',label='core'},t);o=evidence.enrich(snmp.merge(model.build(s),{sw}),s,{sw});client=find(o,'client:02:00:00:00:01:01');assert(client.info.vlan==1 and client.info.logical_vlan_parent==sw.id..':vlan:1'and not client.info.switch_ifindex)
-- A real map must use its ifIndex/name, never the bridge number.
t['1.3.6.1.2.1.17.1.4.1.2.7']=202;t['1.3.6.1.2.1.2.2.1.2.202']='GigabitEthernet 0/8'
sw=snmp.decode({address='192.168.5.253',label='core'},t);assert(sw.bridge['7']=='202'and sw.fdb['02:00:00:00:01:01']['202']and sw.vlans['1'].ports[2].ifindex=='202')
s=snapshot();s.physical='lanDev\ti226\t100\t200\t2500\n';o=evidence.enrich(model.build(s),s,{})
local candidate=find(o,'group:shared:if:lanDev');assert(candidate and candidate.info.shared_downstream and candidate.link=='inference');assert(find(o,'client:02:00:00:00:01:01').parent==candidate.id)
for _,n in ipairs(o.nodes)do assert(n.kind~='switch','no fabricated vendor/model device')end
print('PASS: real switch decoding: missing bridge/ifIndex maps retain logical bridge ports and dynamic MACs; static VLAN is not guessed, Q-FDB IDs map to VID explicitly, no-VLAN works, local/remote shared L2 stays inference, real physical maps win')
