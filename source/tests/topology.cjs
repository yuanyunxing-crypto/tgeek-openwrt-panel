const fs=require('fs'),assert=require('assert/strict');
const source=fs.readFileSync(__dirname+'/../root/www/luci-static/resources/tgeek/topology.js','utf8');
class Node{
 constructor(tag){this.tag=tag;this.children=[];this.attrs={};this.classList={toggle:(name,on)=>{this[name]=on;}};this.isConnected=true;this.scrollLeft=0;this.scrollTop=0;this.clientWidth=700;this.clientHeight=390;this.events={};this.style={values:{},getPropertyValue(k){return this.values[k]?.value||'';},getPropertyPriority(k){return this.values[k]?.priority||'';},setProperty(k,value,priority=''){this.values[k]={value,priority};},removeProperty(k){delete this.values[k];}};}
 setAttribute(k,v){this.attrs[k]=v;if(k==='open')this.open=true;}
 hasAttribute(k){return Object.hasOwn(this.attrs,k);}
 getAttribute(k){return this.attrs[k];}
 removeAttribute(k){delete this.attrs[k];}
 appendChild(n){if(n&&typeof n==='object'){n.remove?.();n.parentNode=this;}this.children.push(n);return n;}
 insertBefore(n,ref){n.remove?.();const i=this.children.indexOf(ref);assert.ok(i>=0);this.children.splice(i,0,n);n.parentNode=this;return n;}
 remove(){if(this.parentNode){this.parentNode.children=this.parentNode.children.filter(x=>x!==this);this.parentNode=null;}}
 replaceChildren(...c){for(const n of this.children)if(n&&typeof n==='object')n.parentNode=null;this.children=[];for(const n of c)this.appendChild(n);}
 addEventListener(k,v){this.events[k]=v;} removeEventListener(k){delete this.events[k];}
 showModal(){this.open=true;} close(){this.open=false;this.events.close?.();}
 focus(){document.activeElement=this;}contains(n){while(n){if(n===this)return true;n=n.parentNode;}return false;}
 querySelectorAll(){return [];}
}
const E=(tag,attrs,children)=>{const n=new Node(tag);n.attrs=attrs||{};n.open=Object.hasOwn(n.attrs,'open');for(const c of Array.isArray(children)?children:children?[children]:[])n.appendChild(c);return n;};
const document={body:new Node('body'),events:{},hidden:false,createElementNS:(ns,t)=>new Node(t),createTextNode:t=>({text:String(t)}),addEventListener(k,f){this.events[k]=f;},removeEventListener(k){delete this.events[k];}};
let calls=0,callback,failed=false,wait,resize;global.ResizeObserver=class{constructor(fn){resize=fn;}observe(n){this.target=n;}};
const snapshot={status:'ok',sampled_at:Date.now()/1000,capabilities:{remote_snmp:true},nodes:[null,{id:'router',label:'router',kind:'router'},{id:'s',parent:'router',kind:'switch',label:'<script>bad</script>',info:{addresses:['192.0.2.10']}},{id:'p',parent:'s',label:'port',kind:'switch_port'},{id:'c',parent:'p',label:'laptop',kind:'client',info:{mac:'02:00:00:00:00:01',addresses:['192.0.2.2']}}]};
const api={exec:async(path,args)=>{calls++;assert.equal(path,'/usr/libexec/tgeek-panel-topology');assert.deepEqual(args,[]);if(wait)await wait;if(failed)throw Error('failure');return {code:0,stdout:JSON.stringify(snapshot)};}};
const {normalizeNodes,layoutNodes,clientCardAddress}=new Function(source.slice(0,source.indexOf('return baseclass.extend'))+'return {normalizeNodes,layoutNodes,clientCardAddress};')();
assert.equal(clientCardAddress({kind:'client',label:'camera',info:{addresses:['fe80::1','192.168.2.9']}}),'192.168.2.9');
assert.equal(clientCardAddress({kind:'client',label:'192.168.2.9',info:{addresses:['192.168.2.9']}}),'');
assert.equal(clientCardAddress({kind:'client',label:'camera',info:{addresses:['fe80::1','fd00::1']}}),'fd00::1');
const nodes=normalizeNodes({nodes:[null,{id:'x',parent:'y'},{id:'y',parent:'x'},{id:'z',parent:'absent'}]});
const l=layoutNodes(nodes,'',false,new Map());assert.equal(l.nodes.length,4);assert.equal(l.map.get('z').parent,'router');
const clean=normalizeNodes(snapshot),order=new Map(clean.map((n,i)=>[n.id,i]));assert.equal(layoutNodes(clean,'192.0.2.2',false,order).nodes.length,4);assert.equal(layoutNodes(clean,'',true,order).nodes.length,3);
const many=normalizeNodes({nodes:[{id:'router'},...Array.from({length:18},(_,i)=>({id:'client'+i,parent:'router',kind:'client',info:{}}))]});
const packed=layoutNodes(many,'',false,new Map(),1000);
assert.ok(packed.width<1100,'18 clients must not become one wide strip');
assert.ok(new Set(packed.nodes.filter(n=>n.kind==='client').map(n=>n.y)).size>=3,'use available vertical space with rows');
assert.ok(packed.nodes.filter(n=>n.kind==='client').every(n=>n.parent==='router'&&n.edge),'wrapping keeps original parents and routes edges around previous rows');
assert.equal(new Set(packed.nodes.map(n=>n.x+':'+n.y)).size,packed.nodes.length,'cards do not overlap');
const network=normalizeNodes({nodes:[{id:'router',kind:'router'},{id:'lan',parent:'router',kind:'port',label:'LAN',info:{}},{id:'wan',parent:'router',kind:'port',label:'eth9',info:{}},{id:'tun',parent:'router',kind:'tunnel',label:'proxy-tunnel',info:{}},{id:'sw',parent:'lan',kind:'switch',info:{}},...Array.from({length:18},(_,i)=>({id:'endpoint'+i,parent:'sw',kind:'client',info:{}})),{id:'unknown',parent:'router',kind:'group',info:{}},{id:'target',parent:'unknown',kind:'switch',state:'unavailable',info:{}}]});
const lanes=layoutNodes(network,'',false,new Map(),1600,false,false);
assert.equal(lanes.map.get('lan').parent,'router');
assert.equal(lanes.map.get('sw').x,lanes.map.get('lan').x,'located switch follows the LAN trunk');
assert.equal(lanes.map.has('target'),false,'unlocated targets hidden by default');assert.equal(lanes.map.has('unknown'),false);assert.equal(lanes.zones.length,1,'no unknown sidebar');assert.equal(lanes.map.has('tun'),false);assert.ok(layoutNodes(network,'proxy-tunnel',false,new Map(),1600,true).map.has('tun'));
const sliced=normalizeNodes({nodes:[{id:'router',kind:'router'},{id:'custom-lan',parent:'router',kind:'port',info:{}},{id:'custom-wan',parent:'router',kind:'port',info:{role:'uplink',role_evidence:'current default route'}},{id:'targets',parent:'router',kind:'group',info:{}},{id:'shared-switch',parent:'targets',kind:'switch',info:{addresses:['192.168.2.253'],management_access:'custom-lan'}}]});
const logical=layoutNodes(sliced,'',false,new Map(),1200,false,true),observed=layoutNodes(sliced,'',false,new Map(),1200,false,false);
assert.equal(logical.map.get('custom-wan').parent,'router');assert.equal(logical.map.get('custom-wan').y,logical.map.get('custom-lan').y,'LAN/WAN are peer interfaces below router');assert.ok(logical.map.get('view:upstream:custom-wan').y>logical.map.get('custom-wan').y,'WAN leads to external network marker');
assert.equal(logical.map.get('shared-switch').parent,'custom-lan');assert.equal(logical.map.get('shared-switch').link,'reachability');assert.equal(observed.map.get('shared-switch').parent,'custom-lan');assert.equal(sliced.find(n=>n.id==='shared-switch').parent,'targets','projection never mutates sampled evidence');
assert.equal(logical.nodes.filter(n=>n.kind==='switch').length,1,'one chassis remains one switch');
for(const n of logical.nodes)assert.ok(n.x>=64,'uplink cards cannot clip the left edge');
const peers=normalizeNodes({nodes:[{id:'router',kind:'router'},{id:'L',parent:'router',kind:'port',info:{}},{id:'pc',parent:'L',kind:'client',info:{}},{id:'Wcarrier',parent:'router',kind:'port',info:{}},{id:'W',parent:'Wcarrier',kind:'port',info:{role:'uplink'}},{id:'dockBridge',parent:'router',kind:'bridge',info:{docker_carrier:true}},{id:'docknet',parent:'dockBridge',kind:'docker_network',info:{driver:'bridge'}},{id:'container1',parent:'docknet',kind:'container',info:{}},{id:'proxyTun',parent:'router',kind:'tunnel',label:'Nikki',info:{}}]});
const peerLayout=layoutNodes(peers,'',false,new Map(),1600,false,true);
for(const id of ['L','W','view:docker','proxyTun']){assert.equal(peerLayout.map.get(id).parent,'router');assert.equal(peerLayout.map.get(id).y,peerLayout.map.get('L').y,'LAN/WAN/Docker/Nikki share one logical level');}
assert.equal(peerLayout.map.get('docknet').parent,'view:docker');assert.equal(peerLayout.map.get('container1').parent,'docknet');assert.equal(peerLayout.map.has('dockBridge'),false);assert.equal(peerLayout.map.has('Wcarrier'),false);
const component=new Function('baseclass','fs','poll','E','document',source)({extend:x=>x},api,{add:(f,sec)=>{assert.equal(sec,30);callback=f;}},E,document);
(async()=>{
 const root=component.render();assert.equal(component.render(),root);await component.startup;assert.equal(calls,1);assert.ok(component.layout);
 const saved=new Set(),custom=new Map();
 component.cameraRpc=async method=>method==='labels'
  ?async macs=>({ok:true,devices:macs.split(',').map(mac=>({mac,camera:saved.has(mac),...custom.get(mac)}))})
  :method==='set_label'?async(mac,label,icon,parent)=>{custom.set(mac,{label,icon,parent});return {mac,label,icon,parent};}
  :async(mac,enabled)=>{if(enabled)saved.add(mac);else saved.delete(mac);return {mac,enabled};};
 await component.loadCameraLabels();
 component.selected='c';component.showDetail();
 const labelButton=()=>component.detail.children.find(n=>n.tag==='button'&&n.children[0].includes('摄像头'));
 assert.equal(labelButton().children[0],'标为摄像头');
 await labelButton().attrs.click();
 assert.equal(component.layout.map.get('c').info.manual_camera,true);
 assert.equal(labelButton().children[0],'取消摄像头标记');
 component.cameraLabels.clear();await component.loadCameraLabels();component.draw(false);
 assert.equal(component.layout.map.get('c').info.manual_camera,true,'reload restores the saved MAC');
 component.query='摄像头';component.draw(true);
 assert.ok(component.layout.map.has('c'));
 component.query='';component.draw(true);
 await labelButton().attrs.click();
 assert.equal(component.layout.map.get('c').info.manual_camera,undefined);
 custom.set('02:00:00:00:00:01',{label:'Front desk',icon:'printer'});
 component.deviceLabels={};await component.loadCameraLabels();component.draw(false);
 assert.equal(component.layout.map.get('c').label,'Front desk');
 assert.equal(component.layout.map.get('c').info.manual_icon,'printer');
 const iconChoices=component.deviceEditor('02:00:00:00:00:01').children[2].children[0].children[1].children;
 const groups=iconChoices.filter(n=>n.tag==='optgroup');
 assert.equal(groups.length,9);
 const options=groups.flatMap(group=>group.children);
 const rpcSource=require('fs').readFileSync('root/usr/libexec/rpcd/tgeek.devices','utf8');
 const legal=[...rpcSource.split('ipairs({')[1].split('})do icons')[0].matchAll(/'([a-z_]+)'/g)].map(m=>m[1]);
 assert.deepEqual(options.map(o=>o.attrs.value).sort(),legal.sort(),'every displayed type must be accepted by the settings RPC');
 for(const key of ['server','nas','windows','mac','watch','fridge','washer','sensor','access_control','plug'])
  assert.ok(options.some(o=>o.attrs.value===key));
 assert.ok(options.some(option=>option.attrs.value==='switch'&&option.children[0]==='交换机'));
 assert.ok(options.some(option=>option.attrs.value==='wifi'&&option.children[0]==='无线 AP'));
 component.query='打印机';component.draw(true);
 assert.ok(component.layout.map.has('c'));
 custom.clear();await component.loadCameraLabels();
 component.query='';component.draw(true);
 assert.equal(component.layout.map.get('c').label,'laptop');
 const host=E('main',{},[root]);document.body.appendChild(host);
 component.autoFit=true;component.viewport.clientWidth=1000;component.viewport.clientHeight=700;resize();
 assert.ok(component.layout.width*component.zoom<=978.1);assert.ok(component.layout.height*component.zoom>0,'height flows independently of width fit');
 component.viewport.clientWidth=480;component.viewport.clientHeight=300;resize();
 assert.ok(component.layout.width*component.zoom<=458.1);assert.ok(component.layout.height*component.zoom>0,'tall content stays scrollable instead of squeezing the width');
 component.autoFit=false;component.zoom=.8;component.viewport.scrollLeft=120;component.viewport.scrollTop=100;
 const frozenWidth=component.layoutWidth;component.viewport.clientWidth=700;component.viewport.clientHeight=390;resize();
 assert.equal(component.zoom,.8);assert.equal(component.layoutWidth,frozenWidth,'manual zoom keeps graph coordinates through browser resize');
 const terminal=()=>component.viewport.children[0].children[0].children.find(n=>n.getAttribute?.('data-node')==='c');
 for(const width of [1280,390]){
  component.viewport.clientWidth=width;resize();
  terminal().events.click();
  assert.equal(component.nodePopup.hasAttribute('hidden'),false);
  assert.equal(component.detail.parentNode,component.popupPanel);
  assert.ok(component.popupEditor);
  document.events.keydown({key:'Escape',preventDefault(){}});
  assert.equal(component.nodePopup.hasAttribute('hidden'),true);
  assert.equal(document.events.keydown,undefined);
 }
 delete global.ResizeObserver;
 document.body.style.setProperty('overflow','auto','important');component.viewport.scrollTop=90;component.viewport.scrollLeft=25;component.zoom=.85;component.autoFit=false;
 component.toggleFullscreen();const firstShell=component.fullscreenShell;
 assert.equal(root.parentNode,firstShell);assert.equal(firstShell.open,true);assert.equal(component.fullscreenButton.textContent,'退出全屏');assert.equal(document.body.style.getPropertyValue('overflow'),'hidden');
 assert.equal(component.viewport.scrollTop,0);assert.equal(component.viewport.scrollLeft,0);assert.equal(component.zoom,1);assert.equal(component.zoomLabel.textContent,'100%');
 component.resizeCanvas(true);component.draw(true);assert.equal(component.zoom,1);
 component.scale(.15);assert.equal(component.zoom,1.15);component.fit();assert.ok(component.zoom<=.7);
 component.draw(false);assert.equal(root.parentNode,firstShell);assert.equal(component.viewport.scrollTop,0);
 assert.equal(component.fullscreenTools.getAttribute('aria-expanded'),'false');
 component.fullscreenTools.attrs.click();assert.equal(component.content['tgeek-nettop-tools-open'],true);
 component.openNodePopup();assert.equal(component.detail.parentNode,component.popupPanel);
 assert.equal(document.activeElement,component.detailClose);
 const editor=component.popupEditor;
 const fields=editor.children.filter(n=>n.tag==='p').slice(1,3).map(row=>row.children[0].children[1]);
 fields[0].value='Office camera';fields[1].value='camera';
 component.draw(false);assert.equal(component.popupEditor,editor,'refresh retains draft input');
 await editor.children.find(n=>n.tag==='button').attrs.click();
 assert.deepEqual(custom.get('02:00:00:00:00:01'),{label:'Office camera',icon:'camera',parent:''});
 assert.equal(component.layout.map.get('c').label,'Office camera');
 await labelButton().attrs.click();
 assert.equal(component.layout.map.get('c').info.manual_camera,true);
 assert.equal(component.fullscreenShell,firstShell);
 document.events.keydown({key:'Escape',preventDefault(){}});
 assert.equal(component.fullscreenShell,firstShell);assert.equal(component.detail.parentNode,component.content);
 assert.equal(component.nodePopup.hasAttribute('hidden'),true);
 let prevented=false;document.events.keydown({key:'Escape',preventDefault(){prevented=true;}});assert.ok(prevented);assert.equal(root.parentNode,host);assert.equal(component.fullscreenShell,null);assert.equal(document.body.style.getPropertyPriority('overflow'),'important');assert.equal(document.body.style.getPropertyValue('overflow'),'auto');
 component.toggleFullscreen();const secondShell=component.fullscreenShell;assert.equal(component.zoom,1);firstShell.events.close();assert.equal(component.fullscreenShell,secondShell,'delayed old close event must not close a new fullscreen session');secondShell.close();assert.equal(root.parentNode,host);
 const modalMethod=Node.prototype.showModal;Node.prototype.showModal=null;component.toggleFullscreen();assert.equal(component.fullscreenShell.attrs['aria-modal'],'true');assert.equal(component.fullscreenShell.attrs.open,'');component.toggleFullscreen();Node.prototype.showModal=modalMethod;
 assert.equal(root.parentNode,host);assert.equal(component.viewport.scrollTop,90);assert.equal(component.viewport.scrollLeft,25);assert.equal(component.zoom,.85);assert.equal(component.fullscreenButton.attrs['aria-pressed'],'false');assert.equal(document.events.keydown,undefined);

 component.viewport.scrollTop=125;component.viewport.scrollLeft=57;component.zoom=.7;component.autoFit=false;
 component.lastAttempt=0;let release;wait=new Promise(r=>{release=r;});const task=component.refresh();component.viewport.scrollTop=190;release();await task;wait=null;
 assert.equal(component.viewport.scrollTop,190);assert.equal(component.viewport.scrollLeft,57);assert.equal(component.zoom,.7);
 component.lastAttempt=0;document.hidden=true;await callback();assert.equal(calls,2);document.hidden=false;component.paused=true;await callback();assert.equal(calls,2);component.paused=false;component.details.open=false;await callback();assert.equal(calls,2);component.details.open=true;
 failed=true;await component.refresh();assert.equal(calls,3);assert.ok(component.message.textContent.includes('过期'));assert.ok(component.layout);
 component.data.sampled_at=Date.now()/1000-200;component.draw();assert.equal(component.viewport.children[0].tag,'p');assert.equal(component.detail.children.length,0);
 console.log('PASS: topology cycles/nulls, search ancestors, collapse, injection-safe SVG text, both scroll axes during refresh, width-first zoom/resize, hidden/pause/closed gates and stale expiry; fullscreen entry/exit/Escape, refresh state, fallback, repeated entry and body style restoration');
})().catch(e=>{console.error(e);process.exitCode=1;});
