'use strict';
'require view';
'require form';
'require fs';
return view.extend({
 load(){
  return fs.exec('/usr/libexec/tgeek-egress-snapshot',[]).then(r=>{try{const d=r&&r.code===0?JSON.parse(r.stdout):null;return d&&Array.isArray(d.interfaces)?d.interfaces.filter(i=>i&&typeof i==='object'&&typeof i.name==='string'):[];}catch(e){return [];}}).catch(()=>[]);
 },
 render(interfaces){
  const m=new form.Map('tgeek_egress','可选线路备注','默认自动识别，不需要配置 WAN 或管理端口。这里仅保存显示备注；高级选项仅供非标准代理部署使用。');
  let s=m.section(form.TypedSection,'remark','可选线路备注');s.anonymous=true;s.addremove=true;
  let o=s.option(form.Value,'interface','逻辑接口');o.rmempty=false;
  for(const i of Array.isArray(interfaces)?interfaces:[])o.value(i.name,i.name+(typeof i.device==='string'?' · '+i.device:''));
  o.validate=(section,value)=>/^[A-Za-z0-9_.:@-]{1,64}$/.test(value)?true:'请选择或输入自动发现页上的逻辑接口名称';
  o=s.option(form.Value,'label','显示备注');o.rmempty=false;o.validate=(section,value)=>value&&value.length<=32&&!/[\u0000-\u001f\u007f]/.test(value)?true:'请输入 1–32 个字符，不含控制字符';
  s=m.section(form.NamedSection,'settings','settings','高级：代理连接读取（通常无需修改）');s.anonymous=true;
  o=s.option(form.ListValue,'proxy','读取方式（推荐自动）');o.value('auto','自动发现 Nikki／标准 mihomo 进程');o.value('disabled','不读取代理 API');o.value('loopback','高级：指定本机 API 端口');o.default='auto';
  o.description='正常使用 Nikki 保持自动，无需填写端口。这个选项只决定如何读取连接，不配置代理或 WAN。';
  o=s.option(form.Value,'api_port','Mihomo 管理 API 端口（非 WAN）');o.datatype='port';o.default='9090';o.depends('proxy','loopback');
  o.description='仅供自定义 Mihomo 部署，读取 127.0.0.1 的 /connections。需要认证时，管理员通过 SSH 将密钥单独保存到 /etc/tgeek-egress/api.secret（权限 600）；密钥不返回前端。';
  return m.render();
 }
});
