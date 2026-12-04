const fs=require('fs'),assert=require('assert/strict');
const source=fs.readFileSync(__dirname+'/../root/www/luci-static/resources/tgeek/panel.js','utf8');
class N {constructor(tag){this.tag=tag;this.children=[];this.attrs={};}setAttribute(k,v){this.attrs[k]=v;}appendChild(c){this.children.push(c);}}
const E=(tag,attrs,children)=>{const n=new N(tag);n.attrs=attrs||{};n.children=children||[];return n;};
const document={createElementNS:(ns,t)=>new N(t),createTextNode:t=>({text:t})};
const api=new Function('E','document',source.slice(0,source.indexOf('return baseclass.extend({'))+'\nreturn {chart};')(E,document);
const nodes=n=>n&&typeof n==='object'?[n,...(Array.isArray(n.children)?n.children:[]).flatMap(nodes)]:[];
let chart=api.chart([]);assert.equal(chart.tag,'small');
chart=api.chart([{time:1000,value:38}]);assert.equal(nodes(chart).filter(n=>n.tag==='circle').length,1);
assert.ok(nodes(chart).find(n=>n.attrs.class==='tgeek-cpu-trend-axis'));
chart=api.chart([{time:1000,value:38},{time:2000,value:null},{time:3000,value:39}]);
assert.equal(nodes(chart).filter(n=>n.tag==='circle').length,2);
assert.equal(nodes(chart).filter(n=>n.tag==='polyline').length,2,'missing readings break line');
assert.ok(nodes(chart).find(n=>n.attrs.class==='tgeek-cpu-trend-viewport'));
assert.ok(source.includes('height:110px'));assert.ok(!source.includes('.tgeek-overview-column:first-child>.tgeek-box{flex:1;'));
console.log('PASS: empty and single sample, real-temperature points, gaps, readable HTML axes, compact height, no forced empty column');
