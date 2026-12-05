local path=arg[1]or 'root/usr/share/tgeek-panel/'
local model=dofile(path..'topology-model.lua');local snmp=dofile(path..'topology-snmp.lua')
local function node(o,id)for _,n in ipairs(o.nodes)do if n.id==id then return n end end end
local function snapshot()
 return {at=1000,board={hostname='test-router'},links={{ifindex=1,ifname='br-lan',address='02:00:00:00:00:01',linkinfo={info_kind='bridge'}},{ifindex=2,ifname='eth0',master='br-lan',address='02:00:00:00:00:02'}},network={interface={{interface='lan',device='br-lan',l3_device='br-lan',up=true}}},neighbors={{dev='br-lan',dst='192.168.1.2',lladdr='02:00:00:00:01:01',state={'REACHABLE'}}},leases='2000 02:00:00:00:01:01 192.168.1.2 laptop *\n900 02:00:00:00:01:02 192.168.1.3 expired *',fdb={{mac='02:00:00:00:01:01',dev='eth0',master='br-lan',state='reachable'}}}
end
local o=model.build(snapshot());assert(node(o,'if:eth0').parent=='if:br-lan');assert(o.counts.clients==1);local c=node(o,'client:02:00:00:00:01:01');assert(c.link=='learned'and c.state=='recent')
local s=snapshot();s.neighbors={{dev='br-lan',dst='bad',lladdr='02:00:00:00:01:02'},{dev='br-lan',dst='1.2.3.4',lladdr='02:00:00:00:01:03',state={'FAILED'}}};assert(model.build(s).counts.clients==1,'invalid neighbors must not create ghost clients')
s=snapshot();s.wifi={{device='wlan0',data={clients={['02:00:00:00:01:01']={assoc=true,authorized=true}}}}};assert(node(model.build(s),'client:02:00:00:00:01:01').link=='wireless')
assert(model.build({links={false,{},'bad'},network={interface={false}},neighbors={false}}).counts.clients==0)
local p=snmp.parse('.1.2.3 = Hex-STRING: 61 62\n 63 64\n.1.2.4 = INTEGER: up(1)\n.1.2.5 = STRING: "hello"\n.1.2.6 = No Such Object available\n')
assert(p['1.2.3']=='abcd'and p['1.2.4']==1 and p['1.2.5']=='hello'and not p['1.2.6'])
local t={['1.3.6.1.2.1.1.5.0']='core',['1.3.6.1.2.1.17.1.1.0']='\2\0\0\0\2\1',['1.3.6.1.2.1.2.2.1.2.101']='port1',['1.3.6.1.2.1.2.2.1.8.101']=1,['1.3.6.1.2.1.17.1.4.1.2.7']=101,['1.0.8802.1.1.2.1.3.7.1.3.7']='port1',['1.0.8802.1.1.2.1.4.1.1.4.0.7.1']=4,['1.0.8802.1.1.2.1.4.1.1.5.0.7.1']='\2\0\0\0\0\2',['1.0.8802.1.1.2.1.4.1.1.9.0.7.1']='router',['1.3.6.1.2.1.17.7.1.2.2.1.2.50.2.0.0.0.1.1']=7,['1.3.6.1.2.1.17.7.1.2.2.1.3.50.2.0.0.0.1.1']=3}
local sw=snmp.decode({address='192.168.1.10',label='core'},t);assert(sw.neighbors[1].port=='101','LLDP local number is bridge port, not ifIndex');assert(sw.fdb['02:00:00:00:01:01']['101'],'FDB ID must not be confused with VLAN or ifIndex')
o=snmp.merge(model.build(snapshot()),{sw});assert(node(o,sw.id).parent=='if:eth0'and node(o,sw.id).link=='lldp');assert(node(o,'client:02:00:00:00:01:01').parent:match('^group:br%-lan:'),'never assign client to known router uplink')
-- No LLDP proof: switch stays in unknown-uplink group, not a direct cable.
sw.neighbors={};o=snmp.merge(model.build(snapshot()),{sw});assert(node(o,sw.id).parent=='group:switch-unplaced');assert(node(o,'client:02:00:00:00:01:01').link=='learned');assert(node(o,'client:02:00:00:00:01:01').parent:match('^group:switch:'))
local other=snmp.decode({address='192.168.1.11',label='other'},t);other.neighbors={};o=snmp.merge(model.build(snapshot()),{sw,other});assert(node(o,'client:02:00:00:00:01:01').info.switch_candidates==2,'incomparable switches remain ambiguous')
-- Deep coherent LLDP path may resolve an endpoint; upstream is excluded.
sw.neighbors={{port='101',mac=other.mac}};other.mac='02:00:00:00:02:02';sw.neighbors[1].mac=other.mac
s=snapshot();s.lldp={lldp={interface={eth0={chassis={core={id={value=sw.mac}}},port={id={value='port2'}}}}}}
o=snmp.merge(model.build(s),{sw,other});assert(node(o,other.id).parent==sw.id..':port:101');assert(node(o,'client:02:00:00:00:01:01').parent:find(other.id,1,true))
-- Infer access network only with both an observed management neighbor and
-- one dynamic learned router MAC; a management address alone is insufficient.
local inferred=snmp.decode({address='192.168.1.10',label='core'},t);inferred.neighbors={}
inferred.ports['202']={index='202',name='port2',status=1};inferred.fdb['02:00:00:00:01:01']={['202']=true};inferred.fdb['02:00:00:00:00:02']={['101']=true}
local ms=snapshot();ms.neighbors[#ms.neighbors+1]={dev='br-lan',dst='192.168.1.10',lladdr='02:00:00:00:02:01',state={'REACHABLE'}}
o=snmp.merge(model.build(ms),{inferred});assert(node(o,inferred.id).parent=='if:br-lan');assert(node(o,inferred.id).link=='learned');assert(node(o,inferred.id).info.uplink_port=='101');assert(not node(o,'client:02:00:00:00:02:01'),'management target must not appear twice');assert(o.counts.clients==1);assert(node(o,'client:02:00:00:00:01:01').parent:find(':port:202:',1,true))
local same=snmp.decode({address='192.168.1.11',label='other'},t);same.neighbors={};same.fdb['02:00:00:00:00:02']={['101']=true}
ms.neighbors[#ms.neighbors+1]={dev='br-lan',dst='192.168.1.11',lladdr='02:00:00:00:02:02',state={'REACHABLE'}}
o=snmp.merge(model.build(ms),{inferred,same});assert(node(o,inferred.id).parent=='group:switch-unplaced');assert(node(o,same.id).parent=='group:switch-unplaced','two switches must not be guessed as parallel/direct or ordered')
local broken={address='192.168.1.10',label='core',name='',description='',ports={},fdb={},neighbors={},available=false}
o=snmp.merge(model.build(ms),{broken});assert(node(o,broken.id).state=='unavailable');assert(node(o,broken.id).parent=='group:switch-unplaced','neighbor alone never proves uplink')
for i=1,300 do s.links[#s.links+1]={ifname='eth'..i,ifindex=i+3}end
o=model.build(s);assert(#o.nodes<=192 and o.partial)
print('PASS: topology local membership, DHCP expiry, invalid inputs, wireless, LLDP mapping, FDB ambiguity, switch uplinks, deep branch and limits')

local access=dofile(path..'topology-access.lua')
local evidence=dofile(path..'topology-evidence.lua')
local stat=snapshot()
stat.neighbors={};stat.leases='';stat.static_hosts={camera={ip='192.0.2.9',mac={'02:11:22:33:44:55'},name='Camera'}}
local result=access.finalizeClients(model.build(stat),evidence.contains)
local camera=assert(node(result,'client:02:11:22:33:44:55'))
assert(camera.state=='static_only' and camera.info.addresses[1]=='192.0.2.9' and camera.link~='wireless')
stat.neighbors={{dev='br-lan',dst='192.0.2.19',lladdr='02:11:22:33:44:55',state={'REACHABLE'}}}
camera=assert(node(access.finalizeClients(model.build(stat),evidence.contains),'client:02:11:22:33:44:55'))
assert(camera.state=='recent'and camera.info.addresses[1]=='192.0.2.19')
