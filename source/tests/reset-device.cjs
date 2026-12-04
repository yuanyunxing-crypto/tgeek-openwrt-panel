const fs=require('fs'),assert=require('assert/strict');
const text=fs.readFileSync(__dirname+'/render.cjs','utf8');
const setup=new Function('require','__dirname',text.slice(0,text.indexOf('(async()=>'))+'\nreturn setup;')(require,__dirname);
const collect=n=>!n||typeof n!=='object'?[]:[n,...(Array.isArray(n.children)?n.children:[n.children]).flatMap(collect)];
(async()=>{
 const x=setup({proxy:true,oaf:true,dns:false});x.addon.render();await x.addon.startup;
 const find=(tag,label)=>collect(x.addon.body).find(n=>n.tag===tag&&n.children===label);
 const rank=()=>collect(x.addon.body).find(n=>n.tag==='button'&&n.attrs?.class==='tgfm-rank-row');
 rank().attrs.click();assert.ok(x.addon.device);
 assert.ok(find('button','返回全部设备'));
 find('button','返回全部设备').attrs.click();assert.equal(x.addon.device,'');
 rank().attrs.click();assert.ok(x.addon.device);rank().attrs.click();assert.equal(x.addon.device,'');
 rank().attrs.click();collect(x.addon.body).find(n=>n.tag==='select'&&n.attrs?.['aria-label']==='设备筛选').attrs.change({target:{value:''}});assert.equal(x.addon.device,'');
 console.log('PASS: rank selection, visible reset, repeated click toggle and dropdown reset');
})();
