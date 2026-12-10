'use strict';
'require baseclass';
'require rpc';
'require ui';

const fields=['address','label','version','username','password','privacy_password','community','enabled','web_url','web_fdb','terminal_ports'];
const call=(method,params=[])=>rpc.declare({object:'tgeek.switches',method,params,reject:true});
const status=call('status'),save=call('save',fields),remove=call('remove',['address']);

return baseclass.extend({
 async open(changed){
  const result=await status();
  if(result.error)throw Error(result.error);
  if(!Array.isArray(result.targets))throw Error('未收到已保存的交换机列表，请重新登录 LuCI 后重试');
  const table=E('div'),form=E('div'),notice=E('p',{role:'status'});
  let busy=false;
  form.hidden=true;
  const transact=async (button,fn,confirm,message)=>{
   if(busy)return;
   busy=true;button.disabled=true;notice.textContent='';
   try{
    const next=await fn();
    if(next.error||!Array.isArray(next.targets))throw Error(next.error||'未收到确认，请检查资源权限');
    if(!confirm(next.targets))throw Error('交换机列表未确认这项修改');
    render(next.targets);form.replaceChildren();form.hidden=true;notice.textContent=message;
    Promise.resolve().then(()=>changed?.()).catch(()=>{
     if(notice.textContent===message)notice.textContent=message+' 拓扑刷新失败，可在面板重新刷新。';
    });
   }catch(e){notice.textContent=e.message||'操作失败';}
   finally{busy=false;button.disabled=false;}
  };
  const edit=(row={})=>{
   if(busy)return;
   notice.textContent='';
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
   const fdb=E('textarea',{rows:6,maxlength:3500,placeholder:'02:00:00:00:01:01 2\n02:00:00:00:01:02 3 7'});
   fdb.value=row.web_fdb||'';
   const terminalPorts=E('textarea',{rows:3,maxlength:2048,placeholder:'1/0/1\nGigabitEthernet1/0/2'});
   terminalPorts.value=row.terminal_ports||'';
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
   const toggle=()=>{v3.hidden=version.value!=='3';v2.style.display=version.value==='2c'?'block':'none';web.hidden=version.value!=='web';};
   version.addEventListener('change',toggle);toggle();
   const apply=E('button',{type:'button',class:'cbi-button cbi-button-apply',click:()=>{
    const ip=address.value.trim(),method=version.value;
    return transact(apply,()=>save(ip,label.value.trim(),method,username.value,password.value,
     privacy.value,community.value,enabled.checked,webUrl.value.trim(),fdb.value,terminalPorts.value),
     updated=>updated.some(t=>t.address===ip&&t.version===method),'已保存交换机。');
   }},row.address?'保存修改':'保存');
   const cancel=E('button',{type:'button',class:'cbi-button',click:()=>{
    if(!busy){form.replaceChildren();form.hidden=true;}
   }},'取消编辑');
   const terminalHelp=E('p',{},'仅用于“新终端替换旧终端”的保守清理。每行填写交换机当前 IF-MIB ifName 或 ifIndex；只填已确认直连终端的物理接入口。不要填 AP、Mesh、下级交换机、上联或共享用途端口。留空则不启用提前清理。');
   form.replaceChildren(inputRow('管理 IPv4',address),inputRow('显示名称',label),inputRow('认证方式',version),
    v3,v2,web,inputRow('已确认终端接入口',terminalPorts),terminalHelp,inputRow('启用',enabled),apply,cancel);
   form.hidden=false;
  };
  function render(rows){
   const items=rows.map(row=>{
    const del=E('button',{type:'button',class:'cbi-button cbi-button-negative',click:()=>
     transact(del,()=>remove(row.address),updated=>!updated.some(t=>t.address===row.address),'已移除交换机。')},'移除');
    return E('div',{style:'display:flex;gap:8px;align-items:center;margin:6px 0;flex-wrap:wrap'},[
     E('span',{},row.label+' · '+row.address+(row.version==='web'?' · Web':' · SNMP '+row.version)+(row.enabled?'':' · 已停用')),
     E('button',{type:'button',class:'cbi-button',click:()=>edit(row)},'编辑'),
     ...(row.web_url?[E('a',{href:row.web_url,target:'_blank',rel:'noopener noreferrer'},'Web 登录')]:[]),del
    ]);
   });
   table.replaceChildren(...(items.length?items:[E('p',{},'暂无已保存的交换机')]));
  }
  render(result.targets);
  const children=[E('h4',{},'已保存的交换机'),table,
   E('button',{type:'button',class:'cbi-button',click:()=>edit()},'添加交换机'),form,notice,
   E('button',{type:'button',class:'cbi-button',click:()=>ui.hideModal()},'关闭')];
  ui.showModal('交换机识别',children);
 }
});
