const fs=require('fs'),assert=require('assert/strict');
const source=fs.readFileSync(__dirname+'/../root/www/luci-static/resources/tgeek/topology.js','utf8');
const {normalizeNodes,projectNodes,layoutNodes}=new Function(source.slice(0,source.indexOf('return baseclass.extend'))+'return {normalizeNodes,projectNodes,layoutNodes};')();
const raw=[{id:'router',kind:'router'},
{id:'if:portL',device:'portL',parent:'if:br-local',kind:'port',info:{physical:true,role:'access',carrier_role:true,port_roles:['access'],physical_ports:['portL']}},
{id:'if:portW',device:'portW',parent:'router',kind:'port',info:{physical:true,role:'uplink',carrier_role:true,port_roles:['uplink'],physical_ports:['portW']}},
{id:'if:br-local',device:'br-local',parent:'router',kind:'bridge',logical:['office'],info:{role:'access',physical_ports:['portL']}},
{id:'if:dial',device:'dial',parent:'if:portW',kind:'interface',logical:['internet'],info:{role:'uplink',physical_ports:['portW'],public_addresses:['9.9.9.9']}},
{id:'if:proxy',device:'proxy',parent:'router',kind:'tunnel',logical:['proxy'],info:{}},
{id:'if:container-bridge',device:'container-bridge',parent:'router',kind:'bridge',info:{docker_carrier:true}},
{id:'docknet',parent:'if:container-bridge',kind:'docker_network',info:{driver:'bridge'}},
{id:'container1',parent:'docknet',kind:'container',info:{}},
{id:'sw',parent:'if:br-local',kind:'switch',info:{addresses:['192.168.2.253'],local_attachments:[{local_interface:'if:portL',switch_port:'uplinkL',vlans:[1]},{local_interface:'if:portW',switch_port:'uplinkW',vlans:[2]}]}},
{id:'uplinkL',parent:'sw',kind:'switch_port',info:{}},
{id:'uplinkW',parent:'sw',kind:'switch_port',info:{}},
{id:'dataPort',parent:'sw',kind:'switch_port',info:{}},
{id:'idlePort',parent:'sw',kind:'switch_port',info:{}},
{id:'sw:vlan:1',parent:'sw',kind:'switch_vlan',info:{vlan:1}},
{id:'sw:vlan:2',parent:'sw',kind:'switch_vlan',info:{vlan:2}},
{id:'pc',parent:'dataPort',kind:'client',info:{switch_port:'dataPort',logical_vlan_parent:'sw:vlan:1',vlan:1,device_type:'computer'}},
{id:'ap',parent:'dataPort',kind:'wifi',link:'learned',info:{}},
{id:'phone',parent:'ap',kind:'client',link:'wireless',info:{ap_association:true,switch_port:'dataPort',logical_vlan_parent:'sw:vlan:1'}},
{id:'unplaced',parent:'router',kind:'group',info:{}},{id:'no-evidence',parent:'unplaced',kind:'client',info:{}}];
const nodes=normalizeNodes({nodes:raw}),snapshot=JSON.stringify(nodes),order=new Map(nodes.map((n,i)=>[n.id,i]));
const logical=layoutNodes(nodes,'',false,order,1600,false,true);
for(const id of ['if:br-local','if:dial','view:docker','if:proxy']){assert.equal(logical.map.get(id).parent,'router');assert.equal(logical.map.get(id).link,'membership','known owned interface is solid');}
assert.equal(logical.map.has('if:portW'),false,'hide the empty redundant WAN carrier in logical view');
assert.equal(logical.map.has('if:container-bridge'),false);assert.equal(logical.map.get('docknet').parent,'view:docker');assert.equal(logical.map.get('container1').parent,'docknet');
assert.equal(logical.map.get('sw:vlan:2').parent,'if:dial','observed WAN MAC + VLAN goes to WAN slice');assert.equal(logical.map.get('sw:vlan:2').info.switch_chassis,'sw');assert.equal(logical.map.get('sw:vlan:1').parent,'sw');
assert.equal(logical.map.get(logical.map.get('pc').parent).parent,'sw:vlan:1','client joins its observed VID/port');assert.equal(logical.map.get('phone').parent,'ap','AP association must override switch FDB downstream');
assert.equal(logical.map.has('idlePort'),false);assert.equal(logical.map.has('no-evidence'),false);assert.equal(logical.zones.length,1);assert.equal(logical.nodes.filter(n=>n.kind==='switch').length,1,'one shared physical chassis');
const physical=layoutNodes(nodes,'',false,order,1600,false,false);
assert.equal(physical.map.get('if:portW').parent,'router');assert.equal(physical.map.get('if:portL').parent,'router','single bridge member cannot become its own parent');assert.equal(physical.map.get('sw').parent,'if:portL');assert.equal(physical.map.get('pc').parent,'dataPort');assert.equal(physical.map.get('phone').parent,'ap');assert.equal(physical.map.has('sw:vlan:2'),false);assert.equal(physical.extraEdges.length,2);
assert.ok(physical.map.has('view:upstream:if:portW'));assert.equal(JSON.stringify(nodes),snapshot,'views cannot mutate raw samples');
for(const width of [320,480,768,1280,1920]){
 const l=layoutNodes(nodes,'',false,order,width,false,true);assert.equal(new Set(l.nodes.map(n=>n.x+':'+n.y)).size,l.nodes.length);for(const n of l.nodes)assert.ok(n.x>=64&&n.y>=33&&n.x+64<=l.width&&n.y+49<=l.height,'no card clipped');
}
assert.ok(source.includes('ResizeObserver'));assert.ok(source.includes('height:100dvh'));assert.ok(source.includes('w/layout.width'));assert.ok(source.includes('tgeek-nettop-surface'));assert.ok(source.includes('overflow:auto'));
const trunk=structuredClone(nodes);trunk.find(n=>n.id==='if:br-local').info.transport_vlans=[1];trunk.find(n=>n.id==='if:dial').info.transport_vlans=[2];trunk.find(n=>n.id==='if:dial').info.physical_ports=['portL'];trunk.find(n=>n.id==='sw').info.local_attachments=[{local_interface:'if:portL',switch_port:'uplinkL',vlans:[1,2]}];
const trunkLayout=layoutNodes(trunk,'',false,order,1600,false,true);assert.equal(trunkLayout.map.get('sw:vlan:2').parent,'if:dial','known VLAN tags disambiguate a shared physical trunk');assert.equal(trunkLayout.map.get('sw:vlan:1').parent,'sw');
console.log('PASS: source immutability, actual NIC/PPP ownership, one shared chassis with separate WAN/LAN VLAN evidence, Docker peers/endpoints, AP precedence, no unknown lane, idle port pruning, narrow/wide non-overlapping geometry and width-first viewport fit and scrolling');
