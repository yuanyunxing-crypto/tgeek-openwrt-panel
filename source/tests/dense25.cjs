const fs=require('fs'),assert=require('assert/strict');
const source=fs.readFileSync(__dirname+'/../root/www/luci-static/resources/view/tgeek/dashboard.js','utf8');
const E=(tag,attrs,children)=>({tag,attrs:attrs||{},children,replaceChildren(){}});
function page(firmware_major){
 const view=new Function('view','fs','poll','panel','E','document','topology',source)({extend:x=>x},{},{add(){}},{renderExtras:()=>[],render:()=>E('div',{},[]),diskDetails:()=>E('div',{},[])},E,{body:{classList:{add(){}}},hidden:false},{render:()=>E('section',{},[])});
 return view.render([{output:'TGEEK_TIME\t10'},{firmware_major,firmware:'OpenWrt '+firmware_major+'.10',disks:[]}]);
}
assert.ok(page(25).attrs.class.includes('tgeek-layout-compact'));
assert.equal(page(24).attrs.class,page(25).attrs.class);
assert.ok(source.includes('@media(min-width:1450px)'));
assert.ok(source.includes('.tgeek-overview-column{display:flex!important;gap:7px!important}'));
assert.ok(source.includes('.tgfm-analytics-grid{display:grid;'));
assert.ok(!source.includes('max-width:1440px'));assert.ok(source.includes('max-width:none;margin-left:0;margin-right:0'));assert.ok(source.includes('@container(min-width:1600px)'));
assert.ok(!source.includes('height:clamp(460px,58vh,560px)'));
assert.ok(source.includes('height:auto;align-items:stretch!important'));
assert.ok(source.includes('max-height:260px!important;overflow:auto'));
assert.ok(source.includes('white-space:nowrap;word-break:normal'));
assert.ok(!source.includes('flex:1 1 0'));
assert.ok(source.includes('flex:1 0 auto!important;display:flex'));
assert.ok(source.includes('flex:0 0 auto;min-height:0;max-height:260px!important'));
assert.ok(source.includes('[data-tgeek-fold="lan-scope"]{margin-top:auto!important'));
assert.ok(source.includes('[data-tgeek-fold="cpu-pve-scope"]'));
assert.ok(source.includes('@supports selector(details::details-content)'));
assert.ok(!source.includes('left:50px'));
assert.ok(source.includes('.tgeek-cpu-trend-viewport>svg{position:absolute!important;inset:0!important'));
console.log('PASS: shared 24/25 compact layout, content-sized two columns, application chart group present');
