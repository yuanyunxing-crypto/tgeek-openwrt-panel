const fs=require('node:fs'),assert=require('node:assert/strict');
const source=fs.readFileSync('root/www/luci-static/resources/tgeek/topology.js','utf8');
const {mediumInfo,normalizeNodes,layoutNodes}=new Function(source.slice(0,source.indexOf('return baseclass.extend'))+'return {mediumInfo,normalizeNodes,layoutNodes};')();
for(const kind of ['wireless','wired','unknown'])assert.equal(mediumInfo({info:{connection_medium:kind,medium_at:1000}},1020).state,kind);
assert.equal(mediumInfo({info:{connection_medium:'wireless',medium_at:1000}},1100).state,'unknown');
assert.equal(mediumInfo({info:{connection_medium:'wired',medium_at:1100}},1000).state,'unknown');
assert.equal(mediumInfo({kind:'client',link:'wireless',info:{}},1020).badge,'Wi-Fi');
assert.equal(mediumInfo({kind:'client',link:'wireless',info:{association_at:1000}},1100).badge,'待辨');
assert.equal(mediumInfo({kind:'client',link:'wireless',info:{medium_conflict:true}},1020).badge,'待辨');
assert.equal(mediumInfo({kind:'client',link:'inference',info:{observed_wireless_link:true}},1020).badge,'Wi-Fi');
const offline=mediumInfo({kind:'client',link:'remembered',info:{last_attachment_medium:'wireless'}},1020);
assert.equal(offline.badge,'Wi-Fi · 上次');assert.equal(offline.state,'unknown');
assert.equal(mediumInfo({kind:'client',link:'learned',info:{}},1020).badge,'待辨');
const data={nodes:[{id:'router',kind:'router'},{id:'port',parent:'router',kind:'switch_port'},{id:'ap',parent:'port',kind:'wifi'},{id:'wifi-group',parent:'ap',kind:'group',info:{medium_group:true}},{id:'station',parent:'wifi-group',kind:'client',link:'wireless',info:{connection_medium:'wireless',medium_at:1000,switch_port:'port',logical_vlan_parent:'vlan'}},{id:'vlan',parent:'port',kind:'switch_vlan'},{id:'root-wifi',parent:'router',kind:'group',info:{medium_group:true}},{id:'unlocated-station',parent:'root-wifi',kind:'client',link:'wireless'}]};
for(const logical of [true,false]){const l=layoutNodes(normalizeNodes(data),'',false,new Map(),1400,false,logical);assert.equal(l.map.get('station').parent,'wifi-group');assert.ok(l.map.get('station').y>l.map.get('wifi-group').y);assert.ok(l.map.has('unlocated-station'),'positively observed wireless identity is visible even without AP/LAN location');}
assert.ok(source.includes("'无线识别'"));assert.ok(source.includes('this.wirelessButton,this.switchButton]'));assert.ok(!source.includes('innerHTML'));
console.log('PASS: three visible access states and source expiry, AP/FDB hierarchy retained in both projections, positive wireless group visible without location, configuration entry and text-only rendering; geometry simulation');

const trace=[];
const settings=new Function('baseclass','L',source)({extend:methods=>methods},{
 require:async()=>({open:async()=>trace.push('modal')})
});
const panel={wirelessButton:{},fullscreenShell:{},exitFullscreen(){
 this.fullscreenShell=null;trace.push('exit-fullscreen');
}};
settings.openWireless.call(panel).then(()=>{
 assert.deepEqual(trace,['exit-fullscreen','modal']);
 assert.equal(panel.wirelessButton.disabled,false);
 console.log('PASS: wireless settings modal opens after leaving the fullscreen top layer');
}).catch(e=>{console.error(e);process.exitCode=1;});
