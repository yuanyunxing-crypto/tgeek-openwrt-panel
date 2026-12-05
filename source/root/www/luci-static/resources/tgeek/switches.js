'use strict';
'require baseclass';
'require rpc';
'require ui';

const fields=['address','label','version','username','password','privacy_password','community','enabled','web_url','web_fdb'];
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
   const version=E('select',{},[E('option',{value:'3'},'SNMPv3 · SHA / AES'),E('option',{value:'2c'},'SNMPv2c · 团体字'),E('option',{value:'web'},'Web 管理 · 导入 MAC 表')]);
   version.value=row.version||'3';
   const username=field('username','text'),password=field('password','password',row.address?'留空保留原值':'至少 8 字符');
   const privacy=field('privacy_password','password',row.address?'留空保留原值':'至少 8 字符');
   const community=field('community','password',row.address?'留空保留原值':'只读团体字');
   const enabled=E('input',{type:'checkbox',...(row.enabled!==false?{checked:''}:{})});
   const inputRow=(title,input)=>E('label',{style:'display:block;margin:6px 0'},[E('span',{style:'display:inline-block;min-width:8em'},title),input]);
   const v3=E('div',{},[inputRow('SNMP 用户名',username),inputRow('认证密码',password),inputRow('加密密码',privacy)]);
   const v2=inputRow('只读团体字',community);
   const webUrl=field('web_url','url','http://192.168.5.2');
   const fdb=E('textarea',{rows:6,maxlength:3500,placeholder:'00:e0:4c:68:01:18 2\n64:24:4d:31:6f:65 7'});
   fdb.value=row.web_fdb||'';
   const login=E('button',{type:'button',class:'cbi-button',click:()=>{
    try{
     const url=new URL(webUrl.value.trim());
     if(!['http:','https:'].includes(url.protocol)||url.hostname!==address.value.trim()||
        url.username||url.password||url.pathname!=='/'||url.search||url.hash)
      throw Error('管理网址须使用上面填写的 IPv4，可附端口');
     window.open(url.href,'_blank','noopener,noreferrer');
    }catch(e){notice.textContent=e.message;}
   }},'打开交换机登录页');
   const web=E('div',{},[inputRow('管理网址',webUrl),login,inputRow('MAC 表',fdb),
    E('p',{},'每行填写 MAC 端口，或 MAC VLAN 端口。VLAN 空白时省略，最多 80 条。重新导入可更新快照，24 小时后停止用于链路推断。')]);
   const toggle=()=>{v3.hidden=version.value!=='3';v2.hidden=version.value!=='2c';web.hidden=version.value!=='web';};
   version.addEventListener('change',toggle);toggle();
   const apply=E('button',{type:'button',class:'cbi-button cbi-button-apply',click:()=>transact(apply,()=>save(address.value.trim(),label.value.trim(),
    version.value,username.value,password.value,privacy.value,community.value,enabled.checked,webUrl.value.trim(),fdb.value))},'保存');
   form.replaceChildren(inputRow('管理 IPv4',address),inputRow('显示名称',label),inputRow('认证方式',version),v3,v2,web,inputRow('启用',enabled),apply);
  };
  const configured=rows.map(row=>{
   let del;
   del=E('button',{type:'button',class:'cbi-button',click:()=>transact(del,()=>remove(row.address))},'移除');
   return E('div',{style:'display:flex;gap:8px;align-items:center;margin:6px 0;flex-wrap:wrap'},[
    E('span',{},row.label+' · '+row.address+(row.version==='web'?' · Web':' · SNMP '+row.version)+(row.enabled?'':' · 已停用')),
    E('button',{type:'button',class:'cbi-button',click:()=>edit(row)},'编辑'),...(row.web_url?[E('a',{href:row.web_url,target:'_blank',rel:'noopener noreferrer'},'Web 登录')]:[]),del
   ]);
  });
  table.replaceChildren(...configured);
  const children=[E('p',{},'支持只读 SNMP 或 Web 登录后导入 MAC 表。Web 账户在交换机原页面输入。'),table,
   E('button',{type:'button',class:'cbi-button',click:()=>edit()},'添加交换机'),form,notice,
   E('button',{type:'button',class:'cbi-button',click:()=>ui.hideModal()},'关闭')];
  if(!rows.length)edit();
  ui.showModal('交换机识别',children);
 }
});
