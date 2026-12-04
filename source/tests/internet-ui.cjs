const fs=require('fs'),assert=require('assert/strict');
const source=fs.readFileSync(__dirname+'/../root/www/luci-static/resources/tgeek/topology.js','utf8');
const original=fs.readFileSync(__dirname+'/topology.cjs','utf8');
const {Node,E,document}=new Function('assert',original.slice(original.indexOf('class Node'),original.indexOf('let calls='))+'return {Node,E,document};')(assert);
const {internetLinks,internetSummary,normalizeNodes,projectNodes}=new Function(source.slice(0,source.indexOf('return baseclass.extend'))+'return {internetLinks,internetSummary,normalizeNodes,projectNodes};')();
const now=Date.now()/1000;
const row={device:'dialX',family:4,logical:['uplink'],up:true,default_route:true,addresses:['10.2.0.2/24'],signature:'fixture/4',status:'not_checked',wan_operator:'中国电信',wan_operator_addresses:['183.128.180.229'],wan_operator_prefixes:['183.128.0.0/11'],wan_operator_source:'本地地址库',wan_operator_database_at:'2026-12-04'};
const observed={...row,status:'online',checked_at:now,public_ip:'8.8.4.4',local_ip:'10.2.0.2',owner:'TEST <img onerror=bad>',owner_address:'8.8.4.4',owner_at:now,asn:12345,owner_source:'TEST',owner_basis:'公网检测地址归属'};
assert.equal(internetSummary({internet_links:[row]},now).status,'上联已连接');assert.equal(internetSummary({internet_links:[row]},now).color,'#4fa77b');assert.equal(internetSummary({internet_links:[row]},now).probeStatus,'外网尚未检测');assert.equal(internetSummary({internet_links:[row]},now).owner,'中国电信');
assert.equal(internetLinks({internet_links:[row]},{interfaces:[observed]},now)[0].public_ip,'8.8.4.4');
assert.equal(internetLinks({internet_links:[{...row,signature:'new-address'}]},{interfaces:[observed]},now)[0].public_ip,undefined,'a previous address/route must not inherit the old public IP');
assert.equal(internetSummary({internet_links:[{...observed,checked_at:now-121}]},now).status,'上联已连接');assert.equal(internetSummary({internet_links:[{...observed,checked_at:now-121}]},now).probeStatus,'外网检测已过期');assert.equal(internetSummary({internet_links:[{...observed,checked_at:now-121}]},now).address,'接口 10.2.0.2');
assert.equal(internetSummary({internet_links:[observed,{...row,family:6,status:'failed'}]},now).probeStatus,'外网部分已连通');
assert.equal(internetSummary({internet_links:[{...row,status:'failed'}]},now).status,'上联已连接','failed probe does not turn an attached WAN offline');
assert.equal(internetSummary({internet_links:[{...row,up:false}]},now).status,'上联未连接');assert.equal(internetSummary({internet_links:[{...row,up:false}]},now).color,'#c86a6a');
assert.equal(internetSummary({internet_links:[{...row,default_route:false}]},now).status,'接口已连接 · 无默认路由');
assert.equal(internetLinks({internet_links:[{...row,up:false}]},{interfaces:[observed]},now)[0].status,'link_down');
const snapshot={status:'ok',sampled_at:now,nodes:[{id:'router',kind:'router'}, {id:'if:portX',device:'portX',parent:'router',kind:'port',info:{physical:true,role:'uplink',carrier_role:true,physical_ports:['portX']}},{id:'if:dialX',device:'dialX',parent:'if:portX',kind:'interface',logical:['uplink'],info:{role:'uplink',physical_ports:['portX'],internet_links:[row]}}]};
const nodes=normalizeNodes(snapshot),before=JSON.stringify(nodes);
for(const logical of [true,false]){
 const p=projectNodes(nodes,logical),up=p.find(n=>n.kind==='upstream');assert.ok(up);assert.equal(up.info.internet_links[0].device,'dialX');
}
assert.equal(JSON.stringify(nodes),before);
const shared=normalizeNodes({nodes:[{id:'router',kind:'router'},{id:'lan',parent:'router',kind:'port'},{id:'sw',parent:'lan',kind:'switch'},{id:'port',parent:'sw',kind:'switch_port'},{id:'shared',parent:'port',kind:'group',link:'inference',info:{shared_downstream:true,learned_clients:2}},{id:'a',kind:'client',parent:'shared',info:{switch_port:'port',shared_downstream_id:'shared'}},{id:'b',kind:'client',parent:'shared',info:{switch_port:'port',shared_downstream_id:'shared'}}]});
const projected=projectNodes(shared,true);assert.equal(projected.find(n=>n.id==='a').parent,'shared');assert.equal(projected.find(n=>n.id==='shared').link,'inference');
let callback,checks=0,polls=0,release;
const api={exec:async(path,args)=>{
 assert.deepEqual(args,[]);
 if(path==='/usr/libexec/tgeek-panel-topology'){polls++;return {code:0,stdout:JSON.stringify(snapshot)};}
 assert.equal(path,'/usr/libexec/tgeek-panel-internet');checks++;
 if(release)await new Promise(resolve=>{release=resolve;});
 return {code:0,stdout:JSON.stringify({status:'ok',interfaces:[observed]})};
}};
const component=new Function('baseclass','fs','poll','E','document',source)({extend:x=>x},api,{add:f=>{callback=f;}},E,document);
const flatten=n=>typeof n==='string'?n:n&&typeof n==='object'?[n.text||n.textContent||'',...(n.children||[]).map(flatten)].join(' '):'';
(async()=>{
 component.render();await component.startup;assert.equal(checks,0,'default page does not contact external services');
 component.selected='view:upstream:if:dialX';component.showDetail();assert.ok(flatten(component.detail).includes('10.2.0.2/24'));assert.ok(flatten(component.detail).includes('外网尚未检测'));assert.ok(flatten(component.detail).includes('中国电信'),'local WAN operator is visible without an Internet probe');
 component.viewport.scrollLeft=123;component.viewport.scrollTop=234;component.autoFit=false;component.zoom=.8;
 component.internetButton.attrs.click();await new Promise(setImmediate);assert.equal(checks,1);assert.equal(component.internetButton.attrs['aria-pressed'],'true');assert.equal(component.zoom,.8);assert.equal(component.viewport.scrollLeft,123);assert.equal(component.viewport.scrollTop,234);
 component.showDetail();const detail=flatten(component.detail);assert.ok(detail.includes('已连通')&&detail.includes('检测公网地址：8.8.4.4')&&detail.includes('WAN 接口地址：10.2.0.2/24'));assert.ok(detail.includes('TEST <img onerror=bad>'));
 const allTags=[];const walk=n=>{if(n&&typeof n==='object'){if(n.tag)allTags.push(n.tag);for(const c of n.children||[])walk(c);}};walk(component.detail);assert.ok(!allTags.includes('img'),'external holder is only text');
 await callback();assert.equal(checks,1,'one minute throttle');
 for(const gate of ['hidden','paused','closed']){
  component.lastInternetAttempt=0;if(gate==='hidden')document.hidden=true;if(gate==='paused')component.paused=true;if(gate==='closed')component.details.open=false;
  await callback();assert.equal(checks,1);document.hidden=false;component.paused=false;component.details.open=true;
 }
 component.lastInternetAttempt=0;await component.checkInternet();assert.equal(checks,2);
 component.internetButton.attrs.click();assert.equal(component.internetEnabled,false);component.lastInternetAttempt=0;await callback();assert.equal(checks,2);
 console.log('PASS: actual Internet-node rendering: WAN attachment stays distinct from probe success/failure/expiry; offline operator visible before probes, no route/down states, interface/public IP, WAN signature, immutability, shared grouping, text safety and opt-in/visibility/scroll gates');
})().catch(e=>{console.error(e);process.exitCode=1;});
