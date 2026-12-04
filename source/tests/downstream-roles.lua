-- Actual model/LLDP/FDB merge, synthetic identifiers only.
local root=arg[1]or 'root/usr/share/tgeek-panel/'
local model=dofile(root..'topology-model.lua');local snmp=dofile(root..'topology-snmp.lua');local down=dofile(root..'topology-downstream.lua')
local function get(o,id)for _,n in ipairs(o.nodes)do if n.id==id then return n end end end
local function fixture(role)
 local o={nodes={{id='router',info={}},{id='port',parent='router',kind='switch_port',info={}},{id='group',parent='port',kind='group',info={shared_downstream=true}},
 {id='ap',parent='port',kind=role=='wlan'and 'wifi'or 'network_device',link='lldp',info={mac='02:00:00:00:aa:01',forwarding_capabilities={[role or 'unknown']=true}}},
 {id='mgmt',parent='group',kind='client',link='learned',info={mac='02:00:00:00:aa:01',switch_port='port',addresses={'192.0.2.73'}}},
 {id='station',parent='group',kind='client',link='learned',info={mac='02:00:00:00:bb:01',switch_port='port',shared_downstream_id='group'}},
 {id='associated',parent='actual-ap',kind='client',link='wireless',info={mac='02:00:00:00:bb:02',switch_port='port',ap_association=true}},
 {id='vm',parent='actual-bridge',kind='client',link='learned',info={mac='02:00:00:00:bb:03',switch_port='port',pve_vm=true}}},capabilities={},counts={}}
 return o
end
for _,role in ipairs({'wlan','bridge'})do
 local o=down.merge(fixture(role));assert(not get(o,'mgmt'));assert(get(o,'ap').info.addresses[1]=='192.0.2.73')
 assert(get(o,'station').parent=='ap'and get(o,'station').info.forwarding_parent=='ap'and get(o,'station').link=='learned')
 assert(not get(o,'station').info.ap_association and not get(o,'station').info.shared_downstream_id,'FDB downstream is not a Wi-Fi association')
 assert(get(o,'associated').parent=='actual-ap'and get(o,'vm').parent=='actual-bridge','association and PVE identity outrank shared-port relationships')
 o=down.merge(o);assert(o.counts.forwarding_clients==1,'repeat normalization is stable')
end
local o=fixture();down.merge(o);assert(get(o,'station').parent=='group','same-port MACs alone cannot identify a particular forwarding device')
o=fixture('wlan');o.nodes[#o.nodes+1]={id='second-ap',parent='port',kind='wifi',link='lldp',info={mac='02:00:00:00:aa:02',forwarding_capabilities={wlan=true}}};down.merge(o);assert(get(o,'station').parent=='group'and get(o,'station').info.forwarding_candidates==2)
o=fixture('wlan');get(o,'mgmt').info.switch_port='other-port';down.merge(o);assert(get(o,'mgmt'),'different ports must not merge only by a shared MAC')
o=fixture('wlan');get(o,'ap').info.forwarding_capabilities={};get(o,'ap').info.ap_source='current vendor snapshot';get(o,'ap').info.switch_port='port';get(o,'ap').parent='group';down.merge(o);assert(get(o,'ap').parent=='port'and get(o,'station').parent=='ap')
local base='1.0.8802.1.1.2.1.4.1.1.';local idx='0.1.1';local t={['1.3.6.1.2.1.1.5.0']='fixture-switch',['1.3.6.1.2.1.2.2.1.2.20']='fixture-port',['1.0.8802.1.1.2.1.3.7.1.3.1']='fixture-port',[base..'4.'..idx]=4,[base..'5.'..idx]='02:00:00:00:aa:01',[base..'11.'..idx]=string.char(48),[base..'12.'..idx]=string.char(16)}
local s=snmp.decode({address='192.0.2.250'},t);assert(s.neighbors[1].forwarding_capabilities.wlan and not s.neighbors[1].forwarding_capabilities.bridge)
t[base..'12.'..idx]=string.char(0);s=snmp.decode({address='192.0.2.250'},t);assert(not s.neighbors[1].forwarding_capabilities.wlan,'supported-but-disabled AP capability is not enabled')
local input={at=1000,links={{ifname='fabric'}},lldp={lldp={interface={fabric={chassis={fixture={id={value='02:00:00:00:aa:01'},capability={{type='Wlan',enabled='on'},{type='Bridge',enabled='off'}}}}}}}}}
o=model.build(input);local ap=get(o,'lldp:fabric:02:00:00:00:aa:01');assert(ap.kind=='wifi'and ap.info.forwarding_capabilities.wlan and not ap.info.forwarding_capabilities.bridge)
print('PASS: standard enabled LLDP roles, exact management MAC plus port de-duplication, port-to-forwarder-to-client hierarchy, multiple-anchor/unknown/port-conflict guards, AP/PVE precedence; no fixed IP, brand or Wi-Fi inference from FDB')
