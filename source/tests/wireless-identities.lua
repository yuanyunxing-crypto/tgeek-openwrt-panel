local root=arg[1]or 'root/usr/share/tgeek-panel/'
local w=dofile(root..'topology-wireless.lua');local ap=dofile(root..'topology-ap.lua')
local function get(o,id)for _,n in ipairs(o.nodes)do if n.id==id then return n end end end
local function base()
 return {sampled_at=1000,capabilities={},counts={},nodes={{id='router',kind='router',info={}},{id='port',parent='router',kind='switch_port',info={}},{id='shared',parent='port',kind='group',info={shared_downstream=true}},
 {id='a',parent='shared',kind='client',link='learned',info={mac='02:00:00:00:00:01',switch_port='port'}},
 {id='b',parent='shared',kind='client',link='learned',info={mac='02:00:00:00:00:02',switch_port='port'}},
 {id='c',parent='shared',kind='client',link='learned',info={mac='02:00:00:00:00:03',switch_port='port'}}}}
end
local function snapshot(rows,at)return {at=at or 1000,source='fixture current table',valid=true,nodes={},clients=rows}end
local s=snapshot({{mac='02:00:00:00:00:01',wireless=true},{mac='02:00:00:00:00:02',wireless=false}})
local o=w.merge(base(),{s});assert(get(o,'a').info.connection_medium=='wireless'and get(o,'a').link=='wireless'and get(o,'a').info.medium_ap_pending)
assert(get(o,'b').info.connection_medium=='wired'and get(o,'b').parent=='port')
assert(get(o,'c').info.connection_medium=='unknown','absence from wireless table is not wired evidence')
assert(o.counts.medium_wireless==1 and o.counts.medium_wired==1 and o.counts.medium_unknown==1)
assert(not get(o,'a').info.ap_association,'wireless identity does not pretend to identify a particular AP')
o=w.merge(base(),{s,snapshot({{mac='02:00:00:00:00:01',wireless=false}})});assert(get(o,'a').info.connection_medium=='wireless'and get(o,'a').info.medium_secondary_wired,'current AP association outranks a secondary bridge/FDB wired observation')
o=w.merge(base(),{snapshot({{mac='02:00:00:00:00:01',wireless=true}},800)});assert(get(o,'a').info.connection_medium=='unknown')
o=base();o.nodes[#o.nodes+1]={id='ap',parent='router',kind='wifi',link='wireless',info={mac='02:00:00:00:aa:01',backhaul=true}}
s=snapshot({{mac='02:00:00:00:00:01',wireless=false,parent='node'}});s.nodes={{id='node',mac='02:00:00:00:aa:01',online=true}}
o=w.merge(o,{s});assert(get(o,'a').parent=='group:wired:ap'and get(o,'group:wired:ap').parent=='ap'and get(o,'a').info.connection_medium=='wired'and get(o,'a').info.wireless_path=='backhaul')
o=base()
o.nodes[#o.nodes+1]={id='if:lan1',parent='router',kind='port',info={}}
local localClient=get(o,'b');localClient.info.switch_port=nil;localClient.info.local_port='lan1'
o=w.merge(o,{snapshot({{mac=localClient.info.mac,wireless=false}})})
assert(localClient.parent=='if:lan1' and localClient.info.connection_medium=='wired')
o=base();o.nodes[#o.nodes+1]={id='self-port',kind='port',parent='router',info={mac='02:00:00:00:ff:01'}};o=w.merge(o,{snapshot({{mac='02:00:00:00:ff:01',wireless=false}})});assert(not get(o,'client:02:00:00:00:ff:01'),'do not clone router interfaces as terminals')
o=base()
local managedAP=get(o,'a')
o.nodes[#o.nodes+1]={id='lan',parent='router',device='lan',kind='port',info={role='access',addresses={'192.0.2.1/24'}}}
o.nodes[#o.nodes+1]={id='sw',parent='lan',kind='switch',info={}}
get(o,'port').parent='sw'
local mesh=snapshot({})
mesh.nodes={
 {id='main',mac='02:00:00:00:aa:01',name='main',online=true,addresses={'192.0.2.2'}},
 {id='child',mac=managedAP.info.mac,name='child',online=true,parent='main',wireless=false}}
mesh.clients={{mac=get(o,'b').info.mac,parent='child',wireless=true,source=mesh.source},{mac=get(o,'c').info.mac,parent='child',wireless=false,source=mesh.source}}
get(o,'c').info.switch_port=nil
o=ap.merge(o,{mesh},function()return true end)
o=w.merge(o,{mesh})
assert(managedAP.kind=='wifi' and managedAP.parent=='port')
assert(get(o,'b').parent==managedAP.id and get(o,'b').link=='wireless')
assert(get(o,'c').parent=='group:wired:sw' and get(o,'group:wired:sw').parent=='sw')
o=base()
local unplaced=get(o,'a');unplaced.parent='router';unplaced.info.switch_port=nil;unplaced.info.addresses={'192.0.2.10'}
o.nodes[#o.nodes+1]={id='lan',parent='router',kind='port',info={role='access',addresses={'192.0.2.1/24'}}}
local observed=snapshot({{mac=unplaced.info.mac,wireless=false}})
local contains=function(prefix,address)return prefix=='192.0.2.1/24' and address=='192.0.2.10' end
o=w.merge(o,{observed},nil,contains)
assert(unplaced.parent=='group:wired:lan' and get(o,unplaced.parent).parent=='lan')
unplaced.parent='router'
o.nodes[#o.nodes+1]={id='lan2',parent='router',kind='port',info={role='access',addresses={'192.0.2.1/24'}}}
o=w.merge(o,{observed},nil,contains)
assert(unplaced.parent=='router','ambiguous LAN remains unplaced')
local links=ap.linksys({result='OK',output={devices={{deviceID='station',friendlyName='station',connections={{macAddress='02:00:00:00:00:01',parentDeviceID='unavailable-node'}},knownInterfaces={{macAddress='02:00:00:00:00:01',interfaceType='Wireless'}}},{deviceID='offline',connections={},knownInterfaces={{macAddress='02:00:00:00:00:02',interfaceType='Wireless'}}}}}},{},1000)
assert(#links.nodes==0 and #links.clients==1 and links.valid,'Linksys medium survives an absent Mesh-node record; historical interface list alone is excluded')
local malformedLinksys=ap.linksys({result='OK',output={}}, {},1000)
assert(not malformedLinksys.valid,'an OK envelope without a devices table is not a valid current snapshot')
local emptyLinksys=ap.linksys({result='OK',output={devices={}}}, {},1000)
assert(emptyLinksys.valid and #emptyLinksys.clients==0,'a structurally valid empty current table is valid, but creates no terminal associations')
local asus=ap.asus({}, {get_allclientlist={['02:00:00:00:aa:01']={['5G']={['02:00:00:00:00:01']={isOnline='1'}}}}},1000,{get_clientlist={['02:00:00:00:00:02']={mac='02:00:00:00:00:02',isOnline='1',isWL='0'},['02:00:00:00:00:03']={mac='02:00:00:00:00:03',isOnline='0',isWL='2'}}})
assert(asus.valid and #asus.clients==2,'ASUS current medium survives missing AiMesh identities; offline clients excluded')
o=w.merge(base(),{asus});assert(get(o,'a').info.connection_medium=='wireless'and get(o,'b').info.connection_medium=='wired'and get(o,'c').info.connection_medium=='unknown')
local h=w.h3c('.1.3.6.1.4.1.25506.2.75.3.1.1.1.5.2.0.0.0.0.1 = Unsigned32: 0\n.1.3.6.1.4.1.25506.2.75.3.1.1.1.5.255.0.0.0.0.1 = Unsigned32: 3\n',1000)
assert(h.valid and #h.clients==1 and h.clients[1].mac=='02:00:00:00:00:01')
local r=w.cli('STA MAC        IPV4 Address   AP     Wlan Vlan Status\n0200.0000.0001 10.99.0.2 ap-A 1 23 Run\n0200.0000.0002 10.99.0.3 ap-A 1 23 Offline\n',1000,'ruijie');assert(r.valid and #r.clients==1)
h=w.cli('MAC Address BSSID AID State PS Mode\n0200-0000-0001 0200-0000-aa01 1 Running Active\n0200-0000-0002 0200-0000-aa01 2 Offline Active\n',1000,'h3c');assert(h.valid and #h.clients==1)
local brief=w.cli('MAC address   Username   AP name  RID  IP address     VLAN\n0200-0000-0001  N/A ap-1 2 10.99.0.2 23\n',1000,'h3c')
assert(brief.valid and #brief.clients==1 and not brief.clients[1].parent)
local omada=w.omada({errorCode=0,result={data={{mac='02-00-00-00-00-01',wireless=true,apMac='02-00-00-00-aa-01'}}}},1000)
o=base();o.nodes[#o.nodes+1]={id='ap',parent='port',kind='network_device',info={mac='02:00:00:00:aa:01'}}
o=ap.merge(o,{omada});o=w.merge(o,{omada})
assert(get(o,'a').parent=='ap' and get(o,'ap').parent=='port' and get(o,'a').link=='wireless')
assert(not w.omada({errorCode=0,result={data={unexpected=true}}},1000))
assert(not w.cli('login failed\n0200.0000.0001\n',1000,'ruijie').valid)
print('PASS: wireless/wired/unknown identity independent of AP location, conflicts/expiry, current Linksys/ASUS records without parents, H3C association OID, bounded Ruijie/H3C current rows, Mesh backhaul separate from terminal medium, and no router-MAC clones')
