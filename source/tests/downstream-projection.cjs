// Projection must retain backend forwarding evidence and deep PVE/switch/AP trees.
const assert=require('node:assert/strict'),fs=require('node:fs');
const source=fs.readFileSync('root/www/luci-static/resources/tgeek/topology.js','utf8');
const {normalizeNodes,layoutNodes}=new Function(source.slice(0,source.indexOf('return baseclass.extend'))+'return {normalizeNodes,layoutNodes};')();
const raw=[{id:'router',kind:'router'},...Array.from({length:12},(_,i)=>({id:'level'+i,parent:i?'level'+(i-1):'router',kind:i===10?'wifi':'switch',info:{}})),{id:'port',parent:'level11',kind:'switch_port',info:{}},{id:'ap',parent:'port',kind:'wifi',link:'lldp',info:{mac:'02:00:00:00:aa:01',addresses:['192.0.2.73'],forwarding_capabilities:{wlan:true}}},{id:'station',parent:'ap',kind:'client',link:'learned',info:{switch_port:'port',logical_vlan_parent:'vlan',forwarding_parent:'ap',connection_medium:'unresolved'}},{id:'vlan',parent:'level11',kind:'switch_vlan',info:{}}];
for(const logical of [true,false]){
 const nodes=normalizeNodes({nodes:raw}),l=layoutNodes(nodes,'',false,new Map(),1400,false,logical);
 assert.equal(l.map.get('station').parent,'ap');assert.ok(l.map.get('station').y>l.map.get('ap').y&&l.map.get('ap').y>l.map.get('port').y);
 assert.equal(l.map.get('level11').parent,'level10','deep valid hierarchy is not flattened at eight levels');
 assert.ok(!l.map.get('station').info.ap_association,'port-derived hierarchy must not become wireless association');
 assert.equal(new Set(l.nodes.map(n=>n.x+':'+n.y)).size,l.nodes.length);
}
console.log('PASS: both topology views retain port → identified forwarding device → client, preserve deep valid PVE/switch/AP hierarchy, avoid VLAN flattening, and keep FDB medium unresolved; geometry simulation');
const snapshot=normalizeNodes({nodes:[
 {id:'router',kind:'router'},
 {id:'group:switch-unplaced',parent:'router',kind:'group',info:{web_snapshot:true}},
 {id:'web-switch',parent:'group:switch-unplaced',kind:'switch',state:'sampled'},
 {id:'web-port',parent:'web-switch',kind:'switch_port',label:'Web 端口 6'},
 {id:'web-client',parent:'web-port',kind:'client',state:'web_fdb_only',link:'learned',info:{switch_port:'web-port',mac:'02:00:00:00:00:06'}}
]});
for(const logical of [true,false]){
 const view=layoutNodes(snapshot,'02:00:00:00:00:06',false,new Map(),1400,false,logical);
 assert.equal(view.map.get('web-client').parent,'web-port');
 assert(view.map.has('group:switch-unplaced'));
}
console.log('PASS: known Web port and snapshot-only client stay visible with unknown uplink');
const manualFixture=normalizeNodes({nodes:[
 {id:'router',kind:'router'},
 {id:'lan',parent:'router',kind:'interface',info:{role:'access'}},
 {id:'unknown-uplink',parent:'router',kind:'group'},
 {id:'switch',parent:'unknown-uplink',kind:'switch',state:'sampled'},
 {id:'port6',parent:'switch',kind:'switch_port',label:'端口 6'},
 {id:'endpoint',parent:'lan',kind:'client',info:{connection_medium:'wired',manual_parent:'port6'}}
]});
for(const logical of [true,false]){
 const project=()=>layoutNodes(manualFixture,'',false,new Map(),1400,false,logical).map;
 const assigned=project().get('endpoint');
 assert.equal(assigned.parent,'port6');assert.equal(assigned.link,'inference');
 assert.equal(assigned.info.connection_medium,'wired');
 manualFixture.find(n=>n.id==='endpoint').info.manual_parent='missing';
 assert.equal(project().get('endpoint').parent,'lan');
 manualFixture.find(n=>n.id==='endpoint').info.manual_parent='port6';
}
console.log('PASS: manual port placement, offline-target fallback and unknown uplink visibility in both views');
const apFixture=normalizeNodes({nodes:[
 {id:'router',kind:'router'},
 {id:'switch-group',parent:'router',kind:'group'},
 {id:'configured-switch',parent:'switch-group',kind:'switch',state:'unavailable'},
 {id:'wifi-ap',parent:'router',kind:'wifi',info:{chassis_id:'02:00:00:00:00:0a',manual_parent:'configured-switch'}},
 {id:'wifi-client',parent:'wifi-ap',kind:'client',link:'wireless',info:{ap_association:true,connection_medium:'wireless'}}
]});
for(const logical of [true,false]){
 const view=layoutNodes(apFixture,'',false,new Map(),1400,false,logical).map;
 assert.equal(view.get('wifi-ap').parent,'configured-switch');
 assert.equal(view.get('wifi-ap').link,'inference');
 assert.equal(view.get('wifi-client').parent,'wifi-ap');
 assert.equal(view.get('wifi-client').link,'wireless');
}
console.log('PASS: AP manual uplink to configured switch retains wireless clients under the AP');

const manualSwitch=apFixture.find(n=>n.id==='configured-switch');
manualSwitch.kind='client';
manualSwitch.state='recent';
manualSwitch.info.manual_icon='switch';
for(const logical of [true,false]){
 const view=layoutNodes(apFixture,'',false,new Map(),1400,false,logical).map;
 assert.equal(view.get('wifi-ap').parent,manualSwitch.id);
 assert.equal(view.get('wifi-client').parent,'wifi-ap');
}
assert(layoutNodes(apFixture,'',true,new Map(),1400,false,true).map.has(manualSwitch.id));
console.log('PASS: manually marked switch is available as an AP uplink');
const locatedFixture=normalizeNodes({nodes:[
 {id:'router',kind:'router'},
 {id:'if:lan',parent:'router',kind:'interface',info:{role:'access'}},
 {id:'switch:192.0.2.20',parent:'router',kind:'switch',state:'unavailable',info:{addresses:['192.0.2.20'],manual_parent:'if:lan'}},
 {id:'switch-neighbor',parent:'router',kind:'client',info:{addresses:['192.0.2.20','2001:db8::20']}},
 {id:'ap-client',parent:'switch-neighbor',kind:'wifi',info:{manual_parent:'switch-neighbor'}},
 {id:'located',parent:'router',kind:'client',info:{addresses:['192.0.2.30'],manual_parent:'if:lan'}},
 {id:'located-copy',parent:'router',kind:'client',info:{addresses:['192.0.2.30','2001:db8::30']}}
]});
for(const logical of [true,false]){
 const view=layoutNodes(locatedFixture,'',false,new Map(),1400,false,logical).map;
 assert.equal(view.get('switch:192.0.2.20').parent,'if:lan');
 assert.equal(view.get('ap-client').parent,'switch:192.0.2.20');
 assert(!view.has('switch-neighbor'));assert(!view.has('located-copy'));
 assert(view.get('located').info.addresses.includes('2001:db8::30'));
 assert(view.get('switch:192.0.2.20').info.addresses.includes('2001:db8::20'));
}
console.log('PASS: switch uplink, configured management-IP merging, manual endpoint merging, and alias remapping');
