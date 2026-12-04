const fs=require('fs'),assert=require('assert/strict');
const source=fs.readFileSync(__dirname+'/render.cjs','utf8');
const prefix=source.slice(0,source.indexOf('(async()=>'));
const setup=new Function('require','__dirname',prefix+`
Node.prototype.querySelectorAll=function(selector){return collect(this).filter(n=>String(n.attrs?.class||'').split(' ').includes(selector.slice(1)));};
return setup;`)(require,__dirname);
(async()=>{
 const x=setup({oaf:true});x.addon.render();await x.addon.startup;
 const rank=()=>x.addon.body.querySelectorAll('.tgfm-rank')[0];
 rank().scrollTop=110;rank().scrollLeft=12;
 const pending=x.addon.refresh();rank().scrollTop=145;await pending;
 assert.equal(rank().scrollTop,145,'refresh must preserve latest position, including scrolling during collection');
 assert.equal(rank().scrollLeft,12);
 const previous=rank();x.addon.draw();assert.notEqual(rank(),previous);assert.equal(rank().scrollTop,145);
 rank().children[0].attrs.click();assert.ok(x.addon.device);assert.equal(rank().scrollTop,undefined,'new filter must start with default position');
 console.log('PASS: automatic refresh and redraw retain both scroll axes; scrolling during collection is retained; device change resets position');
})().catch(e=>{console.error(e);process.exitCode=1;});
