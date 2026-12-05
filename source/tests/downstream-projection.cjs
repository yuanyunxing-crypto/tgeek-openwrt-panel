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
