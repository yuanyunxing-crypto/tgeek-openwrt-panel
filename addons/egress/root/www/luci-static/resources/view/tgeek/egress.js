'use strict';
'require view';
'require fs';
'require poll';

const labels={inferred:'路由推算',pending:'待确认',observed:'已观测'};
const roles={egress_candidate:'出口候选',tunnel:'VPN／隧道',upstream_next_hop:'桥接上联下一跳',internal_or_unknown:'内网／用途待确认',unknown:'用途待确认'};
const items=v=>Array.isArray(v)?v.filter(x=>x!==null&&x!==undefined):[];
const records=v=>items(v).filter(x=>typeof x==='object'&&!Array.isArray(x));
const str=v=>typeof v==='string'?v:'';
const when=v=>Number.isFinite(v)?new Date(v*1000).toLocaleString():'未提供';
function parse(r){if(!r||r.code!==0)throw Error('采集命令执行失败');const d=JSON.parse(r.stdout);if(!d||typeof d!=='object')throw Error('采集响应格式异常');return d;}
return view.extend({
 handleSaveApply:null,handleSave:null,handleReset:null,
 load(){return fs.exec('/usr/libexec/tgeek-egress-snapshot',[]).then(parse).catch(()=>({status:'unavailable',reason:'无法读取快照，请检查依赖和访问权限。'}));},
 render(data){
  this.data=data;this.device='';this.source='all';this.paused=false;this.busy=false;
  this.notice=E('p',{'role':'status'});
  this.output=E('div');
  this.deviceSelect=E('select',{'aria-label':'设备筛选',change:e=>{this.device=e.target.value;this.draw(true);}},[E('option',{value:''},'所有观测设备')]);
  const source=E('select',{'aria-label':'记录来源',change:e=>{this.source=e.target.value;this.draw(true);}},[
   E('option',{value:'all'},'全部来源'),E('option',{value:'conntrack'},'系统连接'),E('option',{value:'mihomo'},'Mihomo 业务连接')]);
  const pause=E('button',{class:'cbi-button',click:()=>{this.paused=!this.paused;pause.textContent=this.paused?'恢复刷新':'暂停刷新';}},'暂停刷新');
  const refresh=E('button',{class:'cbi-button',click:()=>this.refresh()},'刷新（快照缓存 15 秒）');
  const reset=E('button',{class:'cbi-button',click:()=>{this.device='';this.deviceSelect.value='';this.draw(true);}},'返回全部设备');
  this.root=E('div',{class:'tgeek-egress'},[
   E('style',{},'.tgeek-egress{max-width:1440px;margin:auto}.tgeek-egress h2{font-size:20px}.tgeek-egress-controls{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0}.tgeek-egress-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:10px}.tgeek-egress-card{border:1px solid #d4dce7;border-radius:9px;padding:12px;overflow-wrap:anywhere}.tgeek-egress-card h3{margin:0 0 8px;font-size:15px}.tgeek-egress-card p{margin:5px 0}.tgeek-egress small{opacity:.8}.tgeek-egress-scroll{max-height:440px;overflow:auto;overscroll-behavior:contain;margin:10px 0;border:1px solid #d4dce7;border-radius:8px}.tgeek-egress table{width:100%;min-width:800px;border-collapse:collapse}.tgeek-egress td,.tgeek-egress th{padding:8px;text-align:left;border-bottom:1px solid #dce1e8;vertical-align:top;max-width:380px;overflow-wrap:anywhere}.tgeek-egress th{position:sticky;top:0;background:var(--background-color,#fff);color:var(--text-color,#334155)}.tgeek-egress-evidence{font-size:12px;min-width:260px}.tgeek-egress-warnings{border-left:3px solid #9c7a36;padding:5px 12px}.tgeek-egress-stale{color:#a6691d}.tgeek-egress details{margin:12px 0}.tgeek-egress summary{cursor:pointer}.tgeek-egress tbody tr:hover{background:rgba(80,110,160,.06)}'),
   E('h2',{},'出口与连接 · TGEEK Egress 0.1.1'),
   E('p',{},'自动发现本机接口与路由；连接结果按证据展示。本页不修改网络、路由、防火墙或代理配置。'),
   E('div',{class:'tgeek-egress-controls'},[this.deviceSelect,source,reset,pause,refresh,E('a',{class:'cbi-button',href:L.url('admin/tgeek/egress_settings')},'显示备注与适配设置')]),
   this.notice,this.output]);
  this.draw();
  poll.add(()=>{if(!this.root.isConnected||document.hidden||this.paused)return Promise.resolve();return this.refresh();},15);
  return this.root;
 },
 async refresh(){
  if(this.busy)return;this.busy=true;
  try{const data=parse(await fs.exec('/usr/libexec/tgeek-egress-snapshot',[]));if(data.status!=='ok')throw Error(str(data.reason)||'本轮不可用');this.data=data;this.error='';}
  catch(e){this.error='本轮采集失败或忙碌；现有数据已过期，不代表当前路径。';}
  finally{this.busy=false;this.draw();}
 },
 draw(reset){
  const d=this.data||{},age=Date.now()/1000-(d.sampled_at||0),stale=!!this.error||d.status!=='ok'||age<0||age>30;
  const expired=age>90||age<0;
  const old=this.output.querySelectorAll('.tgeek-egress-scroll');
  const positions=Array.from(old,n=>[n.scrollTop,n.scrollLeft]);
  const pageX=window.scrollX,pageY=window.scrollY;
  const connections=expired?[]:records(d.connections);
  const filtered=connections.filter(r=>(!this.device||r.device===this.device)&&(this.source==='all'||r.source===this.source));
  this.notice.className=stale?'tgeek-egress-stale':'';
  this.notice.textContent=(stale?'过期／不可用 · ':'')+'采样时间：'+when(d.sampled_at)+' · '+(this.error||str(d.reason)||'每 15 秒按需采样；窗口隐藏或暂停时停止请求')+(expired?' · 过期超过 90 秒，连接结果已隐藏':'');
  const optionValue=this.device;
  this.deviceSelect.replaceChildren(E('option',{value:''},'所有观测设备'),...records(d.devices).map(x=>E('option',{value:str(x.address)},str(x.address))));
  if(optionValue&&!records(d.devices).some(x=>x.address===optionValue))this.deviceSelect.appendChild(E('option',{value:optionValue},optionValue+'（本轮未采到）'));
  this.deviceSelect.value=optionValue; // Keep a manual filter even when the device temporarily disappears.
  const interfaces=records(d.interfaces).map(i=>{
   const title=str(i.remark)?str(i.remark)+' · '+str(i.name):str(i.name)||str(i.device);
   return E('section',{class:'tgeek-egress-card'},[
    E('h3',{},title),E('p',{},(stale?'上次状态：':'')+(i.up===true?'已连接':i.up===false?'未连接':'状态未知')+' · '+(roles[i.role]||roles.unknown)),
    E('p',{},'逻辑接口：'+str(i.name)+' · 设备：'+str(i.device)),E('p',{},'协议：'+(str(i.proto)||'未提供')+' · 类型：'+(str(i.kind)||'未提供')),
    ...records(i.addresses).map(a=>E('p',{},'IPv'+a.family+'：'+str(a.address)+(Number.isFinite(a.prefix)?'/'+a.prefix:'')+' · '+str(a.scope))),
    ...[4,6].map(f=>{const r=records(i.defaults).filter(x=>x.family===f);return E('p',{},'IPv'+f+' 默认路由：'+(r.length?r.map(x=>(x.table==='main'?'主路由表':'策略表 '+str(x.table))+(x.gateway?'，下一跳 '+x.gateway:'，点对点／未提供下一跳')+(Number.isFinite(x.metric)?'，metric '+x.metric:'')).join('；'):'本轮未发现'));}),
    E('small',{},'接口地址不是公网出口检测结果；运营商备注仅作显示。')]);
  });
  const state=r=>(stale?'过期 · ':'')+(labels[r.status]||labels.pending);
  const table=E('div',{class:'tgeek-egress-scroll'},E('table',{},[
   E('thead',{},E('tr',{},['来源／设备','目标／协议','出口接口／设备','判断与依据'].map(t=>E('th',{},t)))),
   E('tbody',{},filtered.length?filtered.map(r=>E('tr',{},[
    E('td',{},[E('strong',{},str(r.device)),E('div',{},r.source==='mihomo'?'Mihomo 业务连接':'系统连接（未等同应用记录）'),E('small',{},'IPv'+r.family+(r.src_port?' · 源端口 '+r.src_port:''))]),
    E('td',{},[E('div',{},str(r.target)),E('small',{},str(r.protocol)+(items(r.chains).length?' · '+items(r.chains).map(str).join(' → '):'')),...(r.outer_endpoint?[E('div',{},'外层候选：'+str(r.outer_endpoint))]:[])]),
    E('td',{},[E('strong',{},state(r)),E('div',{},r.exit_device?str(r.exit_device):'待确认'),E('small',{},items(r.exit_interfaces).map(str).join(' / ')),...(r.exit_role?[E('div',{},roles[r.exit_role]||roles.unknown)]:[])]),
    E('td',{class:'tgeek-egress-evidence'},[E('div',{},str(r.reason)),...items(r.evidence).map(v=>E('div',{},'· '+str(v))),...(Number.isFinite(r.ct_mark)?[E('div',{},'连接 ctmark：0x'+r.ct_mark.toString(16)+'（不等同数据包 mark）')]:[]),E('small',{},'采样：'+when(r.sampled_at))])
   ])):E('tr',{},E('td',{colspan:4},expired?'连接快照已过期，请刷新。':'暂无匹配连接；未经过本机或未采到的连接无法展示。')))
  ]));
  const summaries=E('div',{class:'tgeek-egress-scroll'},(expired?[]:records(d.devices)).map(x=>E('p',{},str(x.address)+' · 推算路径设备：'+(items(x.exits).map(str).join(' / ')||'待确认')+' · 推算 '+(x.inferred||0)+' 条，待确认 '+(x.pending||0)+' 条')));
  const mode=d.mode||{},mwan=d.mwan||{},cap=d.capabilities||{},collection=d.collection||{};
  const notes=E('details',{},[E('summary',{},'能力检测与识别边界'),
   E('p',{},'IPv4 转发：'+(mode.ipv4_forwarding?'开启':'关闭／未知')+' · IPv6 转发：'+(mode.ipv6_forwarding?'开启':'关闭／未知')),
   E('p',{},str(mode.note)),E('p',{},'mwan3：'+(mwan.present?'检测到配置':'未检测到配置')+' · 掩码：'+(Number.isFinite(mwan.mask)?'0x'+mwan.mask.toString(16):'未提供')+' · 检测到标记恢复 IPv4/IPv6：'+!!mwan.restore4+' / '+!!mwan.restore6),
   E('p',{},'Mihomo API：'+str(d.proxy&&d.proxy.status)+'；API 仅支持本机 loopback 的固定 /connections 路径。'),
   ...Object.keys(cap).sort().map(k=>E('p',{},k+'：'+(cap[k]?'可读':'不可用'))),
   E('p',{},'本轮 conntrack 样本：'+(collection.conntrack_records||0)+' · 路由查询：'+(collection.route_queries||0)+' / 8'+(collection.truncated?' · 已截取部分样本':'')),
   E('p',{},'“已观测”仅保留给有实际出接口证据的实现。本版没有安装包级观测器，不产生“已观测”结果。路由推算只代表采样时刻，代理端点候选关联不是 socket 归属证明。'),
   E('p',{},'不采集 OAF 应用记录作为连接证据；不根据节点名称猜 WAN；不查询第三方公网 IP 或运营商；不还原交换机与 AP 物理布线。')]);
  // Details openness is UI state; preserve it across polling redraws.
  const prev=this.output.querySelector('details');if(prev&&prev.open)notes.open=true;
  this.output.replaceChildren(E('div',{class:'tgeek-egress-warnings'},items(d.warnings).map(w=>E('p',{},str(w)))),E('h3',{},'自动发现的接口与默认路由'),E('div',{class:'tgeek-egress-grid'},interfaces),E('h3',{},'设备路径汇总（一个设备可有多个出口）'),summaries,E('h3',{},'连接详情 · '+filtered.length+' 条'),table,notes);
  if(!reset){this.output.querySelectorAll('.tgeek-egress-scroll').forEach((n,i)=>{if(positions[i]){n.scrollTop=positions[i][0];n.scrollLeft=positions[i][1];}});}
  if(window.scrollY!==pageY||window.scrollX!==pageX)window.scrollTo(pageX,pageY);
 }
});
