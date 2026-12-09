const fs=require('fs'),assert=require('assert/strict');
const source=fs.readFileSync(__dirname+'/../root/www/luci-static/resources/view/tgeek/dashboard.js','utf8');
let callback,extrasCalls=0,hardwareCalls=0;
const E=(tag,attrs,children)=>({tag,attrs:attrs||{},children:children||[],dataset:{},isConnected:true,querySelector(){return null;},replaceChildren(...nodes){this.children=nodes;},replaceWith(node){this.replacement=node;}});
const rank=E('div',{class:'tgfm-rank'});rank.scrollTop=130;
const footer=E('footer',{},'TGEEK');
const panel={load:async()=>({output:'TGEEK_TIME\t20'}),updateHardware(){},diskDetails:()=>E('div'),
 render(result,hardware,hardwareOnly){assert.equal(hardwareOnly,true,'hardware updates must not render/reparent independent modules');hardwareCalls++;return E('div');},
 renderExtras(){extrasCalls++;return [rank,footer];}};
const win={scrollY:0,scrollX:0,scrollTo(){}};
const page=new Function('view','fs','poll','panel','E','document','window','topology',source)(
 {extend:x=>x},{exec:async()=>({code:0,stdout:'{}'})},{add:fn=>{callback=fn;}},panel,E,{body:{classList:{add(){}}},hidden:false},win,{render:()=>E('section',{},[])});
(async()=>{
 const tree=page.render([{output:'TGEEK_TIME\t10'},{}]);
 const persistent=tree.children.find(n=>n.attrs.class==='tgeek-panel tgeek-persistent-modules');
 assert.ok(persistent);assert.equal(persistent.children[1],rank);
 for(let i=0;i<4;i++){rank.scrollTop+=25;await callback();}
 assert.equal(hardwareCalls,2,'unchanged snapshot data must not rebuild the panel');assert.equal(extrasCalls,1);
 assert.equal(persistent.children[1],rank);assert.equal(rank.scrollTop,230);
 assert.equal(persistent.children[2],footer);
 console.log('PASS: outer refresh updates changed snapshots only and leaves application modules and footer mounted');
})().catch(e=>{console.error(e);process.exitCode=1;});
