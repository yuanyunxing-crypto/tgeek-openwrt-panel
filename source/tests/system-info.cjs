const fs=require('fs'),assert=require('assert/strict');
const source=fs.readFileSync(__dirname+'/../root/www/luci-static/resources/view/tgeek/dashboard.js','utf8');
const E=(tag,attrs,children)=>({tag,attrs:attrs||{},children,isConnected:true,querySelector(){return null;},replaceChildren(...c){this.children=c;}});
const nodes=x=>Array.isArray(x)?x.flatMap(nodes):x&&typeof x==='object'?[x,...nodes(x.children)]:[];
let tick,reads=0,t=10;
const page=new Function('view','fs','poll','panel','E','document','window','topology',source)(
 {extend:x=>x},{exec:async()=>{reads++;return {code:0,stdout:JSON.stringify({firmware:'OpenWrt 25.12.6 r33311-test',uptime_seconds:86400,disks:[]})};}},
 {add:fn=>{tick=fn;}},{renderExtras:()=>[],load:async()=>({output:'TGEEK_TIME\t'+t,stale:false}),diskDetails:()=>E('div',{},[]),render:()=>E('div',{},[])},E,{body:{classList:{add(){}}},hidden:false},{scrollX:0,scrollY:0,scrollTo(){}},{render:()=>E('section',{},[])});
(async()=>{
 const data=await page.load();const root=page.render(data);
 const all=nodes(root),uptime=all.find(x=>x.attrs.class==='tgeek-system-uptime');
 assert.ok(all.some(x=>x.tag==='h3'&&x.children==='系统'));
 assert.ok(JSON.stringify(root).includes('OpenWrt 25.12.6 r33311-test'));
 assert.equal(uptime.children,'0 天 0 小时 0 分 10 秒');
 t=90061;await tick();assert.equal(uptime.textContent,'1 天 1 小时 1 分 1 秒');
 assert.equal(reads,1,'metadata read once; uptime uses existing collection');
 console.log('PASS: system title, firmware text, real uptime formatting and existing-poll update without extra RPC');
})().catch(e=>{console.error(e);process.exitCode=1;});
