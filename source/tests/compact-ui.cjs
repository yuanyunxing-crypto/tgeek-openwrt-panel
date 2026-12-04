const fs=require('fs'),assert=require('assert/strict');
const filename='/www/luci-static/resources/tgeek/panel.js';
const current=fs.readFileSync(__dirname+'/../root'+filename,'utf8');
const previous=fs.readFileSync(__dirname+'/fixtures/main-1.4.0.js','utf8');
let openKey='',mockOpen=true;
const document={querySelector:s=>openKey&&s.includes('"'+openKey+'"')?{open:mockOpen}:null};
const E=(tag,attrs,children)=>({tag,attrs:attrs||{},children:children||[],getContext:()=>null});
const api=source=>new Function('E','document',source.slice(0,source.indexOf('return baseclass.extend({'))+'\nreturn {lanDevices,devicePanel,compactFold:typeof compactFold===\'function\'?compactFold:null};')(E,document);
const old=api(previous),now=api(current);
const state=()=>({epoch:null,time:null,counters:new Map(),totals:new Map()});
const oldState=state(),newState=state();
function sample(time){
 let text=`TGEEK_DEVICE_SAMPLE\tstart\t${time}\nTGEEK_DEVICE_STATUS\tcomplete\t20\n`;
 for(let i=0;i<12;i++){
  const mac='aa:bb:cc:dd:ee:'+i.toString(16).padStart(2,'0');
  text+=`TGEEK_NEIGH\t${mac}\t192.168.1.${i+2}\tREACHABLE\nTGEEK_LEASE\t${mac}\tPC${i}\nTGEEK_DEVICE_BYTES\t${mac}\t${time*1000*(i+1)}\t${time*200*(i+1)}\n`;
 }
 return text;
}
assert.deepEqual(now.lanDevices(sample(10),newState,false),old.lanDevices(sample(10),oldState,false));
assert.deepEqual(now.lanDevices(sample(15),newState,false),old.lanDevices(sample(15),oldState,false));
const ui=now.devicePanel(sample(20),state(),false);
const collect=n=>typeof n==='object'&&n?[n,...(Array.isArray(n.children)?n.children:n.children?[n.children]:[]).flatMap(collect)]:[];
const nodes=collect(ui);
assert.equal(nodes.filter(n=>n.attrs.class==='tgeek-lan-row').length,12);
const all=nodes.find(n=>n.attrs['data-tgeek-fold']==='lan-all');
assert.equal(all,undefined);
assert.equal(nodes.filter(n=>n.attrs.class==='tgeek-lan-volume').length,24);
assert.ok(JSON.stringify(ui).includes('累计接收'));assert.ok(JSON.stringify(ui).includes('累计发送'));
openKey='lan-all';assert.ok(Object.hasOwn(now.compactFold('lan-all','title',[]).attrs,'open'));
assert.ok(current.includes("' · 智生活 高效率 · '"));
assert.ok(current.includes('white-space:nowrap;overflow-x:auto;padding:12px 6px'));
assert.ok(Object.hasOwn(now.compactFold('cpu-local-cores','CPU',[]).attrs,'open'));
assert.ok(Object.hasOwn(now.compactFold('net-wan','WAN',[]).attrs,'open'));
openKey='cpu-local-cores';mockOpen=false;assert.ok(!Object.hasOwn(now.compactFold(openKey,'CPU',[]).attrs,'open'));
console.log('PASS: identical LAN state/counters/online decisions, all devices in one compact list, receive/send totals merged, fold state restored, single-line signature');
