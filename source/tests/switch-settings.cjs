const assert=require('node:assert/strict'),fs=require('node:fs');
const script=fs.readFileSync('root/www/luci-static/resources/tgeek/switches.js','utf8');
const E=(tag,attrs={},children=[])=>({
 tag,attrs,value:attrs.value||'',style:{},children:Array.isArray(children)?children:[children],
 addEventListener(){},replaceChildren(...items){this.children=items;}
});
let rows=[{address:'192.0.2.20',label:'Test switch',version:'web',enabled:true,web_url:'http://192.0.2.20'}];
let modal,stale=true,refreshed=0;
const methods={
 status:()=>({targets:rows}),
 save:(address,label,version)=>({targets:rows=rows.map(row=>({...row,address,label,version}))}),
 remove:address=>({targets:stale?rows:(rows=rows.filter(row=>row.address!==address))})
};
const switches=new Function('baseclass','rpc','ui','E',script)({extend:m=>m},{
 declare:({method,reject})=>{assert.equal(reject,true);return async(...args)=>methods[method](...args);}
},{showModal:(_,children)=>{modal=children;},hideModal:()=>{modal=null;}},E);
const nodes=()=>modal.flatMap(function walk(n){return n&&typeof n==='object'?[n,...n.children.flatMap(walk)]:[];});
const button=label=>nodes().find(n=>n.tag==='button'&&n.children[0]===label);
(async()=>{
 await switches.open(()=>{refreshed++;});
 assert(button('编辑')&&button('移除'));
 button('编辑').attrs.click();
 const name=nodes().find(n=>n.tag==='input'&&n.value==='Test switch');
 name.value='Updated';
 const community=nodes().find(n=>n.tag==='input'&&n.attrs.placeholder==='留空保留原值'&&n.attrs.type==='password');
 assert(community);
 assert(nodes().some(n=>n.tag==='label'&&n.style.display==='none'&&n.children[0].children[0]==='只读团体字'));
 await button('保存修改').attrs.click();
 assert.equal(rows[0].label,'Updated');
 await button('移除').attrs.click();
 assert.equal(rows.length,1);
 assert(nodes().some(n=>n.textContent?.includes('未确认')));
 stale=false;await button('移除').attrs.click();
 assert.equal(rows.length,0);
 assert(nodes().some(n=>n.children.includes('暂无已保存的交换机')));
 assert.equal(refreshed,2);
 console.log('PASS: saved switch list, edit, confirmed remove, empty state and Web field visibility');
})().catch(e=>{console.error(e);process.exitCode=1;});
