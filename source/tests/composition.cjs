const fs=require('fs'),assert=require('assert/strict');
const source=fs.readFileSync(__dirname+'/../root/www/luci-static/resources/tgeek/panel.js','utf8');
const E=(tag,attrs,children)=>({tag,attrs:attrs||{},children:children||[],getContext:()=>null});
let calls=0;
const overview={render:()=>{calls++;return E('section',{class:'optional-modules'},'adaptive modules');}};
const main=new Function('baseclass','fs','poll','overview','E','document',source)(
 {extend:x=>x},{},{add:()=>{},remove:()=>{}},overview,E,{querySelector:()=>null});
const result=main.render({output:'TGEEK_TIME\t10\nTGEEK_IF\tlan\teth0\teth0\ttrue\t5\t2\t100\t200\t',stale:false});
const collect=n=>typeof n==='object'&&n?[n,...(Array.isArray(n.children)?n.children:n.children?[n.children]:[]).flatMap(collect)]:[];
const nodes=collect(result);
assert.equal(nodes.filter(n=>n.attrs.class==='tgeek-overview-columns').length,1);
assert.equal(nodes.filter(n=>n.attrs.class==='tgeek-overview-column').length,2);
assert.equal(calls,1,'optional modules mounted once per main render');
assert.equal(nodes.filter(n=>n.tag==='footer').length,1);
assert.equal(nodes.filter(n=>n.attrs.class==='optional-modules').length,1);
assert.ok(nodes.some(n=>n.tag==='a'&&n.attrs.href==='https://www.tgeektech.com'));
assert.ok(nodes.some(n=>n.tag==='a'&&n.attrs.href==='mailto:support@tgeektech.com'));
assert.ok(!source.includes('16_tgeek_flowmap'),'no second independent status include');
console.log('PASS: hardware and LAN render, one module mount, unified title and one brand footer');

const before=calls;const hardwareOnly=main.render({output:'TGEEK_TIME\t20',stale:false},undefined,true);assert.equal(calls,before,'hardware-only render cannot touch overview');assert.equal(collect(hardwareOnly).filter(n=>n.tag==='footer').length,0);
