'use strict';
'require baseclass';
'require rpc';
'require ui';

const status=rpc.declare({object:'tgeek.wireless',method:'status',reject:true});
const save=rpc.declare({object:'tgeek.wireless',method:'save',params:['address','kind','vendor','username','password','community','key_name','port','https','enabled','target_id','controller_id','site_id','mesh_credentials'],reject:true});
const remove=rpc.declare({object:'tgeek.wireless',method:'remove',params:['id'],reject:true});
const text=v=>typeof v==='string'?v.slice(0,160):'';
function readTargets(result){
 if(result?.error)throw Error(text(result.error));
 if(!Array.isArray(result?.targets))throw Error('未收到无线接入列表，请重新登录 LuCI 后重试');
 return result.targets;
}
let opening=false;
return baseclass.extend({
 async open(snapshot,refresh){
  if(opening)return;opening=true;
  try{
   const targets=readTargets(await status());
   const address=E('input',{class:'cbi-input-text',placeholder:'主 Mesh / AC 的管理 IP',autocomplete:'off'});
   const kind=E('select',{class:'cbi-input-select'},[E('option',{value:'http'},'华硕 / 领势 / 小米本机 API'),E('option',{value:'snmp'},'H3C AC / AP 只读 SNMP'),E('option',{value:'ssh'},'锐捷 / H3C 只读 SSH'),E('option',{value:'omada'},'TP-Link Omada Open API')]);
   const vendor=E('select',{class:'cbi-input-select'},[E('option',{value:'auto'},'自动识别 API'),E('option',{value:'asus'},'华硕'),E('option',{value:'linksys'},'领势'),E('option',{value:'xiaomi'},'小米 MiWiFi')]);
   const port=E('input',{class:'cbi-input-text',type:'number',value:'80',min:'1',max:'65535'});
   const https=E('input',{type:'checkbox'});
   const meshCredentials=E('input',{type:'checkbox',checked:true});
   const user=E('input',{class:'cbi-input-text',value:'admin',autocomplete:'off'});
   const password=E('input',{class:'cbi-input-text',type:'password',placeholder:'首次填写；修改时留空保留',autocomplete:'new-password'});
   const community=E('input',{class:'cbi-input-text',type:'password',placeholder:'交换机 / AC 上已有的只读团体名',autocomplete:'new-password'});
   const key=E('input',{class:'cbi-input-text',placeholder:'TGEEK keys 目录内的私钥文件名',autocomplete:'off'});
   const controller=E('input',{class:'cbi-input-text',maxlength:'64',autocomplete:'off'});
   const site=E('input',{class:'cbi-input-text',maxlength:'64',autocomplete:'off'});
   const note=E('p',{}),feedback=E('p',{'role':'status'}),list=E('div',{});
   const row=(label,input)=>E('label',{style:'display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:9px 0'},[E('span',{style:'min-width:110px'},label),input]);
   const vr=row('API 类型',vendor),hr=row('使用 HTTPS',https),ur=row('登录账号',user),pr=row('登录密码',password),cr=row('只读团体名',community),kr=row('SSH 私钥文件',key);
   const controllerRow=row('Omada ID',controller),siteRow=row('Site ID',site);
   const meshCredentialsRow=row('Mesh 子节点认��',E('span',{},[meshCredentials,'复用主 Mesh 账号，只对控制器返回的私有管理 IP 发只读查询']));
   const controls=[vr,hr,ur,pr,cr,kr,controllerRow,siteRow,meshCredentialsRow];
   const mode=()=>{for(const r of controls)r.style.display='none';const omada=kind.value==='omada';ur.children[0].textContent=omada?'Client ID':'登录账号';pr.children[0].textContent=omada?'Client Secret':'登录密码';for(const r of omada?[ur,pr,controllerRow,siteRow]:kind.value==='http'?[vr,hr,ur,pr,...(['auto','linksys'].includes(vendor.value)?[meshCredentialsRow]:[])]:kind.value==='snmp'?[cr]:[ur,kr])r.style.display='flex';note.textContent=omada?'在 Omada 控制器创建仅有目标站点查看权限的 Client 应用。使用受 OpenWrt 信任、与管理 IP 匹配的 HTTPS 证书。':kind.value==='ssh'?'SSH 需本机 OpenSSH 客户端及已配置的只读密钥、主机密钥；仅执行当前无线客户端查询。':kind.value==='snmp'?'读取 H3C 当前无线关联 MAC；不写交换机 / AC，不开启原本关闭的服务。':'读取主 Mesh 当前客户端表；型号无需填写，自动识别失败时可指定华硕或领势。';};
   kind.addEventListener('change',()=>{port.value=kind.value==='omada'?'8043':kind.value==='snmp'?'161':kind.value==='ssh'?'22':https.checked?'443':'80';if(kind.value==='omada'&&user.value==='admin')user.value='';mode();});
   vendor.addEventListener('change',mode);
   https.addEventListener('change',()=>{if(kind.value==='http'&&['80','443'].includes(port.value))port.value=https.checked?'443':'80';});
   const form=E('div',{});
   let busy=false,editing=null;
   const showEditor=(target=null)=>{
    if(busy)return;
    editing=target;
    address.value=text(target?.address);kind.value=text(target?.kind)||'http';
    vendor.value=text(target?.vendor)||'auto';port.value=String(target?.port||80);meshCredentials.checked=target?.mesh_credentials!==false;
    user.value=text(target?.username)||(kind.value==='omada'?'':'admin');controller.value=text(target?.controller_id);site.value=text(target?.site_id);key.value=text(target?.key_name);
    https.checked=!!target?.https;password.value='';community.value='';
    submit.textContent=target?'保存修改':'保存接入';
    feedback.textContent='';mode();form.hidden=false;
   };
   const mutate=async (button,request,confirm,message)=>{
    if(busy)return;
    busy=true;button.disabled=true;feedback.textContent='正在更新无线接入设置…';
    try{
     const rows=readTargets(await request());
     if(!confirm(rows))throw Error('无线接入列表未确认这项修改');
     editing=null;form.hidden=true;password.value='';community.value='';key.value='';
     renderTargets(rows);feedback.textContent=message;
     try{await refresh?.();}
     catch(e){feedback.textContent=message+' 拓扑刷新失败，可在面板重新刷新。';}
    }catch(e){feedback.textContent=text(e.message)||'更新失败';}
    finally{busy=false;button.disabled=false;}
   };
   const submit=E('button',{type:'button',class:'cbi-button cbi-button-positive',click:()=>{
    const ip=address.value.trim(),method=kind.value,managementPort=Number(port.value);
    return mutate(submit,
     ()=>save(ip,method,vendor.value,user.value,password.value,community.value,key.value,managementPort,method==='omada'||!!https.checked,editing?.enabled!==false,editing?.id||'',controller.value.trim(),site.value.trim(),!!meshCredentials.checked),
     rows=>rows.some(t=>t.address===ip&&t.kind===method&&t.port===managementPort&&(method!=='omada'||t.site_id===site.value.trim())),'已保存接入设置。');
   }},'保存接入');
   const labels={http:'本机 API',snmp:'只读 SNMP',ssh:'只读 SSH',omada:'Omada Open API'};
   function renderTargets(rows){
    const items=rows.map(t=>{
     const edit=E('button',{type:'button',class:'cbi-button',click:()=>showEditor(t)},'编辑');
     const discard=E('button',{type:'button',class:'cbi-button cbi-button-negative',click:()=>
      mutate(discard,()=>remove(t.id),updated=>!updated.some(row=>row.id===t.id),'已移除接入设置。')},'移除');
     edit.disabled=discard.disabled=!t.id;
     return E('div',{style:'display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:8px 0'},[
      E('span',{},(text(t.address)||'地址缺失')+' · '+(t.invalid?'旧配置需要修正':(labels[t.kind]||'方式未知')+' · 端口 '+t.port+(t.kind==='omada'?' · 站点 '+text(t.site_id):'')+(t.enabled===false?' · 已停用':''))),
      edit,discard
     ]);
    });
    list.replaceChildren(...(items.length?items:[E('p',{},'暂无已保存连接')]));
   }
   form.replaceChildren(row('管理地址',address),row('读取方式',kind),row('管理端口',port),...controls,note,
    E('div',{},[submit,E('button',{type:'button',class:'cbi-button',click:()=>{if(!busy){editing=null;password.value='';community.value='';key.value='';form.hidden=true;}}},'取消编辑')]));
   form.hidden=true;
   const diagnostics=Array.isArray(snapshot?.wireless?.targets)?snapshot.wireless.targets:[];
   const body=[E('h4',{},'已保存连接'),list,
    E('button',{type:'button',class:'cbi-button',click:()=>showEditor()},'添加连接'),form,feedback,
    ...diagnostics.map(d=>E('small',{style:'display:block;margin:5px 0'},text(d.address)+' · '+text(d.reason))),
    E('div',{class:'right'},[E('button',{type:'button',class:'cbi-button',click:()=>ui.hideModal()},'关闭')])];
   renderTargets(targets);ui.showModal('无线终端识别',body);
  }catch(e){ui.showModal('无线终端识别',[E('p',{},'无线接入设置不可用，请确认有管理本插件设置的权限；安装后需重新登录并加载插件接口。'+text(e.message)),E('button',{class:'cbi-button',click:()=>ui.hideModal()},'关闭')]);}
  finally{opening=false;}
 }
});

