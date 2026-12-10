'use strict';
'require baseclass';
'require fs';

const valueOf = v => {
    if(v===null||v===undefined||v===''||typeof v==='boolean')return null;
    const n=Number(v);return Number.isFinite(n)&&n>=0?n:null;
};
const number = (v,digits=0) => v===null?'—':Number(v).toLocaleString(undefined,{minimumFractionDigits:digits,maximumFractionDigits:digits});
const percent = v => v===null?'—':number(v,2)+'%';

return baseclass.extend({
    root:null,
    busy:false,
    timer:null,
    lastGood:null,
    sampleAt:null,
    visibilityHandler:null,

    makeMetric(key,title,sub) {
        return E('div',{class:'tgeek-mosdns-metric'},[
            E('small',{},title),
            E('strong',{'data-metric-value':key},'—'),
            E('span',{'data-metric-sub':key},sub)
        ]);
    },

    render() {
        if(this.root&&this.root.isConnected)return this.root;
        const css='.tgeek-mosdns-summary{border:1px solid #cbd2db;border-radius:12px;padding:9px 12px;margin:10px 0;min-width:0}.tgeek-mosdns-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}.tgeek-mosdns-head strong{font-size:15px;line-height:1.2}.tgeek-mosdns-head a{font-size:12px;white-space:nowrap}.tgeek-mosdns-actions{display:flex;align-items:center;justify-content:flex-end;gap:10px;flex-wrap:wrap}.tgeek-mosdns-status{display:inline-block;margin:0;font-size:10px;line-height:1.2;color:#858b95;opacity:.82;white-space:nowrap}.tgeek-mosdns-status.is-error{color:#d64b35;opacity:1}.tgeek-mosdns-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px;margin-top:6px}.tgeek-mosdns-metric{display:flex;flex-direction:column;gap:3px;min-width:0;padding:7px 9px;border:1px solid #d8dfe8;border-radius:9px}.tgeek-mosdns-metric small,.tgeek-mosdns-metric span{font-size:11px;opacity:.76}.tgeek-mosdns-metric strong{font-size:20px;line-height:1.25;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}@media(max-width:900px){.tgeek-mosdns-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:500px){.tgeek-mosdns-summary{padding:10px}.tgeek-mosdns-grid{gap:6px}.tgeek-mosdns-metric{padding:8px}.tgeek-mosdns-metric strong{font-size:17px}}';
        const status=E('small',{class:'tgeek-mosdns-status','aria-live':'polite'},'等待样本…');
        this.statusNode=status;
        this.root=E('section',{class:'tgeek-mosdns-summary'},[
            E('style',{},css),
            E('div',{class:'tgeek-mosdns-head'},[
                E('strong',{},'MosDNS · DNS 查询统计'),
                E('div',{class:'tgeek-mosdns-actions'},[
                    status,
                    E('a',{href:L.url('admin/services/mosdns/statistics')},'详细统计 →')
                ])
            ]),
            E('div',{class:'tgeek-mosdns-grid'},[
                this.makeMetric('queries','DNS 查询总数','● 实时 — QPS · 平均处理 — ms'),
                this.makeMetric('blocked','拦截总数','拦截率 —'),
                this.makeMetric('cached','缓存命中','命中率 —'),
                this.makeMetric('latency','平均延迟','单次查询平均处理时间')
            ])
        ]);
        if(!this.timer)this.timer=setInterval(()=>this.refresh(),5000);
        if(!this.visibilityHandler){
            this.visibilityHandler=()=>{if(!document.hidden)this.refresh();};
            document.addEventListener('visibilitychange',this.visibilityHandler);
        }
        this.refresh();
        return this.root;
    },

    setMetric(key,value,sub) {
        if(!this.root)return;
        const valueNode=this.root.querySelector('[data-metric-value="'+key+'"]');
        const subNode=this.root.querySelector('[data-metric-sub="'+key+'"]');
        if(valueNode)valueNode.textContent=value;
        if(subNode)subNode.textContent=sub;
    },

    renderStats(stats,stale=false) {
        const total=valueOf(stats.total_queries),qps=valueOf(stats.qps),
            blocked=valueOf(stats.blocked_queries),blockedPct=valueOf(stats.blocked_percentage),
            cached=valueOf(stats.cached_queries),cachedPct=valueOf(stats.cached_percentage),
            latency=valueOf(stats.avg_latency_ms);
        const latencyText=latency===null?'—':number(latency,2)+' ms';
        this.setMetric('queries',number(total),'● 实时 '+number(qps,1)+' QPS · 平均处理 '+latencyText);
        this.setMetric('blocked',number(blocked),'拦截率 '+percent(blockedPct));
        this.setMetric('cached',number(cached),'命中率 '+percent(cachedPct));
        this.setMetric('latency',latencyText,'单次查询平均处理时间');
        const sampled=this.sampleAt?new Date(this.sampleAt).toLocaleTimeString():'—';
        this.statusNode.classList.toggle('is-error',stale);
        this.statusNode.textContent=(stale?'读取失败，显示上次有效数据':'数据新鲜')+' · 样本 '+sampled;
    },

    async refresh() {
        if(this.busy||document.hidden||!this.root||!this.root.isConnected)return;
        this.busy=true;
        try {
            const result=await fs.exec('/usr/libexec/tgeek-overview-mosdns',[]);
            if(!result||result.code!==0)throw new Error('MosDNS stats reader failed');
            const data=JSON.parse(result.stdout||'{}');
            if(data.mosdns!==true||!data.stats||typeof data.stats!=='object'||data.stats.error)
                throw new Error(data.mosdns===false?'MosDNS stats unavailable':'MosDNS stats empty');
            this.lastGood=data.stats;
            this.sampleAt=Date.now();
            this.renderStats(this.lastGood,false);
        } catch(e) {
            if(this.lastGood)this.renderStats(this.lastGood,true);
            else {
                this.statusNode.classList.add('is-error');
                this.statusNode.textContent='MosDNS 统计暂不可用；首页其他模块不受影响';
            }
        } finally {this.busy=false;}
    }
});
