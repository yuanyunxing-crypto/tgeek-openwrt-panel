const fs=require('fs'),assert=require('assert/strict');
const current=fs.readFileSync(__dirname+'/../root/www/luci-static/resources/tgeek/topology.js','utf8');
const previous=fs.readFileSync(__dirname+'/fixtures/topology-1.9.2.js','utf8');
const read=(s,returns)=>new Function(s.slice(0,s.indexOf('return baseclass.extend'))+'return '+returns+';')();
const now=read(current,'{normalizeNodes,viewportLayout,adaptiveLayout}'),old=read(previous,'{normalizeNodes,adaptiveLayout}');
const {nodes}=require('./browser-fixture.js'),input=now.normalizeNodes({nodes}),snapshot=JSON.stringify(input),order=new Map(input.map((n,i)=>[n.id,i]));
for(const [width,height]of [[320,400],[390,600],[768,750],[900,600]]){
 const actual=now.viewportLayout(input,'',false,order,width,height,false,true,{width,height:height+240});
 assert.deepEqual(actual,old.adaptiveLayout(input,'',false,order,width,height,false,true),'mobile renderer unchanged at '+width);
}
for(const [width,height]of [[1024,600],[1920,800],[3440,1100]]){
 assert.deepEqual(now.viewportLayout(input,'',false,order,width,height,false,true,null),old.adaptiveLayout(input,'',false,order,width,height,false,true),'fullscreen unchanged at '+width);
}
for(const [frameWidth,frameHeight,screenWidth,screenHeight]of [[950,450,1024,768],[1380,600,1920,1080],[1380,800,3440,1440]]){
 const actual=now.viewportLayout(input,'',false,order,frameWidth,frameHeight,false,true,{width:screenWidth,height:screenHeight});
 assert.ok(actual.layout.width*actual.zoom<=frameWidth-21.9);
 assert.ok(actual.layout.width*actual.zoom>=(frameWidth-22)*.98,'desktop uses its actual frame width');
 assert.equal(actual.layout.nodes.filter(n=>n.kind==='client').length,24);
 const otherScreen=now.viewportLayout(input,'',false,order,frameWidth,frameHeight,false,true,{width:screenWidth+1000,height:screenHeight+1000});
 assert.deepEqual(actual,otherScreen,'same embedded frame does not change packing with unrelated screen size');
}
const shape=now.normalizeNodes(require('./fixtures/topology-desktop.js')),shapeOrder=new Map(shape.map((n,i)=>[n.id,i]));
const oldFull=old.adaptiveLayout(shape,'',false,shapeOrder,1380,660,false,true);
const oldZoom=Math.min(oldFull.zoom,(1380-22)/oldFull.layout.width,(660-18)/oldFull.layout.height);
const packed=now.viewportLayout(shape,'',false,shapeOrder,1380,660,false,true,{width:1440,height:900});
const columns=l=>new Set(l.nodes.filter(n=>n.kind==='client').map(n=>n.x)).size;
assert.ok(oldFull.layout.width*oldZoom/1380<.65,'fixture reproduces former side gaps');
assert.ok(packed.layout.width*packed.zoom/1380>.97);
assert.ok(columns(packed.layout)>columns(oldFull.layout),'reported 3-column shape uses more terminal columns');
assert.ok(packed.zoom>oldZoom&&packed.layout.height*packed.zoom<=680,'larger readable preview with fewer rows');
assert.equal(JSON.stringify(input),snapshot);
console.log('PASS: desktop fills its actual frame with more client columns and larger nodes on the reported shape; layout ignores unrelated screen size; full/mobile remain identical to 1.9.2 and source nodes are immutable');
