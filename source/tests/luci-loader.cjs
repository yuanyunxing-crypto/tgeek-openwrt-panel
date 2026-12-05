// Execute upstream Class and require() source, with only DOM/network/RPC mocked.
// node tests/luci-loader.cjs /path/luci-24.js /path/luci-current.js
// Upstream: openwrt/luci modules/luci-base/htdocs/luci-static/resources/luci.js
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const base=path.resolve(__dirname,'..'),wireless=fs.readFileSync(path.join(base,'root/www/luci-static/resources/tgeek/wireless.js'),'utf8'),topology=fs.readFileSync(path.join(base,'root/www/luci-static/resources/tgeek/topology.js'),'utf8');
// Negative control reproduces the released 1.9.9 module's plain-object export.
const broken=wireless.replace("'require baseclass';\n",'').replace('return baseclass.extend({','return {').replace(/\}\);\s*$/,'};');
const fixturePaths=process.argv.slice(2);
if(!fixturePaths.length){console.log('SKIP: upstream LuCI sources required; see tests/TOPOLOGY-RESULTS.md');process.exit(0);}
if(!String.prototype.format)Object.defineProperty(String.prototype,'format',{value:function(...args){let i=0;return this.replace(/%[sd]/g,()=>String(args[i++]));},configurable:true});
function loader(source,moduleSource){
 const start=source.indexOf('\n\tconst toCamelCase'),end=source.indexOf('\n\tconst Headers =');
 const reqStart=source.indexOf('\n\t\trequire(name,'),reqEnd=source.indexOf('\n\t\t/* DOM setup */',reqStart);
 assert(start>=0&&end>start&&reqStart>=0&&reqEnd>reqStart,'upstream source shape changed');
 const requests=[],rpcCalls=[],modals=[],modules={'tgeek.wireless':moduleSource,'tgeek.topology':topology};
 for(const [name,file]of [['tgeek.panel','tgeek/panel.js'],['tgeek.overview','tgeek/overview.js'],['view.tgeek.dashboard','view/tgeek/dashboard.js']])modules[name]=fs.readFileSync(path.join(base,'root/www/luci-static/resources',file),'utf8');
 const rpc={declare:({method})=>async()=>{rpcCalls.push(method);return {targets:[]};}};
 const E=(tag,attrs={},children=[])=>({tag,attrs,style:{},value:attrs.value||'',checked:false,children,addEventListener(){},replaceChildren(...rows){this.children=rows;}});
 const classes={rpc,ui:{showModal:(title,body)=>modals.push({title,body}),hideModal(){}},fs:{},poll:{},request:{}};
 const Request={get:async url=>{requests.push(url);const name=url.split('?')[0].split('/resources/')[1].replace(/\.js$/,'').replaceAll('/','.');return {ok:name in modules,status:name in modules?200:404,url,text:()=>modules[name]};}};
 const harness=source.slice(start,end)+`
 const LuCI=function(){};const E=window.E;
 LuCI.prototype={...{${source.slice(reqStart,reqEnd)}},isArguments:v=>Object.prototype.toString.call(v)==='[object Arguments]',error:(type,message,...args)=>{const e=new Error(message.format(...args));e.name=type;throw e;},raise:(type,message,...args)=>{const e=new Error(message.format(...args));e.name=type;throw e;}};
 classes.baseclass=Class;classes.view=Class;
 return {L:LuCI.prototype,Class};`;
 const runtime=new Function('Request','classes','env','window','document',harness)(Request,classes,{base_url:'/resources',resource_version:'fixture'},{E},{});
 return {...runtime,requests,rpcCalls,modals};
}
(async()=>{
 for(const filename of fixturePaths){
  const upstream=fs.readFileSync(filename,'utf8');
  const old=loader(upstream,broken);await assert.rejects(old.L.require('tgeek.wireless'),/"tgeek\.wireless" factory yields invalid constructor/);
  const fixed=loader(upstream,wireless);const settings=await fixed.L.require('tgeek.wireless');assert(settings instanceof fixed.Class);assert.equal(typeof settings.open,'function');assert.deepEqual(fixed.rpcCalls,[],'module initialization must not request credentials or status');
  assert.equal(await fixed.L.require('tgeek.wireless'),settings,'upstream module cache reuses the instance');
  const lazy=loader(upstream,wireless);const panel=await lazy.L.require('tgeek.topology');assert.equal(lazy.requests.length,1,'topology loads without fetching optional wireless settings');
  panel.wirelessButton={disabled:false};panel.message={textContent:''};panel.data={status:'ok',nodes:[]};let refreshes=0;panel.refresh=async()=>{refreshes++;};
  const first=panel.openWireless(),second=panel.openWireless();await Promise.all([first,second]);assert.equal(lazy.requests.length,2,'duplicate clicks share one optional load');assert.equal(panel.wirelessButton.disabled,false);assert.equal(panel.wirelessLoading,false);assert.equal(lazy.modals[0].title,'无线终端识别');assert.deepEqual(lazy.rpcCalls,['status']);assert.equal(panel.message.textContent,'');
  panel.fullscreenShell={};panel.exitFullscreen=()=>{panel.fullscreenShell=null;};
  const module=await lazy.L.require('tgeek.wireless');module.open=async(data,refresh)=>{assert.equal(panel.fullscreenShell,null,'leave native top layer before opening LuCI modal');assert.equal(data,panel.data);await refresh();};await panel.openWireless();assert.equal(refreshes,1);
  const failed=loader(upstream,broken);const dashboard=await failed.L.require('view.tgeek.dashboard');assert.equal(typeof dashboard.render,'function');assert.equal(typeof dashboard.load,'function');assert(!failed.requests.some(p=>p.includes('/tgeek/wireless.js')),'the full dashboard dependency chain must not depend on wireless settings');const safePanel=await failed.L.require('tgeek.topology');safePanel.wirelessButton={disabled:false};safePanel.message={textContent:''};safePanel.data={status:'ok',nodes:[{id:'router'}]};
  await safePanel.openWireless();assert.match(safePanel.message.textContent,/基础拓扑继续显示/);assert.equal(safePanel.data.nodes[0].id,'router');assert.equal(safePanel.wirelessButton.disabled,false);assert.equal(typeof safePanel.refresh,'function');
  console.log('PASS: upstream '+path.basename(filename)+' loader reproduces old constructor failure; fixed module instantiation/cache, complete dashboard dependency chain, lazy loading, duplicate-click guard and failed-module isolation');
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
