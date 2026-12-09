'use strict';
'require view';
'require fs';
'require poll';
'require tgeek.panel_1_9_102 as panel';
'require tgeek.topology_1_9_102 as topology';

function capacity(bytes) {
    if (!(bytes > 0)) return '未提供';
    return bytes >= 1e12 ? (bytes / 1e12).toFixed(2) + ' TB' : (bytes / 1e9).toFixed(1) + ' GB';
}
function formatUptime(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return '未提供';
    const n = Math.floor(seconds);
    return Math.floor(n / 86400) + ' 天 ' + Math.floor(n % 86400 / 3600) + ' 小时 ' +
        Math.floor(n % 3600 / 60) + ' 分 ' + (n % 60) + ' 秒';
}
function uptimeValue(result, fallback) {
    const match = /^TGEEK_TIME\t([^\r\n]+)/m.exec(result && result.output || '');
    const value = match && match[1].trim() ? Number(match[1]) : fallback;
    return Number.isFinite(value) && value >= 0 ? value : null;
}
function inventory(data, temperatures, uptimeNode) {
    const item = (label, value) => E('div', { class: 'tgeek-inventory-item' }, [E('span', {}, label), E('strong', {}, value)]);
    const topology = [data.cores > 0 ? data.cores + ' 核心' : '', data.threads > 0 ? data.threads + ' 逻辑线程' : ''].filter(Boolean).join(' / ') || '未提供';
    const disks = Array.isArray(data.disks) ? data.disks : [];
    return E('section', {class:'tgeek-inventory'}, [
        E('div', {class:'tgeek-system-inventory'}, [E('h3', {}, '系统'),E('div',{class:'tgeek-system-fields'},[
            item('固件版本', data.firmware || '未提供'), item('系统运行时间', uptimeNode),
            item('处理器', data.cpu || '未提供'), item('拓扑（系统报告）', topology),
            item('系统识别内存总量', capacity(data.memory_bytes)),
            item('运行环境', data.virtual ? '虚拟机：以下为来宾系统硬件信息' : '本机系统报告'),
            (data.vendor || data.product) ? item('平台', [data.vendor, data.product].filter(Boolean).join(' · ')) : null])]),
        E('div', {}, [E('h3', {}, '固态与磁盘硬件'), disks.length ? E('div', {class:'tgeek-disk-inventory'}, disks.map(d =>
            E('div', {class:'tgeek-disk-item'}, [E('strong', {}, d.model || d.name),
                E('span', {}, '/dev/' + d.name + ' · ' + capacity(d.bytes)), E('small', {}, d.bus + ' · ' + d.kind)]))) : E('p', {}, '没有可读取的磁盘硬件信息'), temperatures])
    ]);
}
return view.extend({
    handleSaveApply: null,
    handleSave: null,
    handleReset: null,
    load: function() {
        // Return the view immediately. Sensor/flow sampling can take seconds on
        // OpenWrt 24 and must not hold LuCI's first render or other RPC calls.
        return Promise.resolve([{ output: '', stale: true }, {}]);
    },
    render: function(data) {
        document.body.classList.add('tgeek-dashboard-page');
        const css = `
body.tgeek-dashboard-page .container{width:auto;max-width:none}
body.tgeek-dashboard-page #maincontent,body.tgeek-dashboard-page main{max-width:none}
body.tgeek-dashboard-page .main-right,body.tgeek-dashboard-page #maincontent>.container{max-width:none}
.tgeek-dashboard{width:100%;max-width:none;box-sizing:border-box}
.tgeek-dashboard .tgeek-inventory{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:18px;padding:14px 16px;margin:0 0 14px;border:1px solid var(--border-color-medium, #d5deeb);background:var(--background-color-high, transparent);color:var(--text-color-highest, inherit);border-radius:12px;font-size:12px}
.tgeek-dashboard .tgeek-inventory h3{font-size:14px;margin:0 0 9px}
.tgeek-inventory-item{display:flex;justify-content:space-between;gap:14px;margin:6px 0}
.tgeek-inventory-item span{color:var(--text-color-high, #64748b);flex-shrink:0}.tgeek-inventory-item strong{text-align:right;overflow-wrap:anywhere}.tgeek-inventory-item strong .tgeek-system-uptime{color:inherit}
.tgeek-disk-inventory{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:8px;max-height:190px;overflow:auto}
.tgeek-disk-item{display:flex;flex-direction:column;gap:4px;padding:8px;background:var(--background-color-medium, #f6f8fb);color:var(--text-color-highest, inherit);border-radius:7px;overflow-wrap:anywhere}
.tgeek-disk-item small{color:var(--text-color-high, #64748b)}
.tgeek-inventory-temperatures{border-top:1px solid var(--border-color-medium, #d5deeb);margin-top:10px;padding-top:8px}.tgeek-inventory-temperatures small{color:var(--text-color-high, #64748b)}.tgeek-inventory-temperatures h4{display:none}.tgeek-inventory-temperatures .tgeek-disk-row{display:flex;justify-content:space-between;gap:10px;margin:7px 0}.tgeek-inventory-temperatures p{margin:7px 0}
@media(max-width:900px){.tgeek-dashboard .tgeek-inventory{grid-template-columns:1fr}body.tgeek-dashboard-page .container{width:auto;margin-left:8px;margin-right:8px;padding-left:8px;padding-right:8px}}

/* Shared 24/25 compact dashboard presentation. */
.tgeek-layout-compact .tgeek-inventory{padding:10px 12px!important;gap:12px!important;margin-bottom:8px!important}
.tgeek-layout-compact .tgeek-system-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:3px 14px}
.tgeek-layout-compact .tgeek-inventory-item{margin:2px 0;gap:8px;font-size:11px}
.tgeek-layout-compact .tgeek-system-fields>.tgeek-inventory-item:nth-child(1),.tgeek-layout-compact .tgeek-system-fields>.tgeek-inventory-item:nth-child(3){grid-column:1/-1}
.tgeek-layout-compact .tgeek-box{padding:10px!important;border-radius:9px!important}
.tgeek-layout-compact .tgeek-pve-summary{gap:5px!important;margin:6px 0!important}
.tgeek-layout-compact .tgeek-pve-summary .tgeek-card{padding:7px!important}
.tgeek-layout-compact .tgeek-pve-summary strong{font-size:21px!important}
.tgeek-layout-compact .tgeek-net-card{padding:8px!important}
.tgeek-layout-compact .tgeek-net-grid{font-size:11px!important;gap:5px!important}
.tgeek-layout-compact .tgfm-metrics{margin:5px 0!important}
.tgeek-layout-compact .tgfm-sample-status{font-size:10px;opacity:.7;margin:4px 0}
@media(min-width:1450px){
 .tgeek-layout-compact .tgeek-overview-columns{grid-template-columns:minmax(0,1fr) minmax(0,1.05fr)!important;gap:8px!important}
 .tgeek-layout-compact .tgeek-overview-column{display:flex!important;gap:7px!important}
 .tgeek-layout-compact .tgeek-overview-columns .tgeek-pve-cores{grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:5px!important}
 .tgeek-layout-compact .tgeek-pve-core{font-size:11px!important}
 .tgeek-layout-compact .tgfm-analytics-grid{display:grid;grid-template-columns:minmax(0,1.4fr) minmax(0,1fr);gap:8px;align-items:start}
 .tgeek-layout-compact .tgfm-analytics-grid>.tgfm-chart-grid{grid-template-columns:1fr!important;gap:5px!important}
 .tgeek-layout-compact .tgfm-chart-grid .tgfm-chart-card{min-height:0!important;max-height:210px!important}
 .tgeek-layout-compact .tgfm-donut{height:125px!important}
 .tgeek-layout-compact .tgfm-chart-grid .tgfm-rank{max-height:140px!important}
}

/* Bound the whole dashboard width: every module shares the same compact frame. */
.tgeek-dashboard.tgeek-layout-compact{width:100%;max-width:1440px;margin-left:auto;margin-right:auto;box-sizing:border-box}
.tgeek-layout-compact .tgeek-overview-columns{gap:8px!important}
.tgeek-layout-compact .tgeek-net-grid{grid-template-columns:repeat(2,minmax(0,1fr))!important}
.tgeek-layout-compact .tgeek-inventory-item{align-items:baseline}
.tgeek-layout-compact .tgfm-controls select{max-width:210px!important}
/* Content-sized cards: no equal-height filler; compact readable rows. */
.tgeek-layout-compact .tgeek-overview-columns{align-items:start!important}
.tgeek-layout-compact .tgeek-pve-heading,.tgeek-layout-compact .tgeek-traffic-top{min-height:20px!important;margin-bottom:6px!important}
.tgeek-layout-compact .tgeek-pve-cores{margin:6px 0!important;gap:5px!important}
.tgeek-layout-compact .tgeek-pve-core{grid-template-columns:76px minmax(24px,1fr) 38px 49px!important;gap:5px!important;line-height:1.3}
.tgeek-layout-compact .tgeek-cpu-trend-plot,.tgeek-layout-compact .tgeek-cpu-trend-plot svg{height:80px!important}
.tgeek-layout-compact .tgeek-compact-fold{padding-top:5px!important;margin-top:5px!important}
.tgeek-layout-compact .tgeek-compact-fold[open]>summary{margin-bottom:5px!important}
.tgeek-layout-compact .tgeek-net-mini{margin:6px 0 4px!important;font-size:13px!important}
.tgeek-layout-compact .tgeek-lan-list{max-height:225px!important;margin-top:5px!important}
.tgeek-layout-compact .tgfm-root{margin:7px 0!important}
.tgeek-layout-compact .tgfm-chart-card{padding:8px!important;margin-top:6px!important}
.tgeek-layout-compact .tgfm-dns-module>svg{height:55px!important;display:block}
.tgeek-layout-compact .tgfm-dns-module>.tgfm-chart-grid{grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:7px!important}
.tgeek-layout-compact .tgfm-dns-module .tgfm-chart-card{min-height:0!important;height:auto!important;max-height:145px!important}
.tgeek-layout-compact .tgfm-dns-ranks{max-height:108px!important}
.tgeek-layout-compact .tgfm-dns-row{padding:3px 0!important;gap:3px!important}
.tgeek-layout-compact .tgfm-metric{padding:5px 7px!important}
.tgeek-layout-compact .tgfm-metric strong{font-size:16px!important}
@media(max-width:1100px){.tgeek-layout-compact .tgeek-pve-cores{grid-template-columns:1fr!important}}
@media(max-width:650px){.tgeek-layout-compact .tgfm-dns-module>.tgfm-chart-grid{grid-template-columns:1fr!important}}


/* Desktop columns share a bounded height; large lists scroll inside cards. */
.tgeek-layout-compact .tgeek-status{white-space:nowrap;word-break:normal}
.tgeek-layout-compact .tgeek-overview-columns .tgeek-lan-row{grid-template-columns:minmax(80px,1fr) 56px 94px 94px!important}
.tgeek-layout-compact .tgeek-lan-volume{min-width:0;white-space:nowrap}
@media(min-width:901px){
 .tgeek-layout-compact .tgeek-overview-columns{height:auto;align-items:stretch!important}
 .tgeek-layout-compact .tgeek-overview-column{height:auto;min-height:0;overflow:visible;gap:8px!important}
 .tgeek-layout-compact .tgeek-overview-column>.tgeek-box{min-height:0;box-sizing:border-box}
 .tgeek-layout-compact .tgeek-overview-column:first-child>.tgeek-box{flex:1 0 auto!important;overflow:visible}
 .tgeek-layout-compact .tgeek-overview-column:last-child>.tgeek-box:not(.tgeek-lan-compact){flex:0 0 auto;overflow:visible}
 .tgeek-layout-compact .tgeek-overview-column:last-child>.tgeek-lan-compact{flex:1 0 auto!important;display:flex;flex-direction:column;overflow:visible}
 .tgeek-layout-compact .tgeek-lan-compact>.tgeek-lan-list{flex:0 0 auto;min-height:0;max-height:260px!important;overflow:auto;scrollbar-gutter:stable;overscroll-behavior:contain}
 .tgeek-layout-compact .tgeek-lan-compact>.tgeek-traffic-top,.tgeek-layout-compact .tgeek-lan-compact>.tgeek-compact-fold{flex-shrink:0}
}
@media(max-width:900px){
 .tgeek-layout-compact .tgeek-overview-columns,.tgeek-layout-compact .tgeek-overview-column{height:auto}
 .tgeek-layout-compact .tgeek-lan-list{max-height:260px!important}
}
@media(max-width:500px){.tgeek-layout-compact .tgeek-overview-columns .tgeek-lan-row{grid-template-columns:minmax(70px,1fr) 50px 78px 78px!important;gap:4px!important}}

.tgeek-layout-compact .tgeek-nic-hardware h4{margin:0 0 6px;font-size:12px}
.tgeek-layout-compact .tgeek-nic-list{max-height:155px;overflow:auto}
.tgeek-layout-compact .tgeek-nic-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;padding:5px 0;border-bottom:1px solid var(--border-color-medium, #d8dfe8);font-size:11px}
.tgeek-layout-compact .tgeek-nic-row>div{min-width:0}
.tgeek-layout-compact .tgeek-nic-row>div:last-child{text-align:right}
.tgeek-layout-compact .tgeek-nic-row small{display:block;font-size:10px;opacity:.7;overflow-wrap:anywhere}
.tgeek-layout-compact .tgeek-nic-hardware>small{display:block;font-size:10px;opacity:.65;margin-top:5px}
@media(min-width:901px){.tgeek-layout-compact .tgeek-overview-column:first-child>.tgeek-nic-hardware{flex:0 0 auto!important;max-height:205px;overflow:auto}}

/* Equal outer edges from grid stretching; no fixed chart or dashboard total height. */
@media(min-width:1450px){
 .tgeek-layout-compact .tgfm-analytics-grid{align-items:stretch!important}
 .tgeek-layout-compact .tgfm-analytics-grid>.tgfm-chart-card{align-self:stretch;display:flex;flex-direction:column;margin-top:0!important}
 .tgeek-layout-compact .tgfm-analytics-grid>.tgfm-chart-grid{align-content:stretch;grid-template-rows:auto auto}
 .tgeek-layout-compact .tgfm-analytics-grid .tgfm-chart-card{height:auto!important;min-height:0!important;max-height:none!important;box-sizing:border-box}
 .tgeek-layout-compact .tgfm-analytics-grid>.tgfm-chart-card>.tgfm-scroll{flex:1 1 auto;max-height:320px;overflow:auto}
}

/* Notes belong to the bottom edge, not immediately below a short list. */
.tgeek-layout-compact .tgeek-local-cpu,.tgeek-layout-compact .tgeek-host-cpu{display:flex;flex-direction:column}
.tgeek-layout-compact [data-tgeek-fold="cpu-local-scope"],.tgeek-layout-compact [data-tgeek-fold="cpu-pve-scope"],.tgeek-layout-compact [data-tgeek-fold="lan-scope"]{margin-top:auto!important;flex-shrink:0;padding-top:7px!important}
.tgeek-layout-compact [data-tgeek-fold="cpu-local-trend"],.tgeek-layout-compact [data-tgeek-fold="cpu-pve-trend"]{margin-bottom:7px}
.tgeek-layout-compact .tgeek-lan-list{margin-bottom:7px}
@supports selector(details::details-content){
 .tgeek-layout-compact [data-tgeek-fold="cpu-local-trend"][open],.tgeek-layout-compact [data-tgeek-fold="cpu-pve-trend"][open]{display:flex;flex-direction:column;flex:1 0 auto}
 .tgeek-layout-compact [data-tgeek-fold="cpu-local-trend"]::details-content,.tgeek-layout-compact [data-tgeek-fold="cpu-pve-trend"]::details-content{display:flex;flex-direction:column;flex:1 0 auto}
 .tgeek-layout-compact .tgeek-cpu-trend{display:flex;flex-direction:column;flex:1 0 auto}
 .tgeek-layout-compact .tgeek-cpu-trend-plot{height:auto!important;min-height:80px;flex:1 0 auto;position:relative}
 .tgeek-layout-compact .tgeek-cpu-trend-plot svg{height:100%!important;position:absolute;left:0;top:0;width:100%!important;max-width:100%!important;overflow:hidden!important}
}

/* SVG has its own grid cell: no offset from the full chart width. */
.tgeek-layout-compact .tgeek-cpu-trend{min-width:0;max-width:100%}
.tgeek-layout-compact .tgeek-cpu-trend-plot{min-width:0;max-width:100%;box-sizing:border-box;overflow:hidden}
.tgeek-layout-compact .tgeek-cpu-trend-viewport{position:relative;min-width:0;min-height:80px;overflow:hidden;align-self:stretch}
.tgeek-layout-compact .tgeek-cpu-trend-viewport>svg{position:absolute!important;inset:0!important;display:block;width:100%!important;max-width:100%!important;height:100%!important;overflow:hidden!important;box-sizing:border-box}
@media(max-width:700px){.tgeek-layout-compact .tgeek-system-fields{grid-template-columns:1fr}}
/* Clear desktop containment even if an older module stylesheet remains loaded. */
@media(min-width:901px){
 .tgeek-dashboard,.tgeek-dashboard .tgeek-panel{container-type:normal!important;contain:none!important}
}
/* Keep the verified mobile layout isolated from desktop host sizing. */
@media(max-width:900px){

body.tgeek-dashboard-page .container{width:auto!important;max-width:none!important}
body.tgeek-dashboard-page #view,body.tgeek-dashboard-page #maincontent,body.tgeek-dashboard-page main{max-width:none!important;min-width:0}
body.tgeek-dashboard-page .main-right,body.tgeek-dashboard-page #maincontent>.container{max-width:none}
.tgeek-dashboard{width:100%;max-width:none;min-width:0;box-sizing:border-box;container-type:inline-size}
.tgeek-dashboard .tgeek-inventory{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:18px;padding:14px 16px;margin:0 0 14px;border:1px solid var(--border-color-medium, #d5deeb);background:var(--background-color-high, transparent);color:var(--text-color-highest, inherit);border-radius:12px;font-size:12px}
.tgeek-dashboard .tgeek-inventory h3{font-size:14px;margin:0 0 9px}
.tgeek-inventory-item{display:flex;justify-content:space-between;gap:14px;margin:6px 0}
.tgeek-inventory-item span{color:var(--text-color-high, #64748b);flex-shrink:0}.tgeek-inventory-item strong{text-align:right;overflow-wrap:anywhere}.tgeek-inventory-item strong .tgeek-system-uptime{color:inherit}
.tgeek-disk-inventory{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:8px;max-height:190px;overflow:auto}
.tgeek-disk-item{display:flex;flex-direction:column;gap:4px;padding:8px;background:var(--background-color-medium, #f6f8fb);color:var(--text-color-highest, inherit);border-radius:7px;overflow-wrap:anywhere}
.tgeek-disk-item small{color:var(--text-color-high, #64748b)}
.tgeek-inventory-temperatures{border-top:1px solid #d5deeb;margin-top:10px;padding-top:8px}.tgeek-inventory-temperatures small{color:var(--text-color-high, #64748b)}.tgeek-inventory-temperatures h4{display:none}.tgeek-inventory-temperatures .tgeek-disk-row{display:flex;justify-content:space-between;gap:10px;margin:7px 0}.tgeek-inventory-temperatures p{margin:7px 0}
@media(max-width:900px){.tgeek-dashboard .tgeek-inventory{grid-template-columns:1fr}body.tgeek-dashboard-page .container{width:auto;margin-left:8px;margin-right:8px;padding-left:8px;padding-right:8px}}

/* Shared 24/25 compact dashboard presentation. */
.tgeek-layout-compact .tgeek-inventory{padding:10px 12px!important;gap:12px!important;margin-bottom:8px!important}
.tgeek-layout-compact .tgeek-system-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:3px 14px}
.tgeek-layout-compact .tgeek-inventory-item{margin:2px 0;gap:8px;font-size:11px}
.tgeek-layout-compact .tgeek-system-fields>.tgeek-inventory-item:nth-child(1),.tgeek-layout-compact .tgeek-system-fields>.tgeek-inventory-item:nth-child(3){grid-column:1/-1}
.tgeek-layout-compact .tgeek-box{padding:10px!important;border-radius:9px!important}
.tgeek-layout-compact .tgeek-pve-summary{gap:5px!important;margin:6px 0!important}
.tgeek-layout-compact .tgeek-pve-summary .tgeek-card{padding:7px!important}
.tgeek-layout-compact .tgeek-pve-summary strong{font-size:21px!important}
.tgeek-layout-compact .tgeek-net-card{padding:8px!important}
.tgeek-layout-compact .tgeek-net-grid{font-size:11px!important;gap:5px!important}
.tgeek-layout-compact .tgfm-metrics{margin:5px 0!important}
.tgeek-layout-compact .tgfm-sample-status{font-size:10px;opacity:.7;margin:4px 0}
@media(min-width:1450px){
 .tgeek-layout-compact .tgeek-overview-columns{grid-template-columns:minmax(0,1fr) minmax(0,1.05fr)!important;gap:8px!important}
 .tgeek-layout-compact .tgeek-overview-column{display:flex!important;gap:7px!important}
 .tgeek-layout-compact .tgeek-overview-columns .tgeek-pve-cores{grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:5px!important}
 .tgeek-layout-compact .tgeek-pve-core{font-size:11px!important}
 .tgeek-layout-compact .tgfm-analytics-grid{display:grid;grid-template-columns:minmax(0,1.4fr) minmax(0,1fr);gap:8px;align-items:start}
 .tgeek-layout-compact .tgfm-analytics-grid>.tgfm-chart-grid{grid-template-columns:1fr!important;gap:5px!important}
 .tgeek-layout-compact .tgfm-chart-grid .tgfm-chart-card{min-height:0!important;max-height:210px!important}
 .tgeek-layout-compact .tgfm-donut{height:125px!important}
 .tgeek-layout-compact .tgfm-chart-grid .tgfm-rank{max-height:140px!important}
}

/* Keep the established desktop width; fullscreen topology is independent. */
.tgeek-dashboard.tgeek-layout-compact{width:100%;max-width:1440px;margin-left:auto;margin-right:auto;box-sizing:border-box}
.tgeek-layout-compact .tgeek-overview-columns{gap:8px!important}
.tgeek-layout-compact .tgeek-net-grid{grid-template-columns:repeat(2,minmax(0,1fr))!important}
.tgeek-layout-compact .tgeek-inventory-item{align-items:baseline}
.tgeek-layout-compact .tgfm-controls select{max-width:210px!important}
/* Content-sized cards: no equal-height filler; compact readable rows. */
.tgeek-layout-compact .tgeek-overview-columns{align-items:start!important}
.tgeek-layout-compact .tgeek-pve-heading,.tgeek-layout-compact .tgeek-traffic-top{min-height:20px!important;margin-bottom:6px!important}
.tgeek-layout-compact .tgeek-pve-cores{margin:6px 0!important;gap:5px!important}
.tgeek-layout-compact .tgeek-pve-core{grid-template-columns:76px minmax(24px,1fr) 38px 49px!important;gap:5px!important;line-height:1.3}
.tgeek-layout-compact .tgeek-cpu-trend-plot,.tgeek-layout-compact .tgeek-cpu-trend-plot svg{height:80px!important}
.tgeek-layout-compact .tgeek-compact-fold{padding-top:5px!important;margin-top:5px!important}
.tgeek-layout-compact .tgeek-compact-fold[open]>summary{margin-bottom:5px!important}
.tgeek-layout-compact .tgeek-net-mini{margin:6px 0 4px!important;font-size:13px!important}
.tgeek-layout-compact .tgeek-lan-list{max-height:225px!important;margin-top:5px!important}
.tgeek-layout-compact .tgfm-root{margin:7px 0!important}
.tgeek-layout-compact .tgfm-chart-card{padding:8px!important;margin-top:6px!important}
.tgeek-layout-compact .tgfm-dns-module>svg{height:55px!important;display:block}
.tgeek-layout-compact .tgfm-dns-module>.tgfm-chart-grid{grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:7px!important}
.tgeek-layout-compact .tgfm-dns-module .tgfm-chart-card{min-height:0!important;height:auto!important;max-height:145px!important}
.tgeek-layout-compact .tgfm-dns-ranks{max-height:108px!important}
.tgeek-layout-compact .tgfm-dns-row{padding:3px 0!important;gap:3px!important}
.tgeek-layout-compact .tgfm-metric{padding:5px 7px!important}
.tgeek-layout-compact .tgfm-metric strong{font-size:16px!important}
@media(max-width:1100px){.tgeek-layout-compact .tgeek-pve-cores{grid-template-columns:1fr!important}}
@media(max-width:650px){.tgeek-layout-compact .tgfm-dns-module>.tgfm-chart-grid{grid-template-columns:1fr!important}}


/* Desktop columns share a bounded height; large lists scroll inside cards. */
.tgeek-layout-compact .tgeek-status{white-space:nowrap;word-break:normal}
.tgeek-layout-compact .tgeek-overview-columns .tgeek-lan-row{grid-template-columns:minmax(80px,1fr) 56px 94px 94px!important}
.tgeek-layout-compact .tgeek-lan-volume{min-width:0;white-space:nowrap}
@media(min-width:901px){
 .tgeek-layout-compact .tgeek-overview-columns{height:auto;align-items:stretch!important}
 .tgeek-layout-compact .tgeek-overview-column{height:auto;min-height:0;overflow:visible;gap:8px!important}
 .tgeek-layout-compact .tgeek-overview-column>.tgeek-box{min-height:0;box-sizing:border-box}
 .tgeek-layout-compact .tgeek-overview-column:first-child>.tgeek-box{flex:1 0 auto!important;overflow:visible}
 .tgeek-layout-compact .tgeek-overview-column:last-child>.tgeek-box:not(.tgeek-lan-compact){flex:0 0 auto;overflow:visible}
 .tgeek-layout-compact .tgeek-overview-column:last-child>.tgeek-lan-compact{flex:1 0 auto!important;display:flex;flex-direction:column;overflow:visible}
 .tgeek-layout-compact .tgeek-lan-compact>.tgeek-lan-list{flex:0 0 auto;min-height:0;max-height:260px!important;overflow:auto;scrollbar-gutter:stable;overscroll-behavior:contain}
 .tgeek-layout-compact .tgeek-lan-compact>.tgeek-traffic-top,.tgeek-layout-compact .tgeek-lan-compact>.tgeek-compact-fold{flex-shrink:0}
}
@media(max-width:900px){
 .tgeek-layout-compact .tgeek-overview-columns,.tgeek-layout-compact .tgeek-overview-column{height:auto}
 .tgeek-layout-compact .tgeek-lan-list{max-height:260px!important}
}
@media(max-width:500px){.tgeek-layout-compact .tgeek-overview-columns .tgeek-lan-row{grid-template-columns:minmax(70px,1fr) 50px 78px 78px!important;gap:4px!important}}

.tgeek-layout-compact .tgeek-nic-hardware h4{margin:0 0 6px;font-size:12px}
.tgeek-layout-compact .tgeek-nic-list{max-height:155px;overflow:auto}
.tgeek-layout-compact .tgeek-nic-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;padding:5px 0;border-bottom:1px solid var(--border-color-medium, #d8dfe8);font-size:11px}
.tgeek-layout-compact .tgeek-nic-row>div{min-width:0}
.tgeek-layout-compact .tgeek-nic-row>div:last-child{text-align:right}
.tgeek-layout-compact .tgeek-nic-row small{display:block;font-size:10px;opacity:.7;overflow-wrap:anywhere}
.tgeek-layout-compact .tgeek-nic-hardware>small{display:block;font-size:10px;opacity:.65;margin-top:5px}
@media(min-width:901px){.tgeek-layout-compact .tgeek-overview-column:first-child>.tgeek-nic-hardware{flex:0 0 auto!important;max-height:205px;overflow:auto}}

/* Equal outer edges from grid stretching; no fixed chart or dashboard total height. */
@media(min-width:1450px){
 .tgeek-layout-compact .tgfm-analytics-grid{align-items:stretch!important}
 .tgeek-layout-compact .tgfm-analytics-grid>.tgfm-chart-card{align-self:stretch;display:flex;flex-direction:column;margin-top:0!important}
 .tgeek-layout-compact .tgfm-analytics-grid>.tgfm-chart-grid{align-content:stretch;grid-template-rows:auto auto}
 .tgeek-layout-compact .tgfm-analytics-grid .tgfm-chart-card{height:auto!important;min-height:0!important;max-height:none!important;box-sizing:border-box}
 .tgeek-layout-compact .tgfm-analytics-grid>.tgfm-chart-card>.tgfm-scroll{flex:1 1 auto;max-height:320px;overflow:auto}
}

/* Notes belong to the bottom edge, not immediately below a short list. */
.tgeek-layout-compact .tgeek-local-cpu,.tgeek-layout-compact .tgeek-host-cpu{display:flex;flex-direction:column}
.tgeek-layout-compact [data-tgeek-fold="cpu-local-scope"],.tgeek-layout-compact [data-tgeek-fold="cpu-pve-scope"],.tgeek-layout-compact [data-tgeek-fold="lan-scope"]{margin-top:auto!important;flex-shrink:0;padding-top:7px!important}
.tgeek-layout-compact [data-tgeek-fold="cpu-local-trend"],.tgeek-layout-compact [data-tgeek-fold="cpu-pve-trend"]{margin-bottom:7px}
.tgeek-layout-compact .tgeek-lan-list{margin-bottom:7px}
@supports selector(details::details-content){
 .tgeek-layout-compact [data-tgeek-fold="cpu-local-trend"][open],.tgeek-layout-compact [data-tgeek-fold="cpu-pve-trend"][open]{display:flex;flex-direction:column;flex:1 0 auto}
 .tgeek-layout-compact [data-tgeek-fold="cpu-local-trend"]::details-content,.tgeek-layout-compact [data-tgeek-fold="cpu-pve-trend"]::details-content{display:flex;flex-direction:column;flex:1 0 auto}
 .tgeek-layout-compact .tgeek-cpu-trend{display:flex;flex-direction:column;flex:1 0 auto}
 .tgeek-layout-compact .tgeek-cpu-trend-plot{height:auto!important;min-height:80px;flex:1 0 auto;position:relative}
 .tgeek-layout-compact .tgeek-cpu-trend-plot svg{height:100%!important;position:absolute;left:0;top:0;width:100%!important;max-width:100%!important;overflow:hidden!important}
}

/* SVG has its own grid cell: no offset from the full chart width. */
.tgeek-layout-compact .tgeek-cpu-trend{min-width:0;max-width:100%}
.tgeek-layout-compact .tgeek-cpu-trend-plot{min-width:0;max-width:100%;box-sizing:border-box;overflow:hidden}
.tgeek-layout-compact .tgeek-cpu-trend-viewport{position:relative;min-width:0;min-height:80px;overflow:hidden;align-self:stretch}
.tgeek-layout-compact .tgeek-cpu-trend-viewport>svg{position:absolute!important;inset:0!important;display:block;width:100%!important;max-width:100%!important;height:100%!important;overflow:hidden!important;box-sizing:border-box}
@media(max-width:700px){.tgeek-layout-compact .tgeek-system-fields{grid-template-columns:1fr}}

}

`;
        let hardware = data[1] || {};
        const slot = E('div', {}, [panel.render(data[0], hardware, true)]);
        // Keep independently refreshed modules mounted across hardware updates.
        const extras = E('div', {class:'tgeek-panel tgeek-persistent-modules'}, [topology.render(), ...panel.renderExtras()]);
        const temperatures = E('div', {class:'tgeek-inventory-temperatures'}, [panel.diskDetails(data[0])]);
        const uptimeNode = E('span', {class:'tgeek-system-uptime'}, formatUptime(uptimeValue(data[0], hardware.uptime_seconds)));
        let inventoryNode = inventory(hardware, temperatures, uptimeNode);
        const root = E('div', {class:'tgeek-dashboard tgeek-layout-compact'}, [E('style', {}, css), inventoryNode, slot, extras]);
        let busy = false;
        let pendingRetry = null;
        let pendingRetryDelay = 1000;
        let flowRetryStarted = null;
        const refreshDashboard = function() {
            if (busy || document.hidden || !root.isConnected) return Promise.resolve();
            busy = true;
            return panel.load().then(result => {
                if (!root.isConnected) return;
                const output = result && typeof result.output === 'string' ? result.output : '';
                const pending = !!(result && (result.pending === true || output.includes('TGEEK_SENSOR_PENDING')));
                const flowUnavailable = output.includes('TGEEK_DEVICE_UNAVAILABLE');
                if (flowUnavailable) {
                    if (flowRetryStarted === null) flowRetryStarted = Date.now();
                } else {
                    flowRetryStarted = null;
                }
                // The conntrack scan is detached and bounded. Check its cached report
                // promptly after the first visit, but stop short retries after 30s if
                // accounting is disabled or the router cannot provide conntrack data.
                const retryFlow = flowUnavailable && flowRetryStarted !== null && Date.now() - flowRetryStarted < 30000;
                if (pending || retryFlow) {
                    if (pendingRetry === null) {
                        const delay = pendingRetryDelay;
                        pendingRetryDelay = Math.min(pendingRetryDelay + 1000, 3000);
                        pendingRetry = setTimeout(() => { pendingRetry = null; refreshDashboard(); }, delay);
                    }
                } else if (pendingRetry !== null) {
                    clearTimeout(pendingRetry);
                    pendingRetry = null;
                    pendingRetryDelay = 1000;
                } else {
                    pendingRetryDelay = 1000;
                }
                const oldList=slot.querySelector('.tgeek-lan-list');
                const listScroll=oldList?oldList.scrollTop:0;
                const pageScroll=window.scrollY;
                const child = panel.render(result, hardware, true);
                slot.replaceChildren(child);
                const newList=slot.querySelector('.tgeek-lan-list');
                if(newList)newList.scrollTop=listScroll;
                if(window.scrollY!==pageScroll)window.scrollTo(window.scrollX,pageScroll);
                temperatures.replaceChildren(panel.diskDetails(result));
                const uptime = uptimeValue(result, null);
                if (uptime !== null) uptimeNode.textContent = formatUptime(uptime) + (result.stale ? '（上次采样）' : '');
            }).catch(() => {}).finally(() => {busy = false;});
        };
        // Paint the dashboard shell first, then start the bounded sampler.
        setTimeout(refreshDashboard, 250);
        fs.exec('/usr/libexec/tgeek-panel-hardware', []).then(r => {
            try { hardware = r.code === 0 ? JSON.parse(r.stdout) : hardware; } catch (_) {}
            if (!root.isConnected) return;
            const nextInventory = inventory(hardware, temperatures, uptimeNode);
            inventoryNode.replaceWith(nextInventory);
            inventoryNode = nextInventory;
        }).catch(() => {});
        // The panel refresh rebuilds the LAN table and trend DOM; keep it at 15s to avoid
        // repeated full-page subtree replacement while preserving independent CPU sampling.
        poll.add(refreshDashboard, 15);
        return root;
    }
});

