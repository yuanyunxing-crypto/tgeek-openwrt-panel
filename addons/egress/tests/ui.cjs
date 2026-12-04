const fs=require('fs'),assert=require('assert/strict');
const source=fs.readFileSync(__dirname+'/../root/www/luci-static/resources/view/tgeek/egress.js','utf8');
const collect=n=>n&&typeof n==='object'?[n,...(n.children||[]).flatMap(collect)]:[];
class Node{
 constructor(tag,attrs={},children=[]){this.tag=tag;this.attrs=attrs;this.children=(Array.isArray(children)?children:[children]).flat(Infinity).filter(x=>x!=null);this.isConnected=true;this.value=attrs.value||'';this.scrollTop=0;this.scrollLeft=0;this.open=false;}
 querySelectorAll(selector){return collect(this).filter(n=>selector.startsWith('.')?String(n.attrs.class||'').split(' ').includes(selector.slice(1)):n.tag===selector);}
 querySelector(s){return this.querySelectorAll(s)[0]||null;}
 replaceChildren(...nodes){this.children=nodes.flat(Infinity);}
 appendChild(n){this.children.push(n);}
}
const E=(tag,a,c)=>new Node(tag,a,c);
const sample=()=>({status:'ok',sampled_at:Date.now()/1000,interfaces:[{name:'custom_line',device:'eth9.87',up:true,role:'egress_candidate',addresses:[],defaults:[]}],devices:[{address:'192.0.2.8',exits:['eth9.87'],inferred:1,pending:0}],connections:[{device:'192.0.2.8',source:'conntrack',status:'inferred',exit_device:'eth9.87',family:4,reason:'<script>test</script>',sampled_at:Date.now()/1000,evidence:['route lookup']}],warnings:[],capabilities:{network:true}});
let polls=[],calls=0,next=sample(),fail=false;
const page=new Function('view','fs','poll','E','document','L','window',source)({extend:x=>x},{exec:async(path,args)=>{assert.equal(path,'/usr/libexec/tgeek-egress-snapshot');assert.deepEqual(args,[]);calls++;if(fail)throw Error();return {code:0,stdout:JSON.stringify(next)};}},{add:(fn,n)=>polls.push([fn,n])},E,global.doc={hidden:false},{url:p=>'/'+p},{scrollX:0,scrollY:500,scrollTo(){}});
(async()=>{
 const fixture=sample();fixture.interfaces.unshift(null);fixture.interfaces[1].addresses=[null,{family:4,address:'192.0.2.1'}];fixture.interfaces[1].defaults=[null,{family:4,table:'main'}];fixture.connections.unshift(null);fixture.devices.unshift(null);next=fixture;
 const tree=page.render(await page.load());assert.equal(polls[0][1],15);
 page.output.querySelectorAll('.tgeek-egress-scroll')[1].scrollTop=150;
 page.output.querySelectorAll('.tgeek-egress-scroll')[1].scrollLeft=77;
 await polls[0][0]();assert.equal(page.output.querySelectorAll('.tgeek-egress-scroll')[1].scrollTop,150);assert.equal(page.output.querySelectorAll('.tgeek-egress-scroll')[1].scrollLeft,77);
 page.device='192.0.2.8';page.deviceSelect.value=page.device;next.devices=[];await polls[0][0]();assert.equal(page.device,'192.0.2.8');assert.equal(page.deviceSelect.value,page.device);assert.ok(page.deviceSelect.children.some(n=>n.attrs.value===page.device));
 fail=true;await polls[0][0]();assert.ok(page.notice.textContent.includes('过期'));assert.ok(page.error);
 const before=calls;doc.hidden=true;await polls[0][0]();assert.equal(calls,before);doc.hidden=false;page.paused=true;await polls[0][0]();assert.equal(calls,before);page.paused=false;page.root.isConnected=false;await polls[0][0]();assert.equal(calls,before);
 page.data.sampled_at=Date.now()/1000-100;page.draw();assert.ok(page.notice.textContent.includes('90 秒'));assert.equal(page.output.querySelectorAll('tr').length,2,'expired connections replaced by empty-state row');
 assert.ok(!source.includes('innerHTML'));assert.ok(!source.includes('api.secret'));
 console.log('PASS: UI refresh preserves both scroll axes/filter, hidden/paused/detached gates, stale/error expiry, fixed RPC command and text-only rendering');
})().catch(e=>{console.error(e);process.exitCode=1});
