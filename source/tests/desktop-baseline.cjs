// Compare emitted styles against the versions the user identified as working.
// This checks viewport-conditional rules, not a native browser layout engine.
const fs=require('fs'),assert=require('assert/strict');
const root=__dirname+'/../root/www/luci-static/resources/';
const src=fs.readFileSync(root+'view/tgeek/dashboard.js','utf8');
const E=(tag,attrs,children)=>({tag,attrs:attrs||{},children,replaceChildren(){}});
const view=new Function('view','fs','poll','panel','E','document','topology',src)({extend:x=>x},{},{add(){}},{renderExtras:()=>[],render:()=>E('div',{},[]),diskDetails:()=>E('div',{},[])},E,{body:{classList:{add(){}}},hidden:false},{render:()=>E('section',{},[])});
const page=view.render([{output:'TGEEK_TIME\t10'},{firmware_major:24,firmware:'OpenWrt fixture',disks:[]}]);
const css=page.children[0].children;
const desktop=fs.readFileSync(__dirname+'/fixtures/desktop-1.8.3.css','utf8'),mobile=fs.readFileSync(__dirname+'/fixtures/mobile-1.9.2.css','utf8');
function rulesAt(css,width){
 const out=new Map();css=css.replace(/\/\*[\s\S]*?\*\//g,'');
 function visit(s){
  let start=0;
  while(start<s.length){
   const open=s.indexOf('{',start);if(open<0)break;let depth=1,quote='',i=open+1;
   for(;i<s.length&&depth;i++){const c=s[i];if(quote){if(c==='\\')i++;else if(c===quote)quote='';}else if(c==='"'||c==="'")quote=c;else if(c==='{')depth++;else if(c==='}')depth--;}
   assert.equal(depth,0,'balanced CSS blocks');const head=s.slice(start,open).trim(),body=s.slice(open+1,i-1);start=i;
   if(head.startsWith('@media')||head.startsWith('@container')){
    const mins=[...head.matchAll(/min-width\s*:\s*([\d.]+)px/g)],maxs=[...head.matchAll(/max-width\s*:\s*([\d.]+)px/g)];
    if(mins.every(m=>width>=+m[1])&&maxs.every(m=>width<=+m[1]))visit(body);
   }else if(head.startsWith('@supports'))visit(body);
   else{
    for(const selector of head.split(',')){
    const key=selector.trim().replace(/\s+/g,' '),values=out.get(key)||new Map();
    for(const d of body.split(';')){const at=d.indexOf(':');if(at<0)continue;const property=d.slice(0,at).trim(),v=d.slice(at+1).trim();if(property&&(!values.get(property)?.includes('!important')||v.includes('!important')))values.set(property,v);}
    out.set(key,values);
    }
   }
  }
 }
 visit(css);return [...out].sort(([a],[b])=>a.localeCompare(b)).map(([s,m])=>[s,[...m].sort(([a],[b])=>a.localeCompare(b))]);
}
function withoutExplicitDefaults(rules){return rules.map(([sel,ds])=>[sel,ds.filter(([key,value])=>!((key==='container-type'&&value==='normal!important')||(key==='contain'&&value==='none!important')))]).filter(([,ds])=>ds.length);}
for(const width of [901,1024,1440,1920,3440]){
 const rules=rulesAt(css,width),root=new Map(rules.find(([sel])=>sel==='.tgeek-dashboard')[1]);
 assert.equal(root.get('container-type'),'normal!important');assert.equal(root.get('contain'),'none!important');
 assert.deepEqual(withoutExplicitDefaults(rules),rulesAt(desktop,width),'desktop matches 1.8.3 plus explicit initial containment values at '+width);
}
for(const width of [320,390,768,900])assert.deepEqual(rulesAt(css,width),rulesAt(mobile,width),'mobile matches 1.9.2 at '+width);
assert.notDeepEqual(rulesAt(mobile,1440),rulesAt(desktop,1440),'the previous desktop containment regression is detected');
const panelSource=fs.readFileSync(root+'tgeek/panel.js','utf8');
const line=panelSource.split('\n').find(l=>l.includes("'@media(max-width:900px){.tgeek-panel{width:100%;"));assert.ok(line);
const extra=new Function('return '+line.slice(line.indexOf("'"))+';')();
assert.equal(rulesAt(extra,1440).length,0,'newer panel containment must not apply on desktop');
assert.deepEqual(rulesAt(extra,390),rulesAt(fs.readFileSync(__dirname+'/fixtures/panel-mobile-1.9.2.css','utf8'),390));
console.log('PASS: emitted desktop CSS equals working 1.8.3 across five sizes; mobile CSS equals 1.9.2 across four sizes; the earlier desktop size-containment rule is caught and excluded');
