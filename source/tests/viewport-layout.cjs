const fs=require('fs'),assert=require('assert/strict');
const src=fs.readFileSync(__dirname+'/../root/www/luci-static/resources/tgeek/topology.js','utf8');
const page=fs.readFileSync(__dirname+'/../root/www/luci-static/resources/view/tgeek/dashboard.js','utf8');
const {nodes}=require('./browser-fixture.js');
const {normalizeNodes,layoutNodes,adaptiveLayout}=new Function(src.slice(0,src.indexOf('return baseclass.extend'))+'return {normalizeNodes,layoutNodes,adaptiveLayout};')();
const input=normalizeNodes({nodes}),raw=JSON.stringify(input),order=new Map(input.map((n,i)=>[n.id,i]));
const views=new Map();
for(const [width,height]of [[360,500],[1024,600],[1440,700],[1920,760],[2560,1080],[3440,1100]]){
 const {layout,zoom}=adaptiveLayout(input,'',false,order,width,height,false,true);
 assert.equal(layout.nodes.filter(n=>n.kind==='client').length,24,'Docker fallback must not move unrelated router branches into a cycle');
 assert.equal(layout.nodes.filter(n=>n.kind==='router').length,1);
 assert.ok(layout.width*zoom<=width-21.9,'initial width fits available window');
 assert.equal(zoom,1,'preview and fullscreen keep the original card size');
 assert.equal(new Set(layout.nodes.map(n=>n.x+':'+n.y)).size,layout.nodes.length);
 assert.ok(layout.nodes.every(n=>n.x>=64&&n.y>=33&&n.x+64<=layout.width&&n.y+49<=layout.height),'no clipping');
 if(width===1920){assert.ok(zoom>=.95,'do not shrink nodes just to fit the height');assert.ok(layout.height*zoom>height,'tall graphs retain readable width with vertical scrolling');}
 if(width===3440){assert.ok(new Set(layout.nodes.filter(n=>n.kind==='client').map(n=>n.x)).size>6,'wide monitors use more than six columns');}
 views.set(width,layout);
}
const visibleClients=(width,height)=>views.get(width).nodes.filter(n=>n.kind==='client'&&n.y+49<=height).length;
assert.ok(visibleClients(1920,760)>visibleClients(1024,600),'fullscreen shows more readable terminal cards');
assert.equal(JSON.stringify(input),raw);
const flat=normalizeNodes({nodes:[{id:'router'},...Array.from({length:30},(_,i)=>({id:'client'+i,parent:'router',kind:'client'}))]});
const narrow=layoutNodes(flat,'',false,new Map(),1000),wide=layoutNodes(flat,'',false,new Map(),2600);
assert.ok(wide.height<narrow.height,'more width reduces number of rows');
assert.ok(page.includes('max-width:1440px;margin-left:auto;margin-right:auto'),'restore the established desktop cap');
assert.ok(!page.includes('@container(min-width:1600px)'));assert.ok(!page.includes('.tgeek-overview-columns>.tgeek-overview-column{display:contents!important}'));
assert.ok(src.includes("this.zoom=Math.max(.12,Math.min(4"));
assert.ok(src.includes('tgeek-nettop-surface'));assert.ok(src.includes('overflow:auto'));
assert.ok(src.includes('this.content.style.height=h+'));assert.ok(!src.includes('details[open]{display:flex'),'do not rely on native details anonymous box for remaining-height flex');
console.log('PASS: six viewport sizes, native-size cards, full-width row fitting with tall-content scroll, more than six columns, unchanged graph evidence, native-details wrapper sizing, restored desktop cap and original card columns');
