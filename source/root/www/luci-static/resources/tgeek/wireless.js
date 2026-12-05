'use strict';
'require baseclass';
'require rpc';
'require ui';

const status=rpc.declare({object:'tgeek.wireless',method:'status',expect:{'':{}}});
const save=rpc.declare({object:'tgeek.wireless',method:'save',params:['address','kind','vendor','username','password','community','key_name','port','https','enabled'],expect:{'':{}}});
const remove=rpc.declare({object:'tgeek.wireless',method:'remove',params:['id'],expect:{'':{}}});
const text=v=>typeof v==='string'?v.slice(0,160):'';
let opening=false;
return baseclass.extend({
 async open(snapshot,refresh){
  if(opening)return;opening=true;
  try{
   const current=await status();if(current.error)throw Error(text(current.error));
   const targets=Array.isArray(current.targets)?current.targets:[];
   const address=E('input',{class:'cbi-input-text',placeholder:'主 Mesh / AC 的管理 IP',autocomplete:'off'});
   const kind=E('select',{class:'cbi-input-select'},[E('option',{value:'http'},'华硕 / 领势本机 API'),E('option',{value:'snmp'},'H3C AC / AP 只读 SNMP'),E('option',{value:'ssh'},'锐捷 / H3C 只读 SSH')]);
   const vendor=E('select',{class:'cbi-input-select'},[E('option',{value:'auto'},'自动识别 API'),E('option',{value:'asus'},'华硕'),E('option',{value:'linksys'},'领势')]);
   const port=E('input',{class:'cbi-input-text',type:'number',value:'80',min:'1',max:'65535'});
   const https=E('input',{type:'checkbox'});
   const user=E('input',{class:'cbi-input-text',value:'admin',autocomplete:'off'});
   const password=E('input',{class:'cbi-input-text',type:'password',placeholder:'首次填写；修改时留空保留',autocomplete:'new-password'});
   const community=E('input',{class:'cbi-input-text',type:'password',placeholder:'交换机 / AC 上已有的只读团体名',autocomplete:'new-password'});
   const key=E('input',{class:'cbi-input-text',placeholder:'TGEEK keys 目录内的私钥文件名',autocomplete:'off'});
   const note=E('p',{}),feedback=E('p',{'role':'status'}),list=E('div',{});
   const row=(label,input)=>E('label',{style:'display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:9px 0'},[E('span',{style:'min-width:110px'},label),input]);
   const vr=row('API 类型',vendor),hr=row('使用 HTTPS',https),ur=row('登录账号',user),pr=row('登录密码',password),cr=row('只读团体名',community),kr=row('SSH 私钥文件',key);
   const controls=[vr,hr,ur,pr,cr,kr];
   const mode=()=>{for(const r of controls)r.style.display='none';for(const r of kind.value==='http'?[vr,hr,ur,pr]:kind.value==='snmp'?[cr]:[ur,kr])r.style.display='flex';note.textContent=kind.value==='ssh'?'SSH 需本机 OpenSSH 客户端及已配置的只读密钥、主机密钥；仅执行当前无线客户端查询。':kind.value==='snmp'?'读取 H3C 当前无线关联 MAC；不写交换机 / AC，不开启原本关闭的服务。':'读取主 Mesh 当前客户端表；型号无需填写，自动识别失败时可指定华硕或领势。';};
   kind.addEventListener('change',()=>{port.value=kind.value==='snmp'?'161':kind.value==='ssh'?'22':https.checked?'443':'80';mode();});
   https.addEventListener('change',()=>{if(kind.value==='http'&&['80','443'].includes(port.value))port.value=https.checked?'443':'80';});
   let busy=false;
   const submit=E('button',{class:'cbi-button cbi-button-positive',click:async()=>{
    if(busy)return;busy=true;submit.disabled=true;feedback.textContent='正在保存 TGEEK 接入设置…';
    try{const r=await save(address.value.trim(),kind.value,vendor.value,user.value,password.value,community.value,key.value,Number(port.value),!!https.checked,true);if(r.error)throw Error(text(r.error));password.value='';community.value='';feedback.textContent='已保存。只更新 TGEEK 自身设置；下一轮读取当前终端。';renderTargets(r.targets);await refresh?.();}
    catch(e){feedback.textContent=text(e.message)||'保存失败';}finally{busy=false;submit.disabled=false;}
   }},'保存接入');
   function renderTargets(rows){list.replaceChildren(...(Array.isArray(rows)?rows:[]).map(t=>E('div',{style:'display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:8px 0'},[
    E('span',{},text(t.address)+' · '+text(t.kind)+' · '+(t.credentials_configured?'认证已保存':'设置无效')),
    E('button',{class:'cbi-button',click:()=>{address.value=text(t.address);kind.value=text(t.kind)||'http';vendor.value=text(t.vendor)||'auto';port.value=String(t.port||80);user.value=text(t.username)||'admin';key.value=text(t.key_name);https.checked=!!t.https;password.value='';community.value='';mode();}},'编辑'),
    E('button',{class:'cbi-button cbi-button-negative',disabled:!t.id,click:async()=>{if(busy)return;busy=true;try{const r=await remove(t.id);if(r.error)throw Error(text(r.error));renderTargets(r.targets);await refresh?.();}catch(e){feedback.textContent=text(e.message)||'移除失败';}finally{busy=false;}}},'移除')
   ])));}
   const diagnostics=Array.isArray(snapshot?.wireless?.targets)?snapshot.wireless.targets:[];
   const body=[E('p',{},'只保存本插件的只读接入信息，不改变网络、AP、Mesh 或 AC 设置。已保存的密码和团体名不会返回页面。'),
    E('p',{},'终端接入显示无线 / 有线 / 待辨；具体 AP 未匹配也可识别无线，不把转发表或 Mesh 回程当作终端接入方式。'),list,
    ...diagnostics.map(d=>E('small',{style:'display:block;margin:5px 0'},text(d.address)+'：'+text(d.reason))),
    row('管理地址',address),row('读取方式',kind),row('管理端口',port),...controls,note,feedback,
    E('div',{class:'right'},[E('button',{class:'cbi-button',click:()=>ui.hideModal()},'关闭'),submit])];
   ui.showModal('无线终端识别',body);kind.value='http';vendor.value='auto';port.value='80';mode();renderTargets(targets);
  }catch(e){ui.showModal('无线终端识别',[E('p',{},'无线接入设置不可用，请确认有管理本插件设置的权限；安装后需重新登录并加载插件接口。'+text(e.message)),E('button',{class:'cbi-button',click:()=>ui.hideModal()},'关闭')]);}
  finally{opening=false;}
 }
});
