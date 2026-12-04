'use strict';
'require baseclass';
'require request';
'require fs';
'require poll';

// Independent addon: never reads/modifies another include's counters or DOM.
const label = v => typeof v === 'string' ? v.slice(0, 240) : '';
const number = v => typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null;
const list = v => Array.isArray(v) ? v.filter(x=>x!==null&&x!==undefined) : [];
function bytes(v) {
    if (number(v) === null) return '—';
    const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB'];
    let i=0;
    while (v>=1024 && i<4) { v/=1024; i++; }
    return v.toFixed(i ? 2 : 0)+' '+units[i];
}
function rate(v) { return number(v) === null ? '—' : (v*8/1e6).toFixed(2)+' Mbps'; }
function route(c) {
    const chain=list(c.chains).filter(x=>typeof x==='string' && x);
    if (!chain.length) return ['未识别策略','未识别节点'];
    const node=chain[0];
    return [chain.length>1 ? chain.slice(1).reverse().join(' → ') : node,
        node==='DIRECT' ? 'DIRECT（Mihomo 直连）' : node==='REJECT' ? 'REJECT（拒绝）' : node];
}
// In-memory, session-only stale cache. Empty valid frames clear data immediately.
function providerFrame(previous, outcome, rows, now) {
    const old = previous || {rows:[],at:null,seen:false};
    if (outcome === 'ok') return {rows,at:now,seen:true,status:'ok'};
    if (outcome === 'absent') return {rows:[],at:null,seen:false,status:'absent'};
    const fresh = old.at !== null && now >= old.at && now - old.at <= 90000;
    return {...old, status:fresh?'stale':'error', rows:fresh?old.rows.map(r=>({...r,ur:null,dr:null,stale:true})):[]};
}
function providerLabel(title, frame) {
    if (!frame || frame.status === 'absent') return title+'：未安装或接口不存在';
    if (frame.status === 'ok') return title+'：'+(frame.rows.length?frame.rows.length+' 条观测记录':'本轮无记录');
    return title+'：采集暂不可用'+(frame.status==='stale'?'，上次有效数据 '+new Date(frame.at).toLocaleTimeString():'，等待恢复');
}
function proxyRows(snapshot, previous) {
    if (!snapshot || snapshot.status!=='ok') {
        previous.at=null; previous.items=new Map(); return [];
    }
    const now=number(snapshot.at);
    const dt=now!==null && previous.at!==null ? now-previous.at : 0;
    const next=new Map();
    const rows=list(snapshot.connections).map(c=>{
        const key=label(c.id)+'|'+label(c.start), old=previous.items.get(key);
        const up=number(c.up), down=number(c.down);
        let ur=null, dr=null;
        if(dt>0 && dt<=60 && old && up!==null && down!==null && up>=old.up && down>=old.down) {
            ur=(up-old.up)/dt; dr=(down-old.down)/dt;
        }
        if(up!==null && down!==null) next.set(key,{up,down});
        const [policy,node]=route(c);
        return {source:'proxy',connectionId:label(c.id),started:label(c.start),ip:label(c.ip)||'来源未知',mac:'',name:'',app:'未关联应用',
            rule:label(c.rule)+(c.payload?' · '+label(c.payload):''),policy,node,
            target:label(c.host)||label(c.target)||'未提供',protocol:label(c.protocol),
            count:1,up,down,ur,dr};
    });
    previous.at=now; previous.items=next;
    return rows;
}
function oafRows(data, users) {
    const lookup=new Map(users.map(u=>[label(u.mac).toLowerCase(),u]));
    return list(data && data.list).map(c=>{
        const mac=label(c.mac).toLowerCase(), u=lookup.get(mac)||{};
        return {source:'oaf',ip:label(c.ip)||label(u.ip)||'',mac,name:label(c.nickname)||label(c.hostname)||label(u.hostname),
            app:label(c.name)||label(c.appname)||'App '+(c.id||c.appid||'未识别'),
            rule:'OAF 应用记录',policy:'未提供连接级策略',node:'未提供出口／节点',
            target:'OAF 此接口未提供',protocol:'',count:null,up:null,down:null,ur:null,dr:null};
    });
}
// Default rank is observed current upload + download rate, never connection count.
function deviceSummary(rows) {
    const groups=new Map();
    for(const r of rows) {
        const key=r.ip||r.mac||'来源未知';
        const g=groups.get(key)||{key,name:r.name||'',count:0,up:0,down:0,byteSamples:0,ur:0,dr:0,rateSamples:0,apps:new Map()};
        if(!g.name&&r.name)g.name=r.name;
        g.count++;
        if(number(r.up)!==null&&number(r.down)!==null){g.up+=r.up;g.down+=r.down;g.byteSamples++;}
        if(number(r.ur)!==null&&number(r.dr)!==null){g.ur+=r.ur;g.dr+=r.dr;g.rateSamples++;}
        const app=r.source==='oaf'?r.app:r.rule||'未识别规则';g.apps.set(app,(g.apps.get(app)||0)+1);
        groups.set(key,g);
    }
    return [...groups.values()].sort((a,b)=>Number(b.rateSamples>0)-Number(a.rateSamples>0)||
        (b.ur+b.dr)-(a.ur+a.dr)||(b.up+b.down)-(a.up+a.down)||b.count-a.count||a.key.localeCompare(b.key));
}
function rankChart(rows,source,all,select) {
    const ranked=deviceSummary(rows),shown=ranked.slice(0,all?128:8);
    if(!shown.length)return E('p',{},'暂无可用设备记录。');
    const known=shown.filter(g=>g.rateSamples),maxRate=Math.max(1,...known.map(g=>g.dr+g.ur));
    const maxCount=Math.max(1,...shown.map(g=>g.count));
    return E('div',{class:'tgfm-rank'},shown.map((g,i)=>{
        const apps=[...g.apps].sort((a,b)=>b[1]-a[1]).map(x=>x[0]);
        const observed=g.rateSamples>0;
        const value=source!=='proxy'?g.count:observed?g.ur+g.dr:null;
        const maximum=source!=='proxy'?maxCount:maxRate;
        const downWidth=source!=='proxy'?100*g.count/maximum:observed?100*g.dr/maximum:0;
        const upWidth=source==='proxy'&&observed?100*g.ur/maximum:0;
        return E('button',{class:'tgfm-rank-row',type:'button',title:'点击筛选 '+g.key,click:()=>select(g.key)},[
            E('span',{class:'tgfm-rank-number'},String(i+1)),
            E('span',{class:'tgfm-rank-label'},[E('strong',{},g.name||g.key),E('small',{},g.name?g.key:apps[0]||'未识别')]),
            E('span',{class:'tgfm-rank-plot'},[
                E('span',{class:'tgfm-rank-track'},[
                    E('span',{class:'tgfm-down',style:'width:'+Math.min(100,downWidth)+'%'}),
                    E('span',{class:'tgfm-up',style:'width:'+Math.min(100,upWidth)+'%'})]),
                E('small',{},source==='oaf'?g.count+' 条应用记录':source==='system'?g.count+' 条系统连接':observed?'↓ '+rate(g.dr)+'  ↑ '+rate(g.ur):'等待可比较的实时样本')]),
            E('span',{class:'tgfm-rank-value'},source!=='proxy'?g.count+' 条':rate(value))]);
    }));
}
function distribution(rows,source) {
    const groups=new Map();
    for(const r of rows){const key=source==='oaf'?r.app:r.rule||'未识别规则';groups.set(key,(groups.get(key)||0)+1);}
    const all=[...groups].sort((a,b)=>b[1]-a[1]);
    const shown=all.slice(0,5), other=all.slice(5).reduce((sum,x)=>sum+x[1],0);
    if(other)shown.push(['其他',other]);
    return shown;
}
function donut(rows,source) {
    const data=distribution(rows,source), total=data.reduce((sum,x)=>sum+x[1],0);
    if(!total)return E('p',{},'暂无可用分布数据。');
    const colors=['#5b9bea','#9270df','#70b39f','#e4b76a','#da8d9b','#a5afbd'];
    const drawing=svg('svg',{viewBox:'0 0 280 220',role:'img','aria-label':'应用或规则记录占比',class:'tgfm-donut'});
    let offset=0;
    data.forEach(([name,count],i)=>{
        const fraction=count/total, arc=svg('circle',{cx:140,cy:105,r:66,fill:'none',stroke:colors[i],'stroke-width':25,
            'stroke-dasharray':(fraction*414.69)+' '+(414.69-fraction*414.69),'stroke-dashoffset':-offset*414.69,transform:'rotate(-90 140 105)'});
        arc.appendChild(svg('title',{},[name+' · '+count+' 条 · '+(fraction*100).toFixed(1)+'%']));drawing.appendChild(arc);offset+=fraction;
    });
    drawing.appendChild(svg('text',{x:140,y:103,'text-anchor':'middle',fill:'currentColor','font-size':25,'font-weight':600},[String(total)]));
    drawing.appendChild(svg('text',{x:140,y:124,'text-anchor':'middle',fill:'currentColor','font-size':12},[source==='oaf'?'应用记录':'当前连接']));
    return E('div',{class:'tgfm-donut-wrap'},[drawing,E('div',{class:'tgfm-legend'},data.map(([name,count],i)=>E('div',{title:name},[
        E('span',{class:'tgfm-swatch',style:'background:'+colors[i]}),E('span',{},name),E('strong',{},(count/total*100).toFixed(0)+'%')])))]);
}
function dnsNumber(v) {
    if(v===null||v===undefined||v===''||typeof v==='boolean')return null;
    const n=Number(v);return Number.isFinite(n)&&n>=0?n:null;
}
function dnsState(data) {
    const stats=data&&data.stats&&!data.stats.error?data.stats:null;
    const top=data&&data.top&&!data.top.error?data.top:null;
    const metrics=stats?[
        ['DNS 请求',dnsNumber(stats.total_queries),''],['平均响应',dnsNumber(stats.avg_latency_ms),'ms'],
        ['拦截率',dnsNumber(stats.blocked_percentage),'%'],['已拦截',dnsNumber(stats.blocked_queries),''],
        ['缓存命中',dnsNumber(stats.cached_queries),''],['实时 QPS',dnsNumber(stats.qps),'']
    ].filter(x=>x[1]!==null):[];
    const clean=(items,key)=>list(items).filter(x=>label(x&&x[key])&&dnsNumber(x.count)!==null)
        .map(x=>({name:label(x[key]),count:dnsNumber(x.count)})).sort((a,b)=>b.count-a.count).slice(0,8);
    const domains=clean(top&&top.top_domains,'domain'),clients=clean(top&&top.top_clients,'client_ip');
    return {visible:!!(metrics.length||domains.length||clients.length),metrics,domains,clients,
        qps:stats?dnsNumber(stats.qps):null};
}
function enabledSources(rows) {
    return [['proxy','Nikki / Mihomo 连接'],['system','系统连接与出口'],['oaf','OAF 应用记录']].filter(([key])=>rows.some(r=>r.source===key));
}
function dnsRanking(title,items,color) {
    const max=Math.max(1,...items.map(i=>i.count));
    return E('section',{class:'tgfm-chart-card'},[
        E('strong',{},title),E('div',{class:'tgfm-dns-ranks'},items.map(item=>E('div',{class:'tgfm-dns-row',title:item.name},[
            E('span',{},item.name),E('strong',{},item.count.toLocaleString()),
            E('div',{class:'tgfm-dns-track'},E('span',{style:'display:block;height:6px;border-radius:4px;background:'+color+';width:'+(item.count/max*100)+'%'}))])))
    ]);
}
function dnsPanel(state,history) {
    if(!state.visible)return null;
    const nodes=[E('div',{class:'tgfm-rank-heading'},[E('strong',{},'MosDNS · DNS 访问统计'),E('small',{},(state.stale?'上次有效数据 · ':'本机只读 · ')+'DNS 查询不是网页访问次数')]),
        E('div',{class:'tgfm-metrics'},state.metrics.map(([name,value,unit])=>E('div',{class:'tgfm-metric'},[
            E('small',{},name),E('strong',{},unit?(value.toFixed(unit==='ms'?1:2)+' '+unit):value.toLocaleString())])))];
    if(history.filter(x=>x.qps!==null).length>1){
        const max=Math.max(1,...history.filter(x=>x.qps!==null).map(x=>x.qps));
        const chart=svg('svg',{viewBox:'0 0 900 90',style:'width:100%;height:90px',role:'img','aria-label':'本页 QPS 采样'});
        let d='',connected=false,previous=null;
        history.forEach((v,i)=>{
            if(v.qps===null){connected=false;return;}
            if(previous!==null&&v.time-previous>45000)connected=false;
            const x=25+i*850/Math.max(1,history.length-1),y=65-v.qps/max*50;
            d+=(connected?' L ':' M ')+x+' '+y;connected=true;previous=v.time;
            const dot=svg('circle',{cx:x,cy:y,r:2,fill:'#578fd7'});dot.appendChild(svg('title',{},[new Date(v.time).toLocaleTimeString()+' · '+v.qps+' QPS']));chart.appendChild(dot);
        });
        chart.appendChild(svg('path',{d,fill:'none',stroke:'#578fd7','stroke-width':2}));
        nodes.push(E('small',{},'QPS 趋势 · 本页最近 40 次采样'),chart);
    }
    const charts=[];
    if(state.domains.length)charts.push(dnsRanking('高频查询域名 Top 8',state.domains,'#5b9bea'));
    if(state.clients.length)charts.push(dnsRanking('DNS 客户端请求 Top 8',state.clients,'#9473dc'));
    if(charts.length)nodes.push(E('div',{class:'tgfm-chart-grid'},charts));
    return E('section',{class:'tgfm-chart-card tgfm-dns-module'},nodes);
}
function svg(tag, attrs, children) {
    const node=document.createElementNS('http://www.w3.org/2000/svg',tag);
    for (const [key,value] of Object.entries(attrs||{})) node.setAttribute(key,String(value));
    for (const child of children||[]) node.appendChild(typeof child==='string'?document.createTextNode(child):child);
    return node;
}
// Optional read-only egress data; no API ports or credentials belong in the main UI.
const egressRecords=v=>list(v).filter(x=>x&&typeof x==='object'&&!Array.isArray(x));
function egressAge(data){return data&&Number.isFinite(data.sampled_at)?Date.now()/1000-data.sampled_at:Infinity;}
function egressUsable(data){const age=egressAge(data);return !!data&&data.status==='ok'&&age>=0&&age<=90;}
function routeEvidence(value,stale){
    const v=value&&typeof value==='object'?value:{};
    const inferred=v.status==='inferred'&&label(v.exit_device)!=='';
    return {status:inferred?'inferred':'pending',device:inferred?label(v.exit_device):'',interfaces:list(v.exit_interfaces).map(label).filter(Boolean),
        reason:label(v.reason)||(inferred?'当前路由推算，非实际出接口观测。':'缺少可关联的连接出口证据。'),evidence:list(v.evidence).map(label).filter(Boolean),
        at:number(v.sampled_at),stale:!!stale};
}
function egressFor(row,data,error){
    if(row.source==='oaf')return {status:'pending',device:'',interfaces:[],reason:'OAF 应用记录缺少连接五元组，不能确认该应用走哪个 WAN。',evidence:[],at:null,stale:false};
    if(!egressUsable(data))return routeEvidence({reason:'出口采集不可用或已过期，请等待有效连接样本。'},true);
    const stale=!!error||egressAge(data)>30;
    if(row.source==='system')return routeEvidence(row.exitRecord,stale);
    // An IP address or reused connection ID alone is not a safe join.
    const matches=egressRecords(data.connections).filter(c=>c.source==='mihomo'&&row.connectionId&&row.started&&c.id==='proxy:'+row.connectionId&&c.started_at===row.started);
    return matches.length===1?routeEvidence(matches[0],stale):routeEvidence({reason:'未找到连接 ID 与建立时间均匹配的出口样本，不按设备 IP 猜测。'},stale);
}
function egressSystemRows(data,names){
    if(!egressUsable(data))return [];
    return egressRecords(data.connections).filter(c=>c.source==='conntrack'&&label(c.device)).map(c=>({
        source:'system',ip:label(c.device),mac:'',name:names&&names.get(c.device)||'',app:'未关联应用',
        rule:c.status==='inferred'?'出口路由推算':'出口待确认',policy:'系统路由（非代理策略）',node:'非代理节点',target:label(c.target)||'未提供',protocol:label(c.protocol),
        count:1,up:null,down:null,ur:null,dr:null,exitRecord:c
    }));
}
function exitCaption(e){return (e&&e.stale?'过期 · ':'')+(e&&e.status==='inferred'?'推算：'+e.device:'出口待确认');}
function egressPanel(data,error,selected,selectSystem){
    const usable=egressUsable(data),stale=!!error||egressAge(data)>30;
    const cards=egressRecords(data&&data.interfaces).filter(i=>egressRecords(i.defaults).length||i.role==='tunnel');
    const at=data&&number(data.sampled_at)!==null?new Date(data.sampled_at*1000).toLocaleString():'未提供';
    const systemAvailable=usable&&egressRecords(data.connections).some(c=>c.source==='conntrack');
    const summaries=usable?egressRecords(data.devices).filter(d=>!selected||d.address===selected):[];
    return E('section',{class:'tgfm-chart-card tgfm-egress-overview'},[
        E('style',{},'.tgfm-egress-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(225px,1fr));gap:8px}.tgfm-egress-interface{border:1px solid #dfe4eb;border-radius:7px;padding:8px;overflow-wrap:anywhere}.tgfm-egress-interface small{display:block;margin:4px 0}.tgfm-egress-devices{max-height:150px;overflow:auto;margin-top:8px}.tgfm-egress-devices small{display:block;margin:4px 0}'),
        E('div',{class:'tgfm-rank-heading'},[E('strong',{},'出口接口与连接判断 · 自动发现'),E('small',{},(stale?'过期／不可用 · ':'')+'采样：'+at)]),
        E('p',{},usable?'接口地址不是公网出口检测结果；代理节点不等于 WAN。默认自动读取，无需填写 API 端口。':(error||'正在读取独立出口采集器；未安装时请安装 TGEEK Egress 扩展。')),
        E('div',{class:'tgfm-egress-grid'},cards.slice(0,16).map(i=>E('div',{class:'tgfm-egress-interface'},[
            E('strong',{},(label(i.remark)?label(i.remark)+' · ':'')+(label(i.name)||'接口')+' · '+(label(i.device)||'设备未知')),
            E('small',{},(stale?'上次状态：':'')+(i.up===true?'已连接':i.up===false?'未连接':'状态未知')+(i.role==='tunnel'?' · VPN／隧道':i.role==='upstream_next_hop'?' · 桥接上联下一跳':' · 出口候选')),
            ...egressRecords(i.addresses).map(a=>E('small',{},'IPv'+(a.family===6?'6':'4')+' 接口地址：'+label(a.address)+(number(a.prefix)!==null?'/'+a.prefix:''))),
            ...egressRecords(i.defaults).map(r=>E('small',{},'IPv'+(r.family===6?'6':'4')+' 默认路由 · 表 '+(label(r.table)||'未提供')+' · '+(label(r.gateway)||'点对点／下一跳未提供')))
        ]))),
        E('div',{class:'tgfm-egress-devices'},summaries.slice(0,32).map(d=>E('small',{},(stale?'过期 · ':'')+label(d.address)+' · 连接推算出口：'+(list(d.exits).map(label).filter(Boolean).join(' / ')||'待确认')+'；这是设备的另行采样，不代表某条 OAF 应用记录的归属。'))),
        E('div',{class:'tgfm-controls'},[E('button',{class:'cbi-button',disabled:systemAvailable?null:'',click:selectSystem},systemAvailable?'查看系统连接与出口':'系统连接暂未采到'),E('a',{class:'cbi-button',href:L.url('admin/tgeek/egress_settings')},'可选线路备注')]),
        E('small',{},'本版只显示“路由推算／待确认”，没有实际出接口观测。缺少证据时保留未知，不改网络或代理配置。')
    ]);
}

function graph(rows, mode, select, topology) {
    const paths=new Map();
    for(const r of rows) {
        const device=r.name ? r.name+' · '+(r.ip||r.mac) : r.ip||r.mac||'来源未知';
        const stages=r.source==='system'?(topology?[device,'OpenWrt（逻辑关系）',r.target,exitCaption(r.egress)]:[device,r.target,r.protocol||'协议未知',exitCaption(r.egress)]):r.source==='oaf' ? (topology?[device,'OpenWrt（逻辑关系）',r.app,'出口待确认']: [device,r.app,'出口待确认']) : [...(topology?[device,'OpenWrt（逻辑关系）',r.policy,r.node]:[device,r.rule||'未识别规则',r.policy,r.node]),exitCaption(r.egress)];
        const key=JSON.stringify(stages);
        const value=mode==='bytes'?(number(r.up)===null||number(r.down)===null?0:r.up+r.down):1;
        const old=paths.get(key)||{stages,value:0,device:r.ip||r.mac}; old.value+=value; paths.set(key,old);
    }
    const ranked=[...paths.values()].sort((a,b)=>b.value-a.value);
    const selected=ranked.slice(0,12);
    if(!selected.length) return E('p',{},'暂无可展示的关系。');
    if(mode==='bytes' && !selected.some(x=>x.value>0)) return E('p',{},'当前来源没有连接级字节数据，请切换为记录／连接数。');
    const stageCount=Math.max(...selected.map(p=>p.stages.length));
    const cols=Array.from({length:stageCount},(_,i)=>i).map(i=>[...new Set(selected.map(p=>p.stages[i]))]);
    // Fixed intrinsic size prevents the OAF two-column view from scaling 3-4x.
    const height=Math.max(180,Math.max(...cols.map(c=>c.length))*34+55), width=1120;
    const gap=(width-230)/Math.max(1,stageCount-1);
    const x=i=>16+i*gap;
    const drawing=svg('svg',{viewBox:'0 0 '+width+' '+height,width,height,role:'img','aria-label':topology?'逻辑流量拓扑':'流量走向图',class:'tgfm-topology-svg',style:'display:block;width:1120px;max-width:100%;height:auto;margin:0 auto'});
    (rows[0].source==='system'?(topology?['设备','路由器（逻辑关系）','连接目标','出口判断']:['设备','连接目标','协议','出口判断']):rows[0].source==='oaf'?(topology?['设备','路由器（逻辑关系）','OAF 识别应用','出口（待确认）']:['设备','OAF 识别应用','出口（待确认）']):['设备',topology?'路由器':'应用／规则','策略','节点','出口判断']).forEach((title,i)=>
        drawing.appendChild(svg('text',{x:x(i),y:17,fill:'currentColor','font-size':11},[title])));
    const position=(i,name)=>32+cols[i].indexOf(name)*34;
    const maximum=Math.max(1,...selected.map(p=>p.value));
    for(const p of selected) for(let i=0;i<stageCount-1;i++) {
        const y1=position(i,p.stages[i])+11,y2=position(i+1,p.stages[i+1])+11;
        const path=svg('path',{d:'M '+(x(i)+9)+' '+y1+' C '+(x(i)+gap*.45)+' '+y1+', '+(x(i)+gap*.55)+' '+y2+', '+x(i+1)+' '+y2,
            fill:'none',stroke:['#5d83ce','#76b5a0','#ad94ce','#5a9bba'][i],'stroke-opacity':.23,'stroke-width':1.5+7*Math.sqrt(p.value/maximum)});
        path.appendChild(svg('title',{},[p.stages.join(' → ')+' · '+(mode==='bytes'?bytes(p.value):p.value+' 条观测记录')]));
        drawing.appendChild(path);
    }
    cols.forEach((names,i)=>names.forEach(name=>{
        const y=position(i,name),g=svg('g',{},[]);
        g.appendChild(svg('rect',{x:x(i),y,width:9,height:23,rx:2,fill:['#6577ba','#8cbb94','#d9ba70','#b78bb6','#5a9bba'][i]}));
        g.appendChild(svg('text',{x:x(i)+15,y:y+16,fill:'currentColor','font-size':12},[name.length>30?name.slice(0,29)+'…':name]));
        g.appendChild(svg('title',{},[name]));
        if(i===0){g.style.cursor='pointer';g.onclick=()=>{const p=selected.find(p=>p.stages[0]===name);select(p.device);};}
        drawing.appendChild(g);
    }));
    return E('div',{class:'tgfm-scroll'},[drawing,E('small',{},'展示前 '+selected.length+' 条聚合路径'+(ranked.length>12?'，其余请筛选设备查看':'')+'；线宽为相对权重，不代表链路协商带宽。')]);
}

return baseclass.extend({
    title:'访问与应用监控',
    load() { return Promise.resolve(null); },
    render() {
        if(this.root) return this.root;
        this.source='oaf'; this.sourcePreference=null; this.device=''; this.mode='count'; this.tab='summary'; this.showAll=false; this.busy=false; this.paused=false;
        this.baseline={at:null,items:new Map()}; this.rows=[]; this.users=[]; this.dns=dnsState(null); this.dnsHistory=[]; this.capabilities=null; this.frames={}; this.lastDns=null; this.status='正在读取数据，首轮完成后约 3 秒补采样；之后每 15 秒刷新。';
        this.body=E('div',{}); this.details=E('details',{open:''},[
            E('summary',{},'访问与应用监控 · 自动识别模块'),this.body]);
        this.root=E('section',{class:'tgfm-root'},[
            E('style',{},'.tgfm-chart-card{border:1px solid #d4dce7;border-radius:10px;padding:12px;margin-top:10px;min-width:0}.tgfm-chart-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.4fr);gap:12px}.tgfm-chart-grid .tgfm-chart-card{height:310px;overflow:auto;box-sizing:border-box}.tgfm-chart-grid .tgfm-rank{max-height:245px}.tgfm-trend{width:100%;height:200px}.tgfm-line-legend{display:flex;justify-content:center;gap:18px;font-size:12px}.tgfm-donut-wrap{display:grid;grid-template-columns:minmax(150px,1fr) minmax(90px,1fr);align-items:center;gap:6px}.tgfm-donut{width:100%;height:220px}.tgfm-legend>div{display:flex;align-items:center;gap:6px;margin:12px 0;font-size:12px}.tgfm-legend>div>span:nth-child(2){max-width:140px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.tgfm-swatch{display:inline-block;width:10px;height:10px;border-radius:3px;flex-shrink:0}.tgfm-legend strong{margin-left:auto}.tgfm-empty{padding:60px 10px;text-align:center;opacity:.65}@media(max-width:900px){.tgfm-chart-grid{grid-template-columns:minmax(0,1fr)}.tgfm-chart-grid .tgfm-chart-card{height:auto;max-height:320px}.tgfm-donut-wrap{grid-template-columns:1fr 1fr}}.tgfm-dns-ranks{max-height:220px;overflow:auto;margin-top:8px}.tgfm-dns-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:5px;padding:6px 0}.tgfm-dns-row>span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:12px}.tgfm-dns-track{grid-column:1/-1;background:rgba(120,140,160,.1);border-radius:4px}.tgfm-root{border:1px solid #cbd2db;border-radius:12px;padding:14px;margin:16px 0}.tgfm-root summary{cursor:pointer;font-weight:600}.tgfm-controls,.tgfm-tabs{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}.tgfm-metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px;margin:12px 0}.tgfm-metric{border:1px solid #d8dfe8;border-radius:8px;padding:10px;display:flex;flex-direction:column;gap:5px}.tgfm-metric strong{font-size:1.25em}.tgfm-root small{opacity:.75}.tgfm-scroll{overflow:auto;max-height:380px}.tgfm-tabs{border-bottom:1px solid #d8dfe8;padding-bottom:8px}.tgfm-selected{background:#eef3ff!important;color:#244c9c!important;border-color:#7696cf!important}.tgfm-rank-heading{display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;margin:14px 0 6px}.tgfm-rank{max-height:370px;overflow:auto}.tgfm-rank-row{display:grid;grid-template-columns:24px minmax(130px,1fr) minmax(150px,2fr) 100px;gap:12px;align-items:center;width:100%;text-align:left;background:transparent;color:inherit;border:0;border-bottom:1px solid #dfe4eb;padding:10px 4px;cursor:pointer;font:inherit}.tgfm-rank-row:hover{background:rgba(100,130,180,.08)}.tgfm-rank-number{opacity:.5}.tgfm-rank-label,.tgfm-rank-plot{display:flex;flex-direction:column;gap:5px;min-width:0}.tgfm-rank-label strong,.tgfm-rank-label small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.tgfm-rank-track{display:flex;height:10px;border-radius:6px;background:rgba(120,140,160,.12);overflow:hidden}.tgfm-down{background:#9270df;height:100%}.tgfm-up{background:#5b9bea;height:100%}.tgfm-rank-value{text-align:right;font-weight:600;font-variant-numeric:tabular-nums}.tgfm-detail,.tgfm-note{margin-top:14px;border-top:1px solid #d8dfe8;padding-top:10px}.tgfm-detail-scroll{max-height:260px;overflow:auto}.tgfm-detail-item{padding:9px 0;border-bottom:1px solid #dfe4eb;display:flex;flex-direction:column;gap:4px;overflow-wrap:anywhere}.tgfm-note small{display:block;margin:8px 0}.tgfm-interface-list{display:flex;flex-wrap:wrap;gap:10px;margin-top:8px}@media(max-width:650px){.tgfm-rank-row{grid-template-columns:20px minmax(100px,1fr) 95px;gap:8px}.tgfm-rank-plot{grid-column:2/4;grid-row:auto}.tgfm-rank-value{grid-column:3;grid-row:1}.tgfm-rank-row{position:relative}.tgfm-metric strong{font-size:1.05em}}.tgeek-panel .tgfm-root{font-size:12px;line-height:1.4}.tgeek-panel .tgfm-root>details>summary{font-size:14px}.tgeek-panel .tgfm-controls{gap:6px;margin:8px 0;align-items:center}.tgeek-panel .tgfm-controls select,.tgeek-panel .tgfm-controls button,.tgeek-panel .tgfm-rank-heading select{font-size:12px!important;line-height:1.3;min-height:28px;height:28px;padding:3px 8px;max-width:260px;box-sizing:border-box}.tgeek-panel .tgfm-root>details>div>div>p{font-size:11px;margin:6px 0}.tgeek-panel .tgfm-metrics{grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:6px;margin:8px 0}.tgeek-panel .tgfm-metric{padding:7px 9px;gap:3px}.tgeek-panel .tgfm-metric strong{font-size:17px;line-height:1.25}.tgeek-panel .tgfm-metric small{font-size:11px}.tgeek-panel .tgfm-chart-card{padding:9px;margin-top:8px}.tgeek-panel .tgfm-rank-heading{margin:4px 0 8px;gap:6px;font-size:12px}.tgeek-panel .tgfm-rank-heading>strong{font-size:13px}.tgeek-panel .tgfm-root small{font-size:11px}.tgeek-panel .tgfm-scroll{max-height:300px;overflow:auto}.tgeek-panel .tgfm-topology-svg{max-height:none}.tgeek-panel .tgfm-chart-grid{gap:8px;grid-template-columns:minmax(0,1fr) minmax(0,1.4fr)}.tgeek-panel .tgfm-chart-grid .tgfm-chart-card{height:auto;min-height:185px;max-height:240px}.tgeek-panel .tgfm-chart-grid .tgfm-rank{max-height:180px}.tgeek-panel .tgfm-donut{height:165px;max-width:230px}.tgeek-panel .tgfm-donut-wrap{grid-template-columns:minmax(130px,.85fr) minmax(90px,1fr)}.tgeek-panel .tgfm-legend>div{margin:7px 0;font-size:11px}.tgeek-panel .tgfm-rank-row{padding:7px 3px;gap:7px;font-size:12px;grid-template-columns:20px minmax(105px,1fr) minmax(105px,1.7fr) 80px}.tgeek-panel .tgfm-rank-label,.tgeek-panel .tgfm-rank-plot{gap:3px}.tgeek-panel .tgfm-rank-label strong,.tgeek-panel .tgfm-rank-value{font-size:12px;font-weight:500}.tgeek-panel .tgfm-rank-track{height:7px}.tgeek-panel .tgfm-interface-list{gap:7px;margin-top:6px;font-size:10px}.tgeek-panel .tgfm-detail,.tgeek-panel .tgfm-note{margin-top:8px;padding-top:7px;font-size:11px}.tgeek-panel .tgfm-dns-ranks{max-height:165px}.tgeek-panel .tgfm-dns-row{padding:4px 0}.tgeek-panel .tgfm-dns-row>span{font-size:11px}@media(max-width:900px){.tgeek-panel .tgfm-chart-grid{grid-template-columns:minmax(0,1fr)}}@media(max-width:650px){.tgeek-panel .tgfm-rank-row{grid-template-columns:18px minmax(90px,1fr) 85px}.tgeek-panel .tgfm-rank-plot{grid-column:2/4}.tgeek-panel .tgfm-controls select{max-width:100%}.tgeek-panel .tgfm-scroll{max-height:260px}.tgeek-panel .tgfm-topology-svg{max-width:none!important;width:850px!important}}'),
            this.details]);
        this.details.addEventListener('toggle',()=>{if(this.details.open)this.refresh();});
        this.tick=()=>{if(this.root.isConnected && this.details.open && !this.paused && !document.hidden)return this.refresh();};
        poll.add(this.tick,15);
        this.draw();
        // Show data immediately. One short warmup obtains the second rate baseline;
        // normal polling remains 15 seconds and stops while hidden/collapsed.
        if (!document.hidden) {
            this.startup=this.refresh();
            this.startup.then(()=>{
                this.warmup=setTimeout(()=>{
                    if(this.root.isConnected && this.details.open && !this.paused && !document.hidden)this.refresh();
                },3000);
            });
        }
        return this.root;
    },
    async oaf(api,args) {
        if(this.capabilities && this.capabilities.oaf_legacy===true) {
            if(api==='dashboard/get_active_users')return {users:[]};
            const result=await fs.exec('/usr/libexec/tgeek-overview-oaf6',[]);
            if(!result || result.code!==0)throw new Error('OAF6 read failed');
            const data=JSON.parse(result.stdout);
            if(data.status!=='ok'||!Array.isArray(data.list))throw new Error('OAF6 unavailable');
            return data;
        }
        const response=await request.get(L.url('admin/services/oaf/api/'+api),{query:args||{},timeout:3000});
        if(!response.ok) throw new Error('OAF HTTP '+response.status);
        const data=response.json();
        if(!data||typeof data!=='object')throw new Error('OAF response');
        return data;
    },
    async readEgress() {
        if(this.egressBusy||Date.now()-(this.lastEgressAttempt||0)<15000)return false;
        this.lastEgressAttempt=Date.now();this.egressBusy=true;
        try {
            const r=await fs.exec('/usr/libexec/tgeek-egress-snapshot',[]);
            const data=r&&r.code===0?JSON.parse(r.stdout):null;
            if(!data||data.status!=='ok')throw Error('no usable egress snapshot');
            this.egressData=data;this.egressError='';
        } catch(e) {this.egressError='出口采集暂不可用：请确认已安装独立采集扩展；原面板其他模块继续运行。';}
        finally {this.egressBusy=false;}
        return true;
    },
    async refresh() {
        if(this.busy)return;
        this.busy=true;
        this.readEgress().then(changed=>{if(changed&&!this.busy&&this.root&&this.root.isConnected&&this.details.open&&!this.paused&&!document.hidden)this.draw();}).catch(()=>{});
        try {
            const results=await Promise.allSettled([
                this.capabilities&&this.capabilities.oaf===false&&!(this.frames.oaf&&this.frames.oaf.seen)?Promise.resolve(null):this.oaf('dashboard/get_active_users',{count:64}),
                this.capabilities&&this.capabilities.oaf===false&&!(this.frames.oaf&&this.frames.oaf.seen)?Promise.resolve(null):this.oaf('app_record/get_active_app_records',{page:1,page_size:64}),
                this.capabilities&&this.capabilities.nikki===false&&!(this.frames.proxy&&this.frames.proxy.seen)?Promise.resolve(null):fs.exec('/usr/libexec/tgeek-overview-proxy',[]),
                fs.exec('/usr/libexec/tgeek-overview-status',[])
            ]);
            const now=Date.now();
            // Skipped/missing OAF returns null; never dereference value.users unguarded.
            const users = results[0].status==='fulfilled' && results[0].value;
            if (users && Array.isArray(users.users)) this.users=users.users;
            const oaf=results[1].status==='fulfilled'?results[1].value:null;
            let proxy=null;
            if(results[2].status==='fulfilled'&&results[2].value&&results[2].value.code===0)try{proxy=JSON.parse(results[2].value.stdout);}catch(e){}
            let discovery=null;
            if(results[3].status==='fulfilled'&&results[3].value&&results[3].value.code===0)try{discovery=JSON.parse(results[3].value.stdout);}catch(e){}
            if(discovery&&typeof discovery==='object')this.capabilities=discovery;
            // MosDNS is independent: keep one recent valid snapshot only on RPC failure.
            if (discovery && typeof discovery === 'object') {
                const latestDns=dnsState(discovery);
                if (discovery.mosdns===true && !latestDns.visible && this.lastDns && now-this.lastDns.at<=90000) this.dns={...this.lastDns.data,metrics:this.lastDns.data.metrics.filter(m=>!/QPS/i.test(m[0])),qps:null,stale:true};
                else {this.dns=latestDns;this.lastDns=this.dns.visible?{data:this.dns,at:now}:null;}
            } else {
                this.dns=this.lastDns && now-this.lastDns.at<=90000?{...this.lastDns.data,metrics:this.lastDns.data.metrics.filter(m=>!/QPS/i.test(m[0])),qps:null,stale:true}:dnsState(null);
            }
            this.dnsHistory.push({time:now,qps:this.dns.stale?null:this.dns.qps});
            if(this.dnsHistory.length>40)this.dnsHistory.shift();
            const names=new Map();
            for(const u of this.users) if(label(u.ip)) names.set(u.ip,label(u.nickname)||label(u.hostname));
            const oafOk=!!oaf&&Array.isArray(oaf.list);
            const oafAbsent=(oaf===null&&results[1].status==='fulfilled') ||
                (results[1].status==='rejected' && /OAF HTTP 404/.test(String(results[1].reason)));
            this.frames.oaf=providerFrame(this.frames.oaf,oafOk?'ok':oafAbsent?'absent':'error',oafOk?oafRows(oaf,this.users):[],now);
            const proxyOk=!!proxy&&proxy.status==='ok'&&Array.isArray(proxy.connections);
            const proxyAbsent=!!proxy&&proxy.status==='not_installed' ||
                proxy===null&&results[2].status==='fulfilled'&&results[2].value===null;
            const proxyData=proxyRows(proxyOk?proxy:null,this.baseline).map(r=>({...r,name:names.get(r.ip)||''}));
            this.frames.proxy=providerFrame(this.frames.proxy,proxyOk?'ok':proxyAbsent?'absent':'error',proxyData,now);
            if (proxyOk) this.proxy=proxy;
            if (proxyAbsent) this.proxy=null;
            this.rows=this.frames.proxy.rows.concat(this.frames.oaf.rows);
            this.status=providerLabel('Nikki/Mihomo',this.frames.proxy)+' · '+providerLabel('OAF',this.frames.oaf)+
                (this.dns.stale?' · MosDNS：上次有效数据':'');
            this.draw();
        } catch(e) {
            this.baseline.at=null; this.baseline.items=new Map();
            const now=Date.now();
            for (const key of ['proxy','oaf']) this.frames[key]=providerFrame(this.frames[key],'error',[],now);
            this.rows=this.frames.proxy.rows.concat(this.frames.oaf.rows);
            this.status='本轮采集异常，实时速率暂停；仅保留最近 90 秒内有效数据。';this.draw();
        } finally {this.busy=false;}
    },
    draw() {
        const change=()=>this.draw();
        const names=new Map(this.users.filter(u=>u&&typeof u==='object').map(u=>[u.ip,label(u.nickname)||label(u.hostname)]));
        const allRows=this.rows.concat(egressSystemRows(this.egressData,names)).map(r=>({...r,egress:egressFor(r,this.egressData,this.egressError)}));
        const sources=enabledSources(allRows);
        const preferred = this.sourcePreference || 'oaf';
        const nextSource = sources.some(([key])=>key===preferred) ? preferred : sources.some(([key])=>key===this.source) ? this.source : sources.length ? sources[0][0] : '';
        if (nextSource !== this.source) {this.source=nextSource;this.device='';}
        const hasFlows=sources.length>0;
        const subset=allRows.filter(r=>r.source===this.source);
        const devices=[...new Set(subset.map(r=>r.ip||r.mac))].filter(Boolean);
        if(this.device&&!devices.includes(this.device))this.device='';
        const rows=subset.filter(r=>!this.device||(r.ip||r.mac)===this.device);
        const selectDevice=value=>{this.device=this.device===value?'':value;this.showAll=false;change();};
        const resetDevice=()=>{this.device='';this.showAll=false;change();};
        const source=E('select',{'aria-label':'可用数据模块',change:e=>{this.sourcePreference=e.target.value;this.source=e.target.value;this.device='';this.showAll=false;change();}},
            sources.map(([key,name])=>E('option',{value:key,selected:this.source===key?'':null},name)));
        const device=E('select',{'aria-label':'设备筛选',change:e=>selectDevice(e.target.value)},[
            E('option',{value:'',selected:!this.device?'':null},'所有观测设备'),...devices.map(ip=>E('option',{value:ip,selected:ip===this.device?'':null},ip))]);
        if(this.source!=='proxy')this.mode='count';
        const mode=E('select',{'aria-label':'图表权重',change:e=>{this.mode=e.target.value;change();}},[
            E('option',{value:'count',selected:this.mode==='count'?'':null},'线宽：连接／记录数'),
            ...(this.source==='proxy'?[E('option',{value:'bytes',selected:this.mode==='bytes'?'':null},'线宽：当前连接字节')]:[])]);
        const total=field=>rows.length&&rows.every(r=>number(r[field])!==null)?rows.reduce((n,r)=>n+r[field],0):null;
        const up=total('up'),down=total('down');
        const comparable=rows.filter(r=>number(r.ur)!==null&&number(r.dr)!==null);
        const observedRate=field=>comparable.length?comparable.reduce((n,r)=>n+r[field],0):null;
        const metrics=[['观测设备',new Set(rows.map(r=>r.ip||r.mac)).size],
            [this.source==='oaf'?'应用记录（非连接数）':'当前连接（展示范围）',rows.length],
            ...(comparable.length?[['实时观测下载／上传',rate(observedRate('dr'))+' / '+rate(observedRate('ur'))]]:[]),
            ...(up!==null&&down!==null?[['当前连接字节汇总',bytes(up+down)]]:[])];
        const deviceCount=deviceSummary(rows).length;
        const ranking=E('section',{class:'tgfm-chart-card'},[
            E('div',{class:'tgfm-rank-heading'},[E('strong',{},this.source==='proxy'?'设备实时流量 Top 8':this.source==='system'?'设备系统连接 Top 8':'设备应用记录 Top 8'),
                E('small',{},this.source==='proxy'?'上传＋下载速率降序':this.source==='system'?'按本轮系统连接数排序':'按应用记录数排序'),
                ...(this.device?[E('button',{class:'cbi-button',click:resetDevice},'返回全部设备')]:[])]),
            rankChart(rows,this.source,this.showAll,selectDevice),
            ...(deviceCount>8?[E('button',{class:'cbi-button',click:()=>{this.showAll=!this.showAll;change();}},this.showAll?'只显示前 8 台':'查看全部 '+deviceCount+' 台')]:[])
        ]);
        const hourly=this.source==='oaf';
        const donutCard=E('section',{class:'tgfm-chart-card'},[
            E('div',{class:'tgfm-rank-heading'},E('strong',{},hourly?'应用记录分布':this.source==='system'?'出口判断分布':'匹配规则分布')),donut(rows,this.source)]);
        const topology=E('section',{class:'tgfm-chart-card'},[
            E('div',{class:'tgfm-rank-heading'},[E('strong',{},'流量走向图谱'),
                E('select',{'aria-label':'拓扑视图',change:e=>{this.tab=e.target.value;change();}},[
                    E('option',{value:'summary',selected:this.tab!=='topology'?'':null},this.source==='system'?'设备 → 目标 → 协议 → 出口判断':this.source==='oaf'?'设备 → 应用记录 → 出口待确认':'设备 → 规则 → 策略 → 节点 → 出口判断'),
                    E('option',{value:'topology',selected:this.tab==='topology'?'':null},'逻辑网络关系')])]),
            graph(rows,this.mode,selectDevice,this.tab==='topology'),
            E('div',{class:'tgfm-interface-list'},list(this.proxy&&this.proxy.interfaces).map(i=>E('small',{},(label(i.name)||'接口')+' · '+(label(i.device)||'未知设备')+' · '+(i.up?'已启用':'未启用'))))]);
        const detail=E('details',{class:'tgfm-detail',...(this.detailOpen?{open:''}:{}),toggle:e=>{this.detailOpen=e.target.open;}},[
            E('summary',{},'查看应用、目标与连接明细（'+rows.length+' 条）'),
            E('div',{class:'tgfm-detail-scroll'},rows.slice(0,128).map(r=>E('div',{class:'tgfm-detail-item'},[
                E('strong',{},(r.name||r.ip||r.mac)+' · '+(r.source==='oaf'?r.app:r.rule||'未识别规则')),
                E('small',{},'目标：'+r.target+'  |  策略：'+r.policy+'  |  节点：'+r.node),
                E('small',{},'下载 '+rate(r.dr)+' · 上传 '+rate(r.ur)+' · 当前连接字节 ↓ '+bytes(r.down)+' / ↑ '+bytes(r.up)),
                E('small',{class:'tgfm-egress-judgment'},exitCaption(r.egress)+' · '+r.egress.reason),
                ...r.egress.evidence.map(v=>E('small',{},'依据：'+v)),
                E('small',{},'出口采样：'+(r.egress.at!==null?new Date(r.egress.at*1000).toLocaleString():'未提供'))])))
        ]);
        const next=E('div',{},[
            E('div',{class:'tgfm-controls'},[...(hasFlows?[source,device,mode]:[]),
                ...(this.device?[E('button',{class:'cbi-button',click:resetDevice},'返回全部设备')]:[]),
                E('button',{class:'cbi-button',click:()=>{this.paused=!this.paused;change();}},this.paused?'恢复刷新':'暂停刷新'),
                E('button',{class:'cbi-button',click:()=>this.refresh()},'立即刷新')]),
            E('p',{},(this.dns.visible||hasFlows?'已显示：'+[...(this.dns.visible?['MosDNS']:[]),...sources.map(x=>x[1])].join(' · '):(Object.values(this.frames).some(f=>f&&f.seen)?'当前没有新的有效观测记录；已安装模块将继续自动采样。':'暂无可读的访问/流量模块数据，未安装或不可用模块已自动隐藏。'))+(this.paused?' · 已暂停':'')),
            ...((hasFlows||this.dns.stale||Object.values(this.frames).some(f=>f&&f.seen))?[E('p',{class:'tgfm-sample-status'},this.status)]:[]),
            egressPanel(this.egressData,this.egressError,this.device,()=>{if(sources.some(([k])=>k==='system')){this.sourcePreference='system';this.source='system';this.device='';this.showAll=false;change();}}),
            ...(this.source==='oaf'?[E('p',{class:'tgfm-egress-oaf-note'},'当前为 OAF 应用记录：缺少连接五元组，出口保持待确认。请切换“系统连接与出口”或“Nikki / Mihomo 连接”查看可关联的出口依据。')]:[]),
            ...(this.dns.visible?[dnsPanel(this.dns,this.dnsHistory)]:[]),
            ...(hasFlows?[E('div',{class:'tgfm-metrics'},metrics.map(([title,value])=>E('div',{class:'tgfm-metric'},[E('small',{},title),E('strong',{},String(value))]))),
            E('div',{class:'tgfm-analytics-grid'},[topology,E('div',{class:'tgfm-chart-grid'},[donutCard,ranking])]), detail]:[]),
            E('details',{class:'tgfm-note',...(this.noteOpen?{open:''}:{}),toggle:e=>{this.noteOpen=e.target.open;}},[E('summary',{},'数据来源与统计范围'),
                E('small',{},'各来源独立展示；OAF 应用记录不能按设备 IP 套用系统或 Mihomo 的出口。当前连接字节不是长期累计，可能随连接关闭减少。'),
                E('small',{},'速率只汇总相邻样本可比较的连接；新建、重建、结束及未观测连接可能漏计。未知速率不当成零，排在可比较速率设备之后。'),
                E('small',{},'图谱展示逻辑连接关系及出口判断；节点不等于 WAN。路由推算不是实际出接口观测，无法关联的记录保持待确认。')])]);
        // Capture at commit time: scrolling may continue while collection is in flight.
        const context=JSON.stringify([this.source,this.device,this.showAll===true]);
        const selectors=['.tgfm-egress-devices','.tgfm-rank','.tgfm-scroll','.tgfm-detail-scroll','.tgfm-dns-ranks','.tgfm-chart-card'];
        const saved=[];
        if(this.scrollContext===context && this.body.querySelectorAll) {
            for(const selector of selectors) {
                const nodes=this.body.querySelectorAll(selector);
                saved.push([selector,Array.from(nodes,node=>[node.scrollTop,node.scrollLeft])]);
            }
        }
        this.body.replaceChildren(next);
        this.scrollContext=context;
        // Restore after insertion so browser layout can clamp to the current content size.
        for(const [selector,positions] of saved) {
            const nodes=this.body.querySelectorAll(selector);
            positions.forEach(([top,left],i)=>{
                if(nodes[i]) {nodes[i].scrollTop=top;nodes[i].scrollLeft=left;}
            });
        }
    }
});
