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
 const full=old.adaptiveLayout(input,'',false,order,Math.max(frameWidth,screenWidth-64),Math.max(frameHeight,screenHeight-220),false,true);
 assert.deepEqual(actual.layout,full.layout,'desktop preview uses the fullscreen drawing');assert.equal(actual.budget,full.budget);
 assert.ok(actual.layout.width*actual.zoom<=frameWidth-21.9);assert.ok(actual.layout.height*actual.zoom<=frameHeight-17.9,'entire preview fits the regular viewport');
 assert.ok(actual.zoom<=full.zoom);assert.equal(actual.layout.nodes.filter(n=>n.kind==='client').length,24);
}
assert.equal(JSON.stringify(input),snapshot);
console.log('PASS: desktop fits a scaled fullscreen drawing in both axes; full and mobile results match 1.9.2 exactly; source nodes remain unchanged');
