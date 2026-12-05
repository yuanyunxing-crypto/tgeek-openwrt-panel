'use strict';
'require baseclass';
'require rpc';
'require ui';

const fields=['address','label','version','username','password','privacy_password','community','enabled'];
const call=(method,params=[])=>rpc.declare({object:'tgeek.switches',method,params,expect:{'':{}}});
const status=call('status'),save=call('save',fields),remove=call('remove',['address']);

return baseclass.extend({
 async open(changed){
  const result=await status();
  if(result.error)throw Error(result.error);
  const rows=Array.isArray(result.targets)?result.targets:[];
  const table=E('div'),form=E('div'),notice=E('p',{role:'status'});
  let busy=false;
  const transact=async (button,fn)=>{
   if(busy)return;
   busy=true;button.disabled=true;notice.textContent='';
   try{
    const next=await fn();
    if(next.error||!Array.isArray(next.targets))throw Error(next.error||'未收到确认，请检查资源权限');
    ui.hideModal();changed();
   }catch(e){notice.textContent=e.message||'操作失败';}
   finally{busy=false;button.disabled=false;}
  };
  const edit=(row={})=>{
   const field=(name,type,placeholder='')=>E('input',{type,value:row[name]||'',placeholder,autocomplete:'off',...(name==='address'&&row.address?{readonly:''}:{})});
   const address=field('address','text','192.168.5.2'), label=field('label','text');
   const version=E('select',{},[E('option',{value:'3'},'SNMPv3 · SHA / AES'),E('option',{value:'2c'},'SNMPv2c · 团体字')]);
   version.value=row.version||'3';
   const username=field('username','text'),password=field('password','password',row.address?'留空保留原值':'至少 8 字符');
   const privacy=field('privacy_password','password',row.address?'留空保留原值':'至少 8 字符');
   const community=field('community','password',row.address?'留空保留原值':'只读团体字');
   const enabled=E('input',{type:'checkbox',...(row.enabled!==false?{checked:''}:{})});
   const inputRow=(title,input)=>E('label',{style:'display:block;margin:6px 0'},[E('span',{style:'display:inline-block;min-width:8em'},title),input]);
   const v3=E('div',{},[inputRow('SNMP 用户名',username),inputRow('认证密码',password),inputRow('加密密码',privacy)]);
   const v2=inputRow('只读团体字',community);
   const toggle=()=>{v3.hidden=version.value!=='3';v2.hidden=version.value!=='2c';};
   version.addEventListener('change',toggle);toggle();
   const apply=E('button',{type:'button',class:'cbi-button cbi-button-apply',click:()=>transact(apply,()=>save(address.value.trim(),label.value.trim(),
    version.value,username.value,password.value,privacy.value,community.value,enabled.checked))},'保存');
   form.replaceChildren(inputRow('管理 IPv4',address),inputRow('显示名称',label),inputRow('认证方式',version),v3,v2,inputRow('启用',enabled),apply);
  };
  const configured=rows.map(row=>{
   let del;
   del=E('button',{type:'button',class:'cbi-button',click:()=>transact(del,()=>remove(row.address))},'移除');
   return E('div',{style:'display:flex;gap:8px;align-items:center;margin:6px 0;flex-wrap:wrap'},[
    E('span',{},row.label+' · '+row.address+' · SNMP '+row.version+(row.enabled?'':' · 已停用')),
    E('button',{type:'button',class:'cbi-button',click:()=>edit(row)},'编辑'),del
   ]);
  });
  table.replaceChildren(...configured);
  const children=[E('p',{},'交换机须已启用只读 SNMP。SNMPv3 使用认证和加密密码，网页管理账户请按设备上的 SNMP 用户设置填写。'),table,
   E('button',{type:'button',class:'cbi-button',click:()=>edit()},'添加交换机'),form,notice,
   E('button',{type:'button',class:'cbi-button',click:()=>ui.hideModal()},'关闭')];
  if(!rows.length)edit();
  ui.showModal('交换机识别',children);
 }
});
