// Actual LuCI settings module with DOM/RPC fixtures; no browser or device.
const fs=require('node:fs'),assert=require('node:assert/strict');
const source=fs.readFileSync('root/www/luci-static/resources/tgeek/wireless.js','utf8');
class Element{
 constructor(tag,attrs={},children=[]){this.tag=tag;this.attrs=attrs;this.style={};this.value=attrs.value||'';this.checked=false;this.disabled=Object.hasOwn(attrs,'disabled');this.handlers={};this.children=[];this.replaceChildren(...(Array.isArray(children)?children:[children]));}
 replaceChildren(...children){this.children=children.filter(x=>x!==undefined&&x!==null);}
 addEventListener(type,fn){this.handlers[type]=fn;}
 get textContent(){return this._text===undefined?this.children.map(x=>typeof x==='string'?x:x.textContent).join(''):this._text;}
 set textContent(v){this._text=String(v);this.children=[];}
}
const E=(...args)=>new Element(...args),calls=[];let staleRemoval=false,targets=[{id:'fixture',address:'10.99.0.2',kind:'http',vendor:'auto',port:80,username:'monitor',credentials_configured:true}],modal,refreshes=0,reject=false;
const rpc={declare:({method,reject:rejectRPC})=>async(...args)=>{
 assert.equal(rejectRPC,true);
 calls.push({method,args});if(reject)throw Error('fixture denied');
 if(method==='status')return {targets};
 if(method==='save'){
  targets=targets.filter(t=>t.id!==args[10]).concat({
   id:'new',address:args[0],kind:args[1],vendor:args[2],username:args[3],port:args[7],credentials_configured:true
  });return {targets};
 }
 if(!staleRemoval)targets=targets.filter(t=>t.id!==args[0]);
 return {targets};
}};
const ui={showModal:(title,body)=>{modal={title,body};},hideModal:()=>{modal=null;}};
const Klass=new Function('baseclass','rpc','ui','E',source)({extend:methods=>class{constructor(){Object.assign(this,methods);}}},rpc,ui,E);
assert.equal(typeof Klass,'function');const component=new Klass();
function all(){const out=[];function walk(n){if(n instanceof Element){out.push(n);n.children.forEach(walk);}}modal.body.forEach(walk);return out;}
function button(label){const n=all().find(n=>n.tag==='button'&&n.textContent===label);assert(n,label);return n;}
function input(placeholder){const n=all().find(n=>n.tag==='input'&&n.attrs.placeholder===placeholder);assert(n,placeholder);return n;}
(async()=>{
 await component.open({wireless:{targets:[{address:'10.99.0.2',reason:'测试状态'}]}},()=>{refreshes++;});
 assert.equal(modal.title,'无线终端识别');assert(all().some(n=>n.textContent.includes('测试状态')));
 assert.equal(button('移除').disabled,false);assert.equal(button('编辑').disabled,false);
 button('编辑').attrs.click();const password=input('首次填写；修改时留空保留'),community=input('交换机 / AC 上已有的只读团体名');assert.equal(password.value,'');assert.equal(community.value,'');
 password.value='fixture-new-password';await button('保存修改').attrs.click();
 const saved=calls.find(c=>c.method==='save');assert.deepEqual(saved.args,['10.99.0.2','http','auto','monitor','fixture-new-password','','',80,false,true,'fixture','','']);assert.equal(password.value,'');assert.equal(community.value,'');assert.equal(refreshes,1);
 button('添加连接').attrs.click();input('主 Mesh / AC 的管理 IP').value='10.99.0.3';
 const select=all().find(n=>n.tag==='select'&&n.children.some(c=>c.attrs?.value==='snmp'));select.value='snmp';select.handlers.change();community.value='fixture-community';
 await button('保存接入').attrs.click();const last=calls.filter(c=>c.method==='save').at(-1);assert.equal(last.args[1],'snmp');assert.equal(last.args[5],'fixture-community');assert.equal(last.args[7],161);assert.equal(community.value,'');
 staleRemoval=true;await button('移除').attrs.click();assert(all().some(n=>n.textContent.includes('未确认')));assert.equal(refreshes,2);
 staleRemoval=false;await button('移除').attrs.click();assert.equal(calls.at(-1).method,'remove');assert.equal(refreshes,3);assert.equal(targets.length,0);
 await component.open({},()=>{});assert(all().some(n=>n.textContent.includes('暂无已保存连接')));
 reject=true;await component.open({},()=>{});assert(all().some(n=>n.textContent.includes('fixture denied')));assert.equal(calls.at(-1).method,'status');
 assert(!source.includes('innerHTML'));console.log('PASS: actual in-card settings module, sanitized edit, JSON RPC arguments, secret fields cleared, protocol defaults, save/remove refresh and read-permission failure; DOM simulation');
})().catch(e=>{console.error(e);process.exitCode=1;});
