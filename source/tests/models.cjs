const fs=require('fs'),assert=require('assert/strict');
const source=fs.readFileSync(__dirname+'/../root/www/luci-static/resources/tgeek/overview.js','utf8');
const {proxyRows,oafRows,route,deviceSummary,distribution,dnsState,enabledSources}=new Function(source.slice(0,source.indexOf('return baseclass.extend('))+'\nreturn {proxyRows,oafRows,route,deviceSummary,distribution,dnsState,enabledSources};')();
const state={at:null,items:new Map()};
const conn=(up,down,start='a')=>({id:'1',start,ip:'192.168.1.2',host:'example.test',rule:'RuleSet',payload:'test',chains:['HK Node','Auto','Proxy'],up,down});
let rows=proxyRows({status:'ok',at:10,connections:[conn(100,200)]},state);
assert.equal(rows[0].ur,null);assert.equal(rows[0].app,'未关联应用');
assert.equal(rows[0].policy,'Proxy → Auto');assert.equal(rows[0].node,'HK Node');
rows=proxyRows({status:'ok',at:25,connections:[conn(400,800)]},state);
assert.equal(rows[0].ur,20);assert.equal(rows[0].dr,40);
rows=proxyRows({status:'ok',at:40,connections:[conn(20,30,'b')]},state);
assert.equal(rows[0].ur,null,'connection reuse must reset rate');
proxyRows({status:'error'},state);assert.equal(state.at,null);
assert.deepEqual(route({chains:['DIRECT']}),['DIRECT','DIRECT（Mihomo 直连）']);
assert.deepEqual(route({chains:[]}),['未识别策略','未识别节点']);
rows=oafRows({list:[{mac:'AA:BB',id:3,name:'Chat',hostname:'PC'}]},[{mac:'aa:bb',ip:'192.168.1.2'}]);
assert.equal(rows[0].ip,'192.168.1.2');assert.equal(rows[0].app,'Chat');
assert.equal(rows[0].count,null);assert.equal(rows[0].up,null);assert.equal(rows[0].policy,'未提供连接级策略');
assert.ok(!source.includes('innerHTML'),'all untrusted labels must use DOM text');
assert.ok(!source.includes('api_secret'),'credential never enters frontend');
console.log('PASS: first sample, deltas, reused IDs, failures, chain order, DIRECT, OAF schema, no guessed cross-source joins, no HTML injection');

const ranked=deviceSummary([
 {ip:'cold',ur:1,dr:1,up:999999999,down:999999999,source:'proxy',rule:'old'},
 {ip:'hot',ur:10,dr:20,up:100,down:200,source:'proxy',rule:'new'},
 {ip:'hot',ur:1,dr:2,up:10,down:20,source:'proxy',rule:'new'},
 {ip:'unknown',ur:null,dr:null,up:9999999999,down:9999999999,source:'proxy',rule:'unknown'}]);
assert.deepEqual(ranked.map(r=>r.key),['hot','cold','unknown']);
assert.equal(ranked[0].dr+ranked[0].ur,33);
assert.equal(ranked[0].count,2);
assert.equal(ranked[2].rateSamples,0);
console.log('PASS: current traffic outranks historical connection bytes; sum per device; unknown rate is not zero');

assert.equal(distribution([{source:'oaf',app:'Chat'},{source:'oaf',app:'Chat'}],'oaf')[0][1],2);
console.log('PASS: count-based donut; no trend/history dependency');

assert.equal(dnsState(null).visible,false);
assert.equal(dnsState({stats:{error:'unavailable'}}).visible,false);
assert.equal(dnsState({stats:{total_queries:0,qps:0}}).visible,true,'valid zero is data');
assert.equal(dnsState({stats:{total_queries:-1,qps:''}}).visible,false);
assert.equal(dnsState({stats:{total_queries:'40',avg_latency_ms:12.3},top:{top_domains:[{domain:'example.test',count:9}]}}).domains[0].count,9);
assert.deepEqual(enabledSources([]),[]);
assert.deepEqual(enabledSources([{source:'oaf'}]).map(x=>x[0]),['oaf']);
console.log('PASS: adaptive modules, missing/error stats hidden, valid zero preserved, numeric schema and top domain ranking');
