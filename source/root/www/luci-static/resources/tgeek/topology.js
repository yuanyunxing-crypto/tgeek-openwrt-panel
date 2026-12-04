'use strict';
'require baseclass';
'require fs';
'require poll';

const arr=v=>Array.isArray(v)?v.filter(x=>x!==null&&x!==undefined):[];
const text=v=>typeof v==='string'?v.slice(0,240):'';
const records=v=>arr(v).filter(x=>typeof x==='object'&&!Array.isArray(x));
const kinds={docker_service:'Docker 逻辑组件',upstream:'上联网络（运营商未识别）',docker_network:'Docker 网络',container:'Docker 容器端点',switch_vlan:'交换机 VLAN',switch:'交换机',switch_port:'交换机接口',router:'路由器',bridge:'本机网桥',vlan:'VLAN',port:'网络端口',interface:'逻辑接口',virtual:'虚拟接口',tunnel:'隧道接口',wifi:'本机无线 AP',network_device:'LLDP 邻居',client:'终端',group:'自动发现分组'};
const states={route_estimate:'当前默认路由候选',sampled:'SNMP 本轮可读',local:'本机',up:'接口已连接',down:'接口未连接',associated:'本机无线已关联／已授权',associated_unverified:'本机无线已关联，未确认授权',recent:'邻居表近期应答',neighbor:'本机 LLDP 通告',unavailable:'已配置 · SNMP 未读通',unknown:'状态未确认'};
function normalizeNodes(data){
 const map=new Map();
 for(const n of records(data&&data.nodes).slice(0,192))if(text(n.id)&&!map.has(n.id))map.set(n.id,{...n,id:text(n.id),label:text(n.label)||text(n.id),info:n.info&&typeof n.info==='object'?n.info:{}});
 if(!map.has('router'))map.set('router',{id:'router',kind:'router',label:'OpenWrt · 资料待更新',state:'unknown',info:{}});
 for(const n of map.values()){
  if(n.id==='router'){n.parent=null;continue;}
  let p=text(n.parent),seen=new Set([n.id]),depth=0;
  while(p&&p!=='router'){
   if(!map.has(p)||seen.has(p)||++depth>8){n.parent='router';n.link='reachability';break;}seen.add(p);p=text(map.get(p).parent);
  }
  if(!n.parent||!map.has(n.parent))n.parent='router';
 }
 return [...map.values()];
}
function layoutNodes(nodes,query,hideClients,order,availableWidth=1200,showVirtual=false,logicalView=true){
 // Logical access is a display projection. Keep the original sampled tree intact.
 nodes=nodes.map(n=>({...n,info:{...n.info}}));
 const sourceMap=new Map(nodes.map(n=>[n.id,n]));
 if(logicalView)for(const n of nodes){
  const parent=sourceMap.get(n.parent),access=sourceMap.get(n.info.management_access);
  if(n.kind==='switch'&&parent&&parent.kind==='group'&&access&&access.info.role!=='uplink'){
   n.parent=access.id;n.link='logical';n.evidence='管理地址可达的逻辑接入视图；不证明物理直连。'+text(n.evidence);
  }
 }
 if(logicalView){
  const docker=nodes.filter(n=>n.kind==='docker_network');
  if(docker.length){
   nodes.push({id:'view:docker',parent:'router',kind:'docker_service',label:'Docker',state:'sampled',link:'logical',info:{sources:['本机 Docker 网络清单']},evidence:'逻辑组件；网络和容器端点展开在此，不是物理网口'});
   for(const n of docker){n.info.sampled_parent=n.parent;n.parent='view:docker';}
  }
  const originalCarriers=new Set();
  for(const n of nodes.slice()){
   if(n.info.role==='uplink'){
    const parent=sourceMap.get(n.parent);if(parent&&parent.id!=='router')originalCarriers.add(parent.id);
    n.parent='router';n.link='logical';
    nodes.push({id:'view:upstream:'+n.id,parent:n.id,kind:'upstream',label:'上联网络',state:'route_estimate',link:'logical',info:{},evidence:'当前 main 默认路由对应的逻辑上联；运营商未识别，非实际连接出口'});
   }
   if(n.kind==='tunnel'){n.info.sampled_parent=n.parent;n.parent='router';n.link='logical';}
  }
  for(const n of docker)if(n.info.driver==='bridge'&&n.info.sampled_parent)originalCarriers.add(n.info.sampled_parent);
  for(let i=0;i<8;i++){
   const remove=new Set(nodes.filter(n=>originalCarriers.has(n.id)&&!nodes.some(c=>c.parent===n.id)).map(n=>n.id));
   if(!remove.size)break;nodes=nodes.filter(n=>!remove.has(n.id));
  }
 }
 const map=new Map(nodes.map(n=>[n.id,n])),keep=new Set(['router']);
 const q=query.trim().toLowerCase();
 const suppressed=new Set();
 if(!showVirtual&&!q){
  for(const n of nodes)if((n.kind==='virtual'||n.kind==='tunnel'&&!logicalView)&&!n.info.docker_carrier)suppressed.add(n.id);
  for(let i=0;i<8;i++)for(const n of nodes)if(suppressed.has(n.parent))suppressed.add(n.id);
 }
 for(const n of nodes){
  if(suppressed.has(n.id)||hideClients&&n.kind==='client')continue;
  if(!q||[n.label,n.id,n.info.mac,...arr(n.info.addresses)].join(' ').toLowerCase().includes(q)){
   let p=n;const seen=new Set();while(p&&!seen.has(p.id)){keep.add(p.id);seen.add(p.id);p=map.get(p.parent);}
  }
 }
 let visible=nodes.filter(n=>keep.has(n.id));
 for(let i=0;i<8;i++){
  const parents=new Set(visible.map(n=>n.parent));
  const next=visible.filter(n=>n.kind!=='group'||parents.has(n.id));
  if(next.length===visible.length)break;visible=next;
 }
 const children=new Map(),allChildren=new Map();
 for(const n of nodes)if(n.parent){const a=allChildren.get(n.parent)||[];a.push(n);allChildren.set(n.parent,a);}
 for(const n of visible)if(n.parent){const a=children.get(n.parent)||[];a.push(n);children.set(n.parent,a);}
 for(const a of children.values())a.sort((x,y)=>(order.get(x.id)||0)-(order.get(y.id)||0));
 // Large sibling groups use rows instead of an unbounded horizontal strip.
 // No grouping nodes or network relationships are invented by this layout.
 const roots=children.get('router')||[];
 const endpoints=n=>{const kids=allChildren.get(n.id)||[];return (arr(n.logical).length?1:0)+(['client','switch','wifi','network_device','docker_network','container','docker_service'].includes(n.kind)?1:0)+kids.reduce((sum,k)=>sum+endpoints(k),0);};
 const main=[],side=[];
 for(const n of roots){
  // A root-level unknown group has no observed attachment. Place it in the
  // separate information lane; never draw a cable from the router to it.
  if(logicalView&&(n.info.role==='uplink'||n.kind==='docker_service'||n.kind==='tunnel'))main.push(n);else if(n.kind==='group'||['virtual','tunnel'].includes(n.kind)||endpoints(n)===0)side.push(n);else main.push(n);
 }
 const rank=n=>n.info.role==='uplink'?2:n.kind==='docker_service'?3:n.kind==='tunnel'?4:1;
 main.sort((a,b)=>(logicalView?rank(a)-rank(b):0)||endpoints(b)-endpoints(a)||(order.get(a.id)||0)-(order.get(b.id)||0));
 children.set('router',main);
 const sideWidth=side.length?220:0;
 const columns=Math.max(2,Math.min(6,Math.floor((availableWidth-sideWidth-72)/154)));
 function measure(n){
  const kids=(children.get(n.id)||[]).map(measure);
  if(!kids.length)return {n,kids,width:154,height:82};
  const wrap=kids.length>6,cols=wrap?columns:kids.length;
  const widths=Array(cols).fill(0),heights=[];
  kids.forEach((child,i)=>{const col=i%cols,row=Math.floor(i/cols);widths[col]=Math.max(widths[col],child.width);heights[row]=Math.max(heights[row]||0,child.height);});
  return {n,kids,wrap,cols,widths,heights,width:Math.max(154,widths.reduce((x,y)=>x+y,0)+(wrap?24:0)),height:118+heights.reduce((x,y)=>x+y,0)+Math.max(0,heights.length-1)*28};
 }
 const tree=measure(map.get('router')),positioned=new Map();
 function place(box,left,top,parent,zone='main'){
  const n={...box.n,x:left+box.width/2,y:top+41,zone};
  if(parent&&parent.wrap){
   const bus=parent.left+10,join=n.y-53;
   n.edge='M '+parent.x+' '+(parent.y+49)+' L '+bus+' '+(parent.y+49)+' L '+bus+' '+join+' L '+n.x+' '+join+' L '+n.x+' '+(n.y-33);
  }
  positioned.set(n.id,n);
  box.kids.forEach((child,i)=>{
   const col=i%box.cols,row=Math.floor(i/box.cols);
   const x=left+(box.wrap?24:0)+box.widths.slice(0,col).reduce((a,b)=>a+b,0)+(box.widths[col]-child.width)/2;
   const y=top+118+box.heights.slice(0,row).reduce((a,b)=>a+b+28,0);
   place(child,x,y,{...n,left,wrap:box.wrap},zone);
  });
 }
 const topOffset=0,mainWidth=tree.width;
 place(tree,20,38);
 const zones=[{x:8,y:8,width:mainWidth+24,height:tree.height+46+topOffset,label:logicalView?'逻辑接入图 · 不是物理布线图':'采集关系 · 按读取依据连接'}];
 let width=mainWidth+40,height=tree.height+62+topOffset;
 if(side.length){
  const boxes=side.map(measure),w=Math.max(220,...boxes.map(b=>b.width));
  const left=mainWidth+64;let y=38;
  for(const box of boxes){place(box,left+(w-box.width)/2,y,null,'side');const head=positioned.get(box.n.id);head.edgeHidden=true;y+=box.height+30;}
  zones.push({x:left-12,y:8,width:w+24,height:y-12,label:'其他接口 / 待定位信息 · 非布线'});
  width=left+w+20;height=Math.max(height,y+8);
 }
 return {nodes:[...positioned.values()],width:Math.max(500,width),height:Math.max(240,height),map:positioned,zones,hiddenVirtual:suppressed.size};
}
function svg(tag,attrs,children){
 const n=document.createElementNS('http://www.w3.org/2000/svg',tag);
 for(const [key,value]of Object.entries(attrs||{}))n.setAttribute(key,String(value));
 for(const child of children||[])n.appendChild(typeof child==='string'?document.createTextNode(child):child);
 return n;
}
const iconPaths={upstream:'M8 25h17a6 6 0 0 0 1-12 10 10 0 0 0-19-2 7 7 0 0 0 1 14z',router:'M3 8h26v14H3z M8 13h3m4 0h3m4 0h3 M8 22v4m16-4v4',bridge:'M2 9h28v13H2z M7 14h3m4 0h3m4 0h3 M7 18h3m4 0h3m4 0h3',port:'M8 3h16v23H8z M11 7h10v8H11z M11 20h10',vlan:'M16 2L29 9v14l-13 7L3 23V9z M3 9l13 7 13-7 M16 16v14',wifi:'M3 10q13-12 26 0 M7 15q9-8 18 0 M12 20q4-4 8 0 M16 25h0',client:'M3 4h26v19H3z M16 23v6 M9 29h14',network_device:'M2 9h28v13H2z M7 15h3m4 0h3m4 0h3',group:'M4 4h9v7H4z M20 20h9v7h-9z M4 20h9v7H4z M8 11v5h16v4 M8 16v4',interface:'M6 6h20v20H6z M11 11h10v10H11z',tunnel:'M2 17q0-14 14-14t14 14 M5 17v12m22-12v12 M11 18h10v10H11z',virtual:'M5 4h22v23H5z M9 9h14m-14 5h14m-14 5h14'};
function makeIcon(kind){return svg('path',{d:iconPaths[kind==='switch'?'bridge':kind==='switch_vlan'?'vlan':kind==='docker_network'||kind==='docker_service'?'bridge':kind==='switch_port'?'port':kind]||iconPaths.client,fill:'none',stroke:'#3864a6','stroke-width':1.7,'stroke-linecap':'round','stroke-linejoin':'round'});}
return baseclass.extend({
 render(){
  if(this.root)return this.root;
  this.zoom=1;this.logicalView=true;this.showVirtual=false;this.query='';this.hideClients=false;this.selected='router';this.order=new Map();this.nextOrder=0;this.lastAttempt=0;this.busy=false;this.paused=false;
  this.viewport=E('div',{class:'tgeek-nettop-viewport'});this.detail=E('div',{class:'tgeek-nettop-detail'});this.message=E('small',{'role':'status'});this.zoomLabel=E('span',{},'100%');
  this.search=E('input',{type:'search',placeholder:'搜索名称、IP、MAC','aria-label':'搜索拓扑设备',input:e=>{this.query=e.target.value;this.draw(true);}});
  this.pauseButton=E('button',{class:'cbi-button',click:()=>{this.paused=!this.paused;this.pauseButton.textContent=this.paused?'恢复刷新':'暂停刷新';}},'暂停刷新');
  this.modeButton=E('button',{class:'cbi-button',type:'button',click:()=>{this.logicalView=!this.logicalView;this.modeButton.textContent=this.logicalView?'查看采集关系':'查看逻辑接入图';this.draw(true);}},'查看采集关系');
  this.virtualButton=E('button',{class:'cbi-button',type:'button','aria-pressed':'false',click:()=>{this.showVirtual=!this.showVirtual;this.virtualButton.textContent=this.showVirtual?'收起虚拟接口':'显示虚拟接口';this.virtualButton.setAttribute('aria-pressed',String(this.showVirtual));this.draw(true);}},'显示虚拟接口');
  this.fullscreenButton=E('button',{class:'cbi-button',type:'button','aria-pressed':'false',click:()=>this.toggleFullscreen()},'全屏查看');
  this.foldButton=E('button',{class:'cbi-button',click:()=>{this.hideClients=!this.hideClients;this.foldButton.textContent=this.hideClients?'展开终端':'收起终端';this.draw(true);}},'收起终端');
  this.details=E('details',{open:''},[E('summary',{},'网络拓扑 · 自动发现'),
   E('div',{class:'tgeek-nettop-toolbar'},[this.search,E('button',{class:'cbi-button',click:()=>this.scale(-.15)},'－'),this.zoomLabel,E('button',{class:'cbi-button',click:()=>this.scale(.15)},'＋'),E('button',{class:'cbi-button',click:()=>this.fit()},'适应画布'),this.fullscreenButton,this.modeButton,this.virtualButton,this.foldButton,this.pauseButton,E('button',{class:'cbi-button',click:()=>this.refresh()},'刷新')]),
   this.message,this.viewport,this.detail,
   E('small',{class:'tgeek-nettop-legend'},'实线：接口成员、本机无线关联或 LLDP 邻居；虚线：接入网络推断／端口下游，非物理直连证明。右侧信息区不表示上联布线。'),
   E('details',{class:'tgeek-nettop-notes'},[E('summary',{},'来源与识别范围'),this.notes=E('div'),E('a',{href:'https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/blob/main/TGEEK-Panel-1.8.3-Install.md#switch',target:'_blank',rel:'noopener noreferrer'},'交换机只读接入说明（无需手动配置层级）')])]);
  this.root=E('section',{class:'tgeek-nettop'},[
   E('style',{},'.tgeek-nettop{border:1px solid #d4dce7;border-radius:10px;padding:12px;margin:10px 0;font-size:12px;min-width:0}.tgeek-nettop-fullscreen{position:fixed;inset:0;width:100vw;height:100vh;height:100dvh;max-width:none;max-height:none;margin:0;padding:12px;border:0;box-sizing:border-box;background:#fff;color:#334155;z-index:2147483647;overflow:auto}.tgeek-nettop-fullscreen::backdrop{background:#fff}.tgeek-nettop-fullscreen>.tgeek-nettop{display:flex;flex-direction:column;height:100%;min-height:0;box-sizing:border-box;margin:0}.tgeek-nettop-fullscreen>.tgeek-nettop>details[open]{display:flex;flex-direction:column;min-height:0;flex:1}.tgeek-nettop-fullscreen .tgeek-nettop-viewport{flex:1;height:auto!important;min-height:140px}.tgeek-nettop-fullscreen .tgeek-nettop-detail{max-height:90px;overflow:auto;flex-shrink:0}.tgeek-nettop-fullscreen .tgeek-nettop-notes{max-height:100px;overflow:auto;flex-shrink:0}.tgeek-nettop-fullscreen .tgeek-nettop-toolbar{flex-shrink:0}.tgeek-nettop summary{cursor:pointer;font-weight:600;font-size:14px}.tgeek-nettop-toolbar{display:flex;align-items:center;gap:7px;flex-wrap:wrap;margin:12px 0}.tgeek-nettop-toolbar input{max-width:280px;min-width:180px}.tgeek-nettop-toolbar button{font-size:12px}.tgeek-nettop-viewport{height:390px;overflow:auto;position:relative;border:1px solid #e0e7f0;border-radius:9px;background:#fff;overscroll-behavior:contain;margin:8px 0;touch-action:pan-x pan-y}.tgeek-nettop-viewport svg{display:block;margin:0 auto;max-width:none!important}.tgeek-nettop-detail{border:1px solid #e0e7f0;border-radius:8px;padding:9px;display:flex;gap:12px;flex-wrap:wrap;overflow-wrap:anywhere}.tgeek-nettop-detail strong{font-size:13px}.tgeek-nettop-legend{display:block;margin-top:8px;opacity:.8}.tgeek-nettop-notes{margin-top:9px}.tgeek-nettop-notes summary{font-size:12px}.tgeek-nettop-notes small{display:block;margin:5px 0}.tgeek-nettop [data-node]{cursor:pointer;outline:none}.tgeek-nettop [data-node]:focus rect,.tgeek-nettop [data-node]:hover rect{stroke:#2f5496;stroke-width:2}@media(max-width:650px){.tgeek-nettop-viewport{height:340px}.tgeek-nettop-toolbar{gap:5px}}'),this.details]);
  this.details.addEventListener('toggle',()=>{if(this.details.open&&!document.hidden)this.refresh();});
  poll.add(()=>{if(!this.root.isConnected||!this.details.open||this.paused||document.hidden)return Promise.resolve();return this.refresh();},30);
  this.message.textContent='正在读取本机网络与可选交换机关系…';this.viewport.replaceChildren(E('p',{},'首次采集可能需要数秒，请稍候。'));
  if(!document.hidden)this.startup=this.refresh();
  return this.root;
 },
 toggleFullscreen(){
  if(this.fullscreenShell){this.exitFullscreen();return;}
  const parent=this.root.parentNode;if(!parent)return;
  const left=this.viewport.scrollLeft,top=this.viewport.scrollTop;
  this.fullscreenPlaceholder=E('span',{hidden:''});parent.insertBefore(this.fullscreenPlaceholder,this.root);
  this.fullscreenShell=E('dialog',{class:'tgeek-nettop-fullscreen','aria-label':'网络拓扑全屏查看'});
  this.pageOverflow={value:document.body.style.getPropertyValue('overflow'),priority:document.body.style.getPropertyPriority('overflow')};
  document.body.appendChild(this.fullscreenShell);this.fullscreenShell.appendChild(this.root);
  this.details.open=true;document.body.style.setProperty('overflow','hidden');
  this.fullscreenKeydown=e=>{
   if(e.key==='Escape'){e.preventDefault();this.exitFullscreen();}
   else if(e.key==='Tab'){
    const controls=[...this.root.querySelectorAll('button,input,select,a[href],summary,[tabindex="0"]')].filter(n=>n.getClientRects().length&&!n.disabled);
    if(!controls.length)return;
    const first=controls[0],last=controls[controls.length-1];
    if(e.shiftKey&&(document.activeElement===first||!this.root.contains(document.activeElement))){e.preventDefault();last.focus();}
    else if(!e.shiftKey&&(document.activeElement===last||!this.root.contains(document.activeElement))){e.preventDefault();first.focus();}
   }
  };
  document.addEventListener('keydown',this.fullscreenKeydown);
  const shell=this.fullscreenShell;
  shell.addEventListener('cancel',e=>{e.preventDefault();if(this.fullscreenShell===shell)this.exitFullscreen();});
  shell.addEventListener('close',()=>{if(this.fullscreenShell===shell)this.exitFullscreen();});
  try{if(typeof this.fullscreenShell.showModal==='function')this.fullscreenShell.showModal();else throw Error('unsupported');}
  catch(e){this.fullscreenShell.setAttribute('open','');this.fullscreenShell.setAttribute('role','dialog');this.fullscreenShell.setAttribute('aria-modal','true');}
  this.fullscreenButton.textContent='退出全屏';this.fullscreenButton.setAttribute('aria-pressed','true');this.fullscreenButton.focus({preventScroll:true});
  this.viewport.scrollLeft=left;this.viewport.scrollTop=top;
 },
 exitFullscreen(){
  const shell=this.fullscreenShell;if(!shell)return;this.fullscreenShell=null;
  const left=this.viewport.scrollLeft,top=this.viewport.scrollTop;
  const marker=this.fullscreenPlaceholder;
  if(marker&&marker.parentNode){marker.parentNode.insertBefore(this.root,marker);marker.remove();}
  document.removeEventListener('keydown',this.fullscreenKeydown);this.fullscreenKeydown=null;
  if(typeof shell.close==='function'&&shell.open)shell.close();shell.remove();
  if(this.pageOverflow.value)document.body.style.setProperty('overflow',this.pageOverflow.value,this.pageOverflow.priority);else document.body.style.removeProperty('overflow');
  this.fullscreenButton.textContent='全屏查看';this.fullscreenButton.setAttribute('aria-pressed','false');this.fullscreenButton.focus({preventScroll:true});
  this.viewport.scrollLeft=left;this.viewport.scrollTop=top;
 },
 async refresh(){
  if(this.busy||Date.now()-this.lastAttempt<30000)return;this.busy=true;this.lastAttempt=Date.now();
  try{
   const r=await fs.exec('/usr/libexec/tgeek-panel-topology',[]);const data=r&&r.code===0?JSON.parse(r.stdout):null;
   if(!data||data.status!=='ok')throw Error('unavailable');this.data=data;this.error='';
  }catch(e){this.error='本轮拓扑不可读，保留旧资料并标记过期；其他监控不受影响。';}
  finally{this.busy=false;this.draw(!this.layout);}
 },
 draw(autoFit){
  const age=this.data&&Number.isFinite(this.data.sampled_at)?Date.now()/1000-this.data.sampled_at:Infinity;
  const stale=!!this.error||age<0||age>60,expired=age<0||age>120;
  this.message.textContent=(stale?'过期／不可用 · ':'')+(this.error||'只读自动发现 · 不手动配置层级')+' · 采样：'+(this.data&&Number.isFinite(this.data.sampled_at)?new Date(this.data.sampled_at*1000).toLocaleString():'未提供');
  if(expired){this.viewport.replaceChildren(E('p',{},this.busy?'正在读取本机网络关系…':'暂无有效拓扑，请等待采集或刷新。'));this.detail.replaceChildren();return;}
  const nodes=normalizeNodes(this.data);
  for(const n of nodes)if(!this.order.has(n.id))this.order.set(n.id,this.nextOrder++);
  if(this.order.size>2048){const ids=new Set(nodes.map(n=>n.id));for(const id of this.order.keys())if(!ids.has(id))this.order.delete(id);}
  const left=this.viewport.scrollLeft,top=this.viewport.scrollTop;
  this.layout=layoutNodes(nodes,this.query,this.hideClients,this.order,this.viewport.clientWidth||1200,this.showVirtual,this.logicalView);
  this.paint();if(autoFit)this.fit();else{this.viewport.scrollLeft=left;this.viewport.scrollTop=top;}
  if(!nodes.some(n=>n.id===this.selected))this.selected='router';this.showDetail();
  const cap=this.data.capabilities&&typeof this.data.capabilities==='object'?this.data.capabilities:{};
  this.notes.replaceChildren(...arr(this.data.warnings).map(w=>E('small',{},text(w))),E('small',{},'显示 '+this.layout.nodes.length+' 个图示节点 · 采集节点 '+nodes.length+' 个'+(this.layout.hiddenVirtual?' · 已收起 '+this.layout.hiddenVirtual+' 个虚拟/隧道节点':'')+(this.data.partial?' · 部分数据达到采集上限':'')),...Object.keys(cap).sort().map(k=>E('small',{},k+'：'+(cap[k]?'本轮可读':'未提供／不可用'))));
 },
 paint(){
  if(!this.layout)return;
  const z=this.zoom,l=this.layout;
  this.zoomLabel.textContent=Math.round(z*100)+'%';
  const drawing=svg('svg',{viewBox:'0 0 '+l.width+' '+l.height,width:Math.round(l.width*z),height:Math.round(l.height*z),role:'img','aria-label':'仅展示采集可见关系的自动网络拓扑'});
  for(const zone of l.zones||[]){
   drawing.appendChild(svg('rect',{x:zone.x,y:zone.y,width:zone.width,height:zone.height,rx:12,fill:zone===l.zones[0]?'#fbfdff':'#f8fafc',stroke:'#e7edf5'}));
   drawing.appendChild(svg('text',{x:zone.x+12,y:zone.y+19,'font-size':11,fill:'#6b7c93'},[zone.label]));
  }
  for(const n of l.nodes){const p=l.map.get(n.parent);if(!p||n.edgeHidden)continue;
   const certain=['local','membership','wireless','lldp'].includes(n.link);
   drawing.appendChild(svg('path',{d:n.edge||'M '+p.x+' '+(p.y+26)+' C '+p.x+' '+(p.y+70)+', '+n.x+' '+(n.y-64)+', '+n.x+' '+(n.y-32),fill:'none',stroke:certain?'#a6c8ee':'#b8c3d2','stroke-width':1.6,...(!certain?{'stroke-dasharray':'5 5'}:{})}));
  }
  for(const n of l.nodes){
   const g=svg('g',{transform:'translate('+(n.x-64)+' '+(n.y-33)+')','data-node':n.id,tabindex:0,role:'button','aria-label':n.label});
   g.appendChild(svg('rect',{x:0,y:0,width:128,height:82,rx:9,fill:'#fff',stroke:this.selected===n.id?'#2f5496':'#e0e7f0','stroke-width':this.selected===n.id?2:1}));
   const icon=svg('g',{transform:'translate(48 6)'});icon.appendChild(makeIcon(n.kind));g.appendChild(icon);
   const color=['local','up','associated','sampled'].includes(n.state)?'#4fa77b':n.state==='recent'||n.state==='neighbor'?'#669bd3':'#aeb7c3';
   g.appendChild(svg('circle',{cx:108,cy:12,r:4,fill:color}));
   g.appendChild(svg('text',{x:64,y:53,'text-anchor':'middle','font-size':11,fill:'#334155'},[(n.label+(n.kind==='switch'&&n.state==='unavailable'?' · 未读通':'')).slice(0,19)]));
   const sub=n.kind==='switch'?(arr(n.info.addresses)[0]||'管理 IP 未提供'):n.kind==='upstream'?'运营商未识别':n.kind==='client'||n.kind==='container'?(arr(n.info.addresses)[0]||n.info.mac||'地址未提供'):(kinds[n.kind]||'设备');
   g.appendChild(svg('text',{x:64,y:70,'text-anchor':'middle','font-size':9,fill:'#7b8795'},[text(sub).slice(0,22)]));
   g.appendChild(svg('title',{},[n.label+' · '+(states[n.state]||states.unknown)+' · '+text(n.evidence)]));
   const select=()=>{this.selected=n.id;const left=this.viewport.scrollLeft,top=this.viewport.scrollTop;this.paint();this.viewport.scrollLeft=left;this.viewport.scrollTop=top;this.showDetail();};
   g.addEventListener('click',select);g.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();select();}});drawing.appendChild(g);
  }
  this.viewport.replaceChildren(drawing);
 },
 fit(){
  if(!this.layout)return;
  const width=this.viewport.clientWidth||900;this.zoom=Math.max(.12,Math.min(1,(width-25)/this.layout.width));this.paint();
  this.viewport.scrollTop=0;this.viewport.scrollLeft=Math.max(0,(this.layout.map.get('router').x*this.zoom-width/2));
 },
 scale(delta){
  if(!this.layout)return;
  const old=this.zoom,left=this.viewport.scrollLeft,top=this.viewport.scrollTop,w=this.viewport.clientWidth||900,h=this.viewport.clientHeight||390;
  this.zoom=Math.max(.12,Math.min(2,this.zoom+delta));this.paint();this.viewport.scrollLeft=(left+w/2)/old*this.zoom-w/2;this.viewport.scrollTop=(top+h/2)/old*this.zoom-h/2;
 },
 showDetail(){
  const n=this.layout&&this.layout.map.get(this.selected);if(!n){this.detail.replaceChildren(E('span',{},'点击节点查看来源与连接依据'));return;}
  const i=n.info;
  const info=[E('strong',{},n.label),E('span',{},(kinds[n.kind]||'设备')+' · '+(states[n.state]||states.unknown)),E('span',{},'依据：'+(text(n.evidence)||'未提供'))];
  if(n.kind==='switch'&&!text(i.management_interface))info.push(E('span',{},'管理地址绑定接口：未提供（不能推测专用管理口）'));
  if(n.kind==='switch'&&Number.isFinite(i.management_iftype))info.push(E('span',{},'管理接口类型：'+(i.management_iftype===53?'逻辑接口':i.management_iftype===6?'以太网接口':'ifType '+i.management_iftype)+'；不代表专用管理物理口'));
  if(i.mac)info.push(E('span',{},'MAC：'+text(i.mac)));
  if(arr(i.addresses).length)info.push(E('span',{},'地址：'+arr(i.addresses).map(text).join(' / ')));
  for(const [key,label]of [['ports','VLAN 成员接口'],['untagged_ports','无标签接口'],['default_candidates','当前默认路由候选（非实际出口）']])if(arr(i[key]).length)info.push(E('span',{},label+'：'+arr(i[key]).map(text).join(' / ')));
  if(arr(i.management_interfaces).length)info.push(E('span',{},'管理地址邻居接口：'+arr(i.management_interfaces).map(text).join(' / ')));
  if(arr(i.sources).length)info.push(E('span',{},'来源：'+arr(i.sources).map(text).join(' / ')));
  for(const [key,label]of [['model','型号'],['local_port','本机接口'],['remote_port','LLDP 远端端口'],['description','邻居描述'],['device_kind','内核类型'],['management_interface','管理地址绑定接口'],['management_ifindex','管理接口 ifIndex'],['driver','Docker 驱动'],['attachment','Docker 接入位置']])if(text(i[key]))info.push(E('span',{},label+'：'+text(i[key])));
  for(const [key,label]of [['speed_mbps','接口速率 Mbps'],['rx_bytes','累计接收字节'],['tx_bytes','累计发送字节'],['switch_candidates','交换机候选数'],['pvid','端口 PVID']])if(Number.isFinite(i[key]))info.push(E('span',{},label+'：'+i[key]));
  if(Number.isFinite(i.vlan))info.push(E('span',{},'VLAN：'+i.vlan));
  this.detail.replaceChildren(...info);
 }
});
