const fs=require('fs'),assert=require('assert/strict');
const source=fs.readFileSync(__dirname+'/../root/www/luci-static/resources/tgeek/topology.js','utf8');
class Node{constructor(tag){this.tag=tag;this.children=[];this.attrs={};this.isConnected=true;this.scrollLeft=0;this.scrollTop=0;this.clientWidth=700;this.clientHeight=390;this.events={};}setAttribute(k,v){this.attrs[k]=v;}appendChild(n){this.children.push(n);return n;}replaceChildren(...c){this.children=c;}addEventListener(k,v){this.events[k]=v;}}
const E=(tag,attrs,children)=>{const n=new Node(tag);n.attrs=attrs||{};n.children=children||[];n.open=Object.hasOwn(n.attrs,'open');return n;};
const document={hidden:false,createElementNS:(ns,t)=>new Node(t),createTextNode:t=>({text:String(t)})};
let calls=0,callback,failed=false,wait;
const snapshot={status:'ok',sampled_at:Date.now()/1000,capabilities:{remote_snmp:true},nodes:[null,{id:'router',label:'router',kind:'router'},{id:'s',parent:'router',kind:'switch',label:'<script>bad</script>',info:{addresses:['192.0.2.10']}},{id:'p',parent:'s',label:'port',kind:'switch_port'},{id:'c',parent:'p',label:'laptop',kind:'client',info:{mac:'02:00:00:00:00:01',addresses:['192.0.2.2']}}]};
const api={exec:async(path,args)=>{calls++;assert.equal(path,'/usr/libexec/tgeek-panel-topology');assert.deepEqual(args,[]);if(wait)await wait;if(failed)throw Error('failure');return {code:0,stdout:JSON.stringify(snapshot)};}};
const {normalizeNodes,layoutNodes}=new Function(source.slice(0,source.indexOf('return baseclass.extend'))+'return {normalizeNodes,layoutNodes};')();
const nodes=normalizeNodes({nodes:[null,{id:'x',parent:'y'},{id:'y',parent:'x'},{id:'z',parent:'absent'}]});
const l=layoutNodes(nodes,'',false,new Map());assert.equal(l.nodes.length,4);assert.equal(l.map.get('z').parent,'router');
const clean=normalizeNodes(snapshot),order=new Map(clean.map((n,i)=>[n.id,i]));assert.equal(layoutNodes(clean,'192.0.2.2',false,order).nodes.length,4);assert.equal(layoutNodes(clean,'',true,order).nodes.length,3);
const component=new Function('baseclass','fs','poll','E','document',source)({extend:x=>x},api,{add:(f,sec)=>{assert.equal(sec,30);callback=f;}},E,document);
(async()=>{
 const root=component.render();assert.equal(component.render(),root);await component.startup;assert.equal(calls,1);assert.ok(component.layout);
 component.viewport.scrollTop=125;component.viewport.scrollLeft=57;component.zoom=.7;
 component.lastAttempt=0;let release;wait=new Promise(r=>{release=r;});const task=component.refresh();component.viewport.scrollTop=190;release();await task;wait=null;
 assert.equal(component.viewport.scrollTop,190);assert.equal(component.viewport.scrollLeft,57);assert.equal(component.zoom,.7);
 component.lastAttempt=0;document.hidden=true;await callback();assert.equal(calls,2);document.hidden=false;component.paused=true;await callback();assert.equal(calls,2);component.paused=false;component.details.open=false;await callback();assert.equal(calls,2);component.details.open=true;
 failed=true;await component.refresh();assert.equal(calls,3);assert.ok(component.message.textContent.includes('过期'));assert.ok(component.layout);
 component.data.sampled_at=Date.now()/1000-200;component.draw();assert.equal(component.viewport.children[0].tag,'p');assert.equal(component.detail.children.length,0);
 console.log('PASS: topology cycles/nulls, search ancestors, collapse, injection-safe SVG text, both scroll axes during refresh, zoom, hidden/pause/closed gates and stale expiry');
})().catch(e=>{console.error(e);process.exitCode=1;});
