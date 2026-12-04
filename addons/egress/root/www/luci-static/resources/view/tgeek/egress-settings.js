'use strict';
'require view';
'require form';
return view.extend({
 render(){
  const m=new form.Map('tgeek_egress','出口显示设置','本页仅保存本扩展自己的显示备注和本机 API 适配选项，不改变网络或代理配置。运营商名称不是自动识别的事实。');
  let s=m.section(form.NamedSection,'settings','settings','代理 API 适配');s.anonymous=true;
  let o=s.option(form.ListValue,'proxy','读取方式');o.value('auto','自动发现 Nikki／标准 mihomo 进程');o.value('disabled','不读取代理 API');o.value('loopback','指定本机 API 端口');o.default='auto';
  o=s.option(form.Value,'api_port','本机端口');o.datatype='port';o.default='9090';o.depends('proxy','loopback');o.description='仅请求 127.0.0.1 的 /connections。其他 Mihomo 部署可选此项；需要认证时，通过 SSH 将密钥保存到 /etc/tgeek-egress/api.secret（权限 600），密钥不会返回前端。';
  s=m.section(form.TypedSection,'remark','可选接口备注');s.anonymous=true;s.addremove=true;
  o=s.option(form.Value,'interface','逻辑接口名');o.rmempty=false;o.validate=(section,value)=>/^[A-Za-z0-9_.:@-]{1,64}$/.test(value)?true:'请输入接口逻辑名称，最多 64 字符';
  o=s.option(form.Value,'label','显示备注');o.rmempty=false;o.validate=(section,value)=>value&&value.length<=32&&!/[\u0000-\u001f\u007f]/.test(value)?true:'请输入 1–32 个字符，不含控制字符';
  return m.render();
 }
});
