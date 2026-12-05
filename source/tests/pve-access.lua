local root=arg[1]or 'root/usr/share/tgeek-panel/'
local model=dofile(root..'topology-model.lua');local net=dofile(root..'topology-networks.lua');local ev=dofile(root..'topology-evidence.lua');local pve=dofile(root..'topology-pve.lua');local access=dofile(root..'topology-access.lua')
local function get(o,id)for _,n in ipairs(o.nodes)do if n.id==id then return n end end end
local function build()
 local s={at=1000,board={hostname='router-guest'},physical='gA\tvirtio_net\t0\t0\t10000\ngB\tvirtio_net\t0\t0\t10000\n',links={{ifname='gA',address='02:00:00:00:00:01'},{ifname='gB',address='02:00:00:00:00:02'}},network={interface={{interface='office',device='gA',l3_device='gA',up=true,['ipv4-address']={{address='192.0.2.1',mask=24}}}}},leases='0 02:00:00:00:00:20 192.0.2.20 guest-system *\n0 02:00:00:00:00:30 192.0.2.30 unknown-client *\n',neighbors={}}
 return ev.enrich(net.merge(model.build(s),{}),s,{})
end
local function host()
 return {schema=1,available=true,config_fresh=true,at=995,config_at=990,host='fixture-host',interfaces={{name='fabricA',kind='bridge',up=true,members={'portA','tap101i0','tap202i0'}},{name='fabricB',kind='bridge',up=true,members={'portB','tap101i1'}},{name='portA',physical=true,up=true,master='fabricA'},{name='portB',physical=true,up=true,master='fabricB'}},guests={{vmid=101,type='qemu',name='router-guest',nics={{net='net0',mac='02:00:00:00:00:01',bridge='fabricA',attached=true},{net='net1',mac='02:00:00:00:00:02',bridge='fabricB',attached=true}}},{vmid=202,type='qemu',name='guest-system',nics={{net='net0',mac='02:00:00:00:00:20',bridge='fabricA',attached=true,vlan=23}}},{vmid=303,type='lxc',name='container-system',nics={{net='net0',mac='02:00:00:00:00:21',bridge='fabricA',attached=false}}}}}
end
local o=build();assert(get(o,'if:gA').info.physical==false and get(o,'if:gA').info.nic_virtual and #get(o,'if:gA').info.physical_ports==0)
assert(get(o,'if:gA').info.virtual_ports[1]=='gA')
o=pve.merge(o,host());assert(o.capabilities.pve_topology and get(o,'router').kind=='hypervisor')
assert(get(o,'pve:vm:qemu:101').kind=='vm_router'and get(o,'if:gA').parent=='pve:vm:qemu:101')
assert(get(o,'pve:if:portA').parent=='pve:if:fabricA')
assert(not get(o,'client:02:00:00:00:00:20')and get(o,'pve:vm:qemu:202').parent=='pve:if:fabricA')
assert(#o.attachment_edges==3,'two router NICs and one observed guest NIC, no inactive attachment')
assert(get(o,'pve:vm:qemu:202:net0').info.vlan==23)
assert(get(o,'pve:vm:lxc:303').state=='unknown')
for _,n in ipairs(o.nodes)do assert(not n.info.uuid,'VM identities must not be exposed in graph metadata')end
for _,mode in ipairs({'stale','ambiguous','foreign'})do
 local h=host();if mode=='stale'then h.at=500 elseif mode=='ambiguous'then h.guests[2].nics[1].mac='02:00:00:00:00:01'else for _,g in ipairs(h.guests)do for _,n in ipairs(g.nics)do n.mac='02:00:00:00:ff:ff'end end end
 local v=pve.merge(build(),h);assert(not v.capabilities.pve_topology and get(v,'router').kind=='router',mode)
end
local h=host();h.guests[1].nics={};h.guests[1].uuid='12345678-1234-1234-1234-123456789abc'
o=pve.merge(build(),h,h.guests[1].uuid);assert(o.capabilities.pve_topology,'all-PCI guest may be identified by unique VM UUID without inventing vmbr attachments')
assert(#o.attachment_edges==1)
-- Display fallback is below actual FDB/AP/PVE evidence, and requires one switch.
local function switches(o,count)
 for i=1,count do o.nodes[#o.nodes+1]={id='switch:'..i,parent='if:gA',kind='switch',state='sampled',info={management_access='if:gA',addresses={'192.0.2.'..(250+i)}}}end
 return o
end
o=access.merge(switches(build(),1),ev.contains);local c=get(o,'client:02:00:00:00:00:30');assert(c.parent=='switch:1'and c.link=='subnet'and c.info.attachment_pending and not c.info.switch_port)
o=access.merge(switches(build(),2),ev.contains);assert(get(o,c.id).parent~='switch:1'and get(o,c.id).info.display_switch_candidates==2)
o=switches(build(),1);get(o,c.id).info.ap_association=true;get(o,c.id).parent='observed-ap';o=access.merge(o,ev.contains);assert(get(o,c.id).parent=='observed-ap')
o=switches(build(),1);get(o,c.id).info.switch_port='actual-port';get(o,c.id).link='learned';get(o,c.id).parent='actual-port';o=access.merge(o,ev.contains);assert(get(o,c.id).parent=='actual-port')
o=pve.merge(switches(build(),1),host());o=access.merge(o,ev.contains);assert(get(o,'pve:vm:qemu:202').parent=='pve:if:fabricA','same-host VM is never put under the external switch by IP fallback')
print('PASS: actual Lua PVE bridge/VM/LXC/current-NIC joins, virtual vs physical NICs, identity/staleness/conflict guards, duplicate removal, inactive links, UUID-only guest, and unique-switch display fallback below real evidence; synthetic data only')
local h=host();h.at=4600;h.config_at=4595;h.received_at=1000
o=pve.merge(build(),h);assert(o.capabilities.pve_topology and o.pve.state=='matched'and o.pve.clock_offset==3600,'fresh local receipt and host-relative config age tolerate different clocks')
h.config_at=4400;o=pve.merge(build(),h);assert(not o.capabilities.pve_topology and o.pve.state=='stale','fresh HTTP response must not hide an old config snapshot')
h=host();h.received_at=800;o=pve.merge(build(),h);assert(not o.capabilities.pve_topology and o.pve.state=='stale','an old local receipt is not fresh')
o=pve.merge(build(),nil);assert(o.pve.state=='not_connected'and not o.capabilities.pve_topology)
o=pve.merge(build(),{available=false,reason_code='invalid_auth'});assert(o.pve.state=='unavailable'and o.pve.reason:find('认证'))
h=host();h.guests[1].nics[1].mac='02:00:00:00:ff:01';h.guests[1].nics[2].mac='02:00:00:00:ff:02';o=pve.merge(build(),h);assert(o.pve.state=='identity_pending'and o.pve.guests==3)
h=host();h.guests[1].nics={};h.guests[1].uuid='00000000-0000-0000-0000-000000000000';o=pve.merge(build(),h,h.guests[1].uuid);assert(not o.capabilities.pve_topology,'a zero-filled firmware identity cannot prove same-host ownership')
print('PASS: explicit PVE diagnostics for disconnected reader, missing auth, identity mismatch, local receipt expiry, and host-relative config freshness despite clock skew')
local management=host()
management.reader_address='192.0.2.40'
management.interfaces[1].addresses={'192.0.2.40/24'}
o=pve.merge(build(),management,nil,ev.contains)
assert(get(o,'router').info.management_address=='192.0.2.40')
assert(get(o,'router').info.management_device=='fabricA')
assert(#o.attachment_edges==3)
management.reader_address='192.0.2.41'
o=pve.merge(build(),management,nil,ev.contains)
assert(get(o,'router').info.reader_address=='192.0.2.41')
assert(not get(o,'router').info.management_address,'an address in the same network proves no ownership')
management.reader_address='192.0.2.40'
management.interfaces[1].mac='02:00:00:00:00:40'
o=pve.merge(build(),management,nil,ev.contains)
local function fixture(mac,ip,state,lease,extra)
 local info=extra or {};info.mac='02:00:00:00:00:'..mac;info.addresses={ip};info.lease_until=lease
 o.nodes[#o.nodes+1]={id='fixture:'..mac,parent='if:gA',kind='client',state=state,info=info}
end
fixture('40','192.0.2.40','recent',0)
fixture('41','192.0.2.40','recent',nil)
fixture('42','192.0.2.42','unknown',nil)
fixture('43','192.0.2.43','unknown',999)
fixture('44','192.0.2.44','unknown',1001)
fixture('45','192.0.2.45','unknown',nil,{medium_at=998})
access.finalizeClients(o,ev.contains)
assert(not get(o,'fixture:40'),'verified PVE management endpoint is merged')
assert(get(o,'fixture:41'),'a different MAC on the same IP is kept')
assert(not get(o,'fixture:42')and not get(o,'fixture:43'),'unconfirmed terminal with no valid lease is pruned')
assert(get(o,'fixture:44').state=='lease_only'and get(o,'fixture:44').parent=='if:gA')
assert(get(o,'fixture:45') and get(o,'fixture:45').state~='lease_only','fresh wireless observation keeps a terminal')
local leased='client:02:00:00:00:00:30'
o=access.finalizeClients(build(),ev.contains)
assert(get(o,leased).state=='lease_only')
assert(get(o,get(o,leased).parent).parent=='if:gA','lease stays below its uniquely matched LAN')
o=access.finalizeClients(access.merge(switches(build(),1),ev.contains),ev.contains)
assert(get(o,leased).state=='lease_only'and get(o,leased).parent=='switch:1','known LAN switch aggregation survives lease-only filtering')
