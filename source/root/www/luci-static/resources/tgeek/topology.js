'use strict';
'require baseclass';
'require fs';
'require poll';

const arr=v=>Array.isArray(v)?v.filter(x=>x!==null&&x!==undefined):[];
const flowRate=v=>{if(v>=1048576)return (v/1048576).toFixed(2)+' MiB/s';if(v>=1024)return (v/1024).toFixed(2)+' KiB/s';return Math.round(v)+' B/s';};
const text=v=>typeof v==='string'?v.slice(0,240):'';
const records=v=>arr(v).filter(x=>typeof x==='object'&&!Array.isArray(x));
const deviceIconGroups=[
 ["电脑与移动设备",[
  ["computer", "电脑", "computer"],
  ["windows", "Windows 电脑", "windows"],
  ["mac", "Mac 电脑", "mac"],
  ["laptop", "笔记本", "laptop"],
  ["phone", "手机", "phone"],
  ["tablet", "平板", "tablet"],
  ["watch", "智能手表", "watch"],
  ["band", "智能手环", "watch"],
  ["reader", "电子阅读器", "tablet"],
]],
 ["服务器、网络与办公",[
  ["server", "服务器", "server"],
  ["nas", "NAS", "nas"],
  ["hypervisor", "虚拟化宿主机", "server"],
  ["router", "路由器", "router"],
  ["switch", "交换机", "switch"],
  ["wifi", "无线 AP", "wifi"],
  ["mesh", "Mesh 节点", "wifi"],
  ["modem", "光猫 / Modem", "router"],
  ["firewall", "防火墙网关", "router"],
  ["iot_gateway", "智能家居网关", "router"],
  ["printer", "打印机", "printer"],
  ["scanner", "扫描仪", "printer"],
  ["ups", "UPS 电源", "battery"],
  ["kiosk", "收银终端 / POS", "computer"],
]],
 ["大型家电",[
  ["fridge", "冰箱", "fridge"],
  ["washer", "洗衣机", "washer"],
  ["dryer", "烘干机", "washer"],
  ["dishwasher", "洗碗机", "washer"],
  ["air_conditioner", "空调", "air"],
  ["water_heater", "热水器", "heater"],
  ["oven", "烤箱", "oven"],
  ["microwave", "微波炉", "oven"],
  ["hood", "油烟机", "air"],
  ["water_purifier", "净水器", "drop"],
]],
 ["清洁与环境",[
  ["robot_vacuum", "扫地机器人", "robot"],
  ["vacuum", "吸尘器", "robot"],
  ["air_purifier", "空气净化器", "air"],
  ["humidifier", "加湿器", "drop"],
  ["dehumidifier", "除湿机", "drop"],
  ["fan", "电风扇", "fan"],
  ["thermostat", "温控器", "thermometer"],
  ["pet_feeder", "宠物喂食器", "device"],
  ["ir_remote", "红外遥控器", "phone"],
]],
 ["智能用电与照明",[
  ["plug", "智能插座", "plug"],
  ["power_strip", "智能排插", "plug"],
  ["wall_switch", "智能墙壁开关", "relay"],
  ["relay", "智能继电器", "relay"],
  ["light", "智能灯具", "light"],
  ["curtain", "智能窗帘", "curtain"],
  ["energy_meter", "智能电表", "meter"],
  ["ev_charger", "汽车充电桩", "battery"],
  ["inverter", "光伏逆变器", "meter"],
]],
 ["传感器",[
  ["sensor", "智能感应器", "sensor"],
  ["motion", "人体 / 存在传感器", "sensor"],
  ["contact", "门窗传感器", "door"],
  ["climate", "温湿度传感器", "thermometer"],
  ["leak", "水浸传感器", "drop"],
  ["smoke", "烟雾报警器", "sensor"],
  ["gas", "燃气报警器", "sensor"],
  ["air_quality", "空气质量传感器", "sensor"],
  ["lux", "光照传感器", "light"],
  ["vibration", "震动传感器", "sensor"],
]],
 ["安防与门禁",[
  ["camera", "摄像头", "camera"],
  ["nvr", "录像机 NVR / DVR", "nas"],
  ["access_control", "门禁控制器", "door"],
  ["lock", "智能门锁", "lock"],
  ["doorbell", "可视门铃", "bell"],
  ["intercom", "对讲机", "phone"],
  ["siren", "报警主机 / 警笛", "bell"],
  ["garage", "车库门控制器", "door"],
]],
 ["影音与娱乐",[
  ["tv", "电视", "tv"],
  ["tv_box", "电视盒子", "device"],
  ["projector", "投影仪", "camera"],
  ["speaker", "智能音箱", "speaker"],
  ["game_console", "游戏主机", "game"],
  ["av_receiver", "功放 / AV 接收机", "speaker"],
  ["display", "商显 / 播放终端", "tv"],
]],
 ["其他",[
  ["device", "通用设备", "device"],
  ["other_appliance", "其他智能家电", "device"],
  ["other_iot", "其他物联网设备", "sensor"],
]],
];
const deviceIcons=Object.fromEntries(deviceIconGroups.flatMap(([,items])=>items.map(([key,label])=>[key,label])));
const deviceGlyphs=Object.fromEntries(deviceIconGroups.flatMap(([,items])=>items.map(([key,,glyph])=>[key,glyph])));
function deviceMac(value){
 const mac=text(value).toLowerCase();
 return /^[0-9a-f]{2}(?::[0-9a-f]{2}){5}$/.test(mac)?mac:'';
}
function mediumInfo(n,now=Date.now()/1000){
 const i=n.info||{};
 if(n.link==='remembered'||Number.isFinite(i.last_attachment_at)){
  const last=i.last_attachment_medium;
  return {state:'unknown',label:last==='wireless'?'上次为无线接入':last==='wired'?'上次为有线接入':'上次链路',
   badge:last==='wireless'?'Wi-Fi · 上次':last==='wired'?'有线 · 上次':'上次链路',color:'#8591a2',historical:true};
 }
 const at=i.medium_at??i.association_at;
 const stale=Number.isFinite(at)&&(at>now||now-at>90);
 let state='unknown';
 if(!stale&&!i.medium_conflict){
  if(['wireless','wired'].includes(i.connection_medium))state=i.connection_medium;
  else if(n.kind==='client'&&(n.link==='wireless'||i.observed_wireless_link))state='wireless';
 }
 return {state,label:state==='wireless'?'无线接入':state==='wired'?'有线接入':'接入待辨',
  badge:state==='wireless'?'Wi-Fi':state==='wired'?'有线':'待辨',
  color:state==='wireless'?'#437ac2':state==='wired'?'#3e9272':'#8591a2',stale};
}
const kinds={hypervisor:'PVE 同机物理主机',vm_router:'OpenWrt 虚拟机',vm:'虚拟机 / LXC',vm_nic:'虚拟网卡',host_bridge:'PVE 虚拟网桥',host_vlan:'PVE VLAN',host_port:'PVE 物理网口',host_interface:'PVE 主机接口',docker_service:'Docker 逻辑组件',wan_group:'WAN 上联',upstream:'互联网 / 上联网络',docker_network:'Docker 网络',container:'Docker 容器端点',switch_vlan:'交换机 VLAN',switch:'交换机',switch_port:'交换机接口',router:'路由器',bridge:'本机网桥',vlan:'VLAN',port:'网络端口',interface:'逻辑接口',virtual:'虚拟接口',tunnel:'隧道接口',wifi:'无线 AP',network_device:'LLDP 邻居',client:'终端',group:'自动发现分组'};
const states={fdb_observed:'当前转发表记录 · 在线未确认',history_only:'离线或暂无活动记录 · 上次链路',web_fdb_only:'Web MAC 表快照 · 在线未确认',static_only:'静态绑定 · 在线未确认',lease_only:'DHCP 租约有效 · 暂无在线证据',route_estimate:'当前默认路由候选',sampled:'本轮可读',local:'本机',up:'接口已连接',down:'接口未连接',associated:'无线关联记录',associated_unverified:'本机无线已关联，未确认授权',asus_unverified:'ASUS 在线标记待确认',recent:'邻居表近期应答',neighbor:'本机 LLDP 通告',web_online:'Web 页面有响应',web_offline:'Web 页面未响应',unavailable:'已配置 · SNMP 未读通',unknown:'状态未确认'};
const internetStates={online:'外网检测已连通',failed:'外网检测未成功',unavailable:'外网检测不可用',no_address:'缺少可用源地址',pending:'等待后续检测',not_checked:'外网尚未检测',link_down:'接口未连接',no_route:'未发现默认路由',stale:'外网检测已过期'};
function internetLinks(info,snapshot,now=Date.now()/1000){
 return records(info.internet_links).slice(0,64).map(row=>{
  let r={...row};
  const check=records(snapshot&&snapshot.interfaces).find(c=>text(c.device)===text(r.device)&&c.family===r.family&&typeof c.signature==='string'&&c.signature===r.signature);
  if(check&&r.up!==false&&r.default_route&&check.status==='pending'&&!Number.isFinite(check.checked_at)&&Number.isFinite(snapshot.sampled_at)&&snapshot.sampled_at<=now&&now-snapshot.sampled_at<=120){r.status='pending';r.reason=check.reason;}
  else if(check&&r.up!==false&&r.default_route&&Number.isFinite(check.checked_at)&&check.checked_at<=now&&['online','failed','unavailable','no_address','pending','stale'].includes(check.status)){
   for(const k of ['status','checked_at','reason','source','public_ip','local_ip','owner','owner_address','owner_at','owner_source','owner_basis','asn'])r[k]=check[k];
  }
  if(r.up===false)r.status='link_down';
  else if(!r.default_route)r.status='no_route';
  else if(Number.isFinite(r.checked_at)&&(r.checked_at>now||now-r.checked_at>120))r.status='stale';
  if(!internetStates[r.status])r.status='not_checked';
  return r;
 });
}
function internetSummary(info,now=Date.now()/1000){
 const rows=internetLinks(info,null,now),online=rows.filter(r=>r.status==='online').length;
 const probeStatus=online===rows.length&&online?'外网检测已连通':online?'外网部分已连通':rows.some(r=>r.status==='stale')?'外网检测已过期':rows.some(r=>['failed','unavailable','no_address'].includes(r.status))?'外网检测未成功':'外网尚未检测';
 const connected=rows.filter(r=>r.up===true),ready=connected.filter(r=>r.default_route);
 const devices=[...new Set(rows.map(r=>text(r.device)))],upDevices=new Set(connected.map(r=>text(r.device)));
 const status=ready.length?(upDevices.size===devices.length?'上联已连接':'部分上联已连接'):connected.length?'接口已连接 · 无默认路由':rows.length&&rows.every(r=>r.up===false)?'上联未连接':'上联状态未提供';
 const live=rows.filter(r=>r.status!=='stale'),v4=live.find(r=>r.family===4&&text(r.public_ip)),v6=live.find(r=>r.family===6&&text(r.public_ip));
 const first=v4||v6,assigned=rows.flatMap(r=>arr(r.addresses).map(text));
 const address=first?'公网 '+text(first.public_ip):assigned.length?'接口 '+assigned[0].split('/')[0]:'地址未提供';
 const localOwners=[...new Set(rows.map(r=>text(r.wan_operator)).filter(Boolean))],owners=[...new Set(live.map(r=>text(r.owner)).filter(Boolean))];
 const operator=localOwners.length?localOwners.join(' / '):!first&&text(info.operator)?text(info.operator):owners.length?'检测归属 '+owners.join(' / '):'地址库未收录';
 const names=[...new Set(rows.flatMap(r=>arr(r.logical).map(text)).filter(Boolean))];
 return {rows,status,probeStatus,address,owner:operator,wan:(names.join('/')||'接口')+' · '+devices.join('/'),color:ready.length&&upDevices.size===devices.length?'#4fa77b':connected.length?'#d59b40':status==='上联未连接'?'#c86a6a':'#aeb7c3'};
}
function normalizeNodes(data){
 const map=new Map();
 for(const n of records(data&&data.nodes).slice(0,192))if(text(n.id)&&!map.has(n.id))map.set(n.id,{...n,id:text(n.id),label:text(n.label)||text(n.id),info:n.info&&typeof n.info==='object'?{...n.info}:{}});
 if(!map.has('router'))map.set('router',{id:'router',kind:'router',label:'OpenWrt · 资料待更新',state:'unknown',info:{}});
 for(const n of map.values()){
  if(n.id==='router'){n.parent=null;continue;}
  let p=text(n.parent),seen=new Set([n.id]),depth=0;
  while(p&&p!=='router'){
   if(!map.has(p)||seen.has(p)||++depth>32){n.parent='router';n.link='reachability';break;}seen.add(p);p=text(map.get(p).parent);
  }
  if(!n.parent||!map.has(n.parent))n.parent='router';
 }
 map.get('router').info.attachment_edges=records(data&&data.attachment_edges).slice(0,192).filter(e=>text(e.from)&&text(e.to)).map(e=>({from:text(e.from),to:text(e.to),label:text(e.label),kind:text(e.kind),link:text(e.link)}));
 return [...map.values()];
}
function pveNicLinks(nodes){
 const root=nodes.find(n=>n.id==='router'),vm=nodes.find(n=>n.id===root?.info.openwrt_node&&n.kind==='vm_router');
 if(!vm)return [];
 const bridges=new Map(nodes.filter(n=>n.kind==='host_bridge').map(n=>[n.id,n]));
 const edges=records(root.info.attachment_edges);
 return nodes.filter(n=>n.info.pve_local===true&&text(n.info.pve_net)&&text(n.info.pve_bridge)&&text(n.device)).map(n=>{
  const bridge=bridges.get('pve:if:'+n.info.pve_bridge);
  const observed=!!bridge&&edges.some(e=>e.from===bridge.id&&e.to===n.id);
  const ports=nodes.filter(p=>p.kind==='host_port'&&bridge&&p.parent===bridge.id&&arr(bridge.info.members).includes(p.label));
  const interfaces=nodes.filter(p=>p.info.pve_local===true&&arr(p.logical).length&&
   (p.id===n.id||arr(p.info.carrier_devices).includes(n.device)));
  return {n,bridge,observed,ports,interfaces,vm};
 }).sort((a,b)=>Number(a.n.info.pve_net.slice(3))-Number(b.n.info.pve_net.slice(3)));
}
function pveNicPath(row){
 const i=row.n.info;
 return i.pve_bridge+' / '+i.pve_net+(i.pve_vlan?' · PVE VLAN '+i.pve_vlan:'')+' → '+row.n.device;
}
function placementKey(node){
 if(node?.kind==='switch'&&/^switch:(?:\d{1,3}\.){3}\d{1,3}$/.test(node.id))return node.id.replace(':','@');
 if(node?.kind==='client')return deviceMac(node.info?.mac);
 if(node?.kind==='wifi')return deviceMac(node.info?.mac)||deviceMac(node.info?.chassis_id);
 return '';
}
function attachmentTarget(node,child){
 if(!node||node.id===child?.id)return false;
 if(node.kind==='client'&&node.info.manual_icon==='switch')return true;
 // Offline APs remain valid historical attachment targets; mesh nodes may select an AP parent.
 return (node.state!=='unavailable'||node.kind==='switch'||node.kind==='wifi')&&node.info.role!=='uplink'&&
  ['router','vm_router','bridge','vlan','port','interface','switch','switch_port','switch_vlan','wifi','network_device','host_bridge','host_port'].includes(node.kind);
}
function mergeLocatedAddresses(nodes){
 const configured=new Map(),located=new Map(),aliases=new Map();
 const addresses=n=>[...new Set(arr(n.info.addresses).map(text).filter(a=>/^(?:\d{1,3}\.){3}\d{1,3}$/.test(a)))];
 const index=(map,ip,node)=>map.set(ip,map.has(ip)?null:node);
 for(const n of nodes){
  if(n.kind==='switch'&&placementKey(n))index(configured,n.id.slice(7),n);
  else if((n.kind==='client'||n.kind==='wifi')&&n.info.manual_parent)
   for(const ip of addresses(n))index(located,ip,n);
 }
 for(const n of nodes)if(n.kind==='client'){
  const ips=addresses(n);
  const winners=new Set(ips.map(ip=>configured.has(ip)?configured.get(ip):located.get(ip)).filter(Boolean));
  if(winners.size!==1)continue;
  const target=[...winners][0];
  if(target===n||target.kind!=='switch'&&n.info.manual_parent)continue;
  aliases.set(n.id,target.id);
  target.info.addresses=[...new Set([...arr(target.info.addresses),...arr(n.info.addresses)])];
 }
 for(const n of nodes){
  if(aliases.has(n.parent)&&aliases.get(n.parent)!==n.id)n.parent=aliases.get(n.parent);
  if(aliases.has(n.info.manual_parent))n.info.manual_parent=aliases.get(n.info.manual_parent);
 }
 return nodes.filter(n=>!aliases.has(n.id));
}
function projectNodes(input,logicalView){
 let nodes=mergeLocatedAddresses(input.map(n=>({...n,info:{...n.info}})));
 const confirmedApPorts=new Map();
 const attachmentEdges=records(nodes.find(n=>n.id==='router')?.info?.attachment_edges);
 for(const n of nodes)if(n.kind==='wifi'){
  const parent=nodes.find(candidate=>candidate.id===n.parent);
  const reportedPort=nodes.find(candidate=>candidate.id===n.info.ap_uplink_port&&candidate.kind==='switch_port');
  const edgePorts=[...new Set(attachmentEdges.filter(edge=>edge.to===n.id&&nodes.some(candidate=>candidate.id===edge.from&&candidate.kind==='switch_port')).map(edge=>edge.from))];
  const edgePort=edgePorts.length===1?nodes.find(candidate=>candidate.id===edgePorts[0]):null;
  const locatedLink=['learned','lldp','local','inference'].includes(n.link);
  // Keep a port relation reported by the collector even if the AP's tree
  // parent was normalized to a group/interface before this view projection.
  // ap_uplink_port is only accepted with an explicit link/evidence marker;
  // this does not infer a port from a DHCP lease or a client association.
  const port=parent?.kind==='switch_port'?parent:edgePort||
   (reportedPort&&(locatedLink||n.info.ap_uplink_fdb===true||n.info.ap_uplink_lldp===true||n.info.ap_uplink_inferred===true)?reportedPort:null);
  if(port){
   const link=parent?.kind==='switch_port'?n.link:edgePort?'learned':n.info.ap_uplink_lldp===true?'lldp':
    n.info.ap_uplink_inferred===true?'inference':n.info.ap_uplink_fdb===true?'learned':
    locatedLink?n.link:'learned';
   confirmedApPorts.set(n.id,{parent:port.id,link});
  }
 }
 // Keep current concurrent shared-access groups; expand stale/legacy groups.
 const legacyShared=nodes.filter(n=>n.info?.shared_downstream&&!(n.info?.concurrent_inference&&Number(n.info.active_clients)>1));
 for(const group of legacyShared){for(const child of nodes)if(child.parent===group.id){child.parent=group.parent;child.info.shared_downstream_id=null;} }
 nodes=nodes.filter(n=>!legacyShared.some(g=>g.id===n.id));
 const map=new Map(nodes.map(n=>[n.id,n]));
 const add=n=>{if(!map.has(n.id)){nodes.push(n);map.set(n.id,n);}return map.get(n.id);};
 const carriers=new Set(),children=id=>nodes.filter(n=>n.parent===id),ownerRoot=map.get('router')?.info.openwrt_node||'router';
 const guest=map.get(ownerRoot)?.kind==='vm_router';
 const interfaces=nodes.filter(n=>(n.device||n.info.role)&&
  (arr(n.logical).length&&guest&&n.info.pve_local||!n.info.docker_carrier&&(arr(n.logical).length||n.info.role&&!n.info.carrier_role)));
 const carrierOwners=new Map();
 for(const n of interfaces)for(const d of arr(n.info.carrier_devices||n.info.physical_ports)){const ids=carrierOwners.get('if:'+d)||new Set();ids.add(n.id);carrierOwners.set('if:'+d,ids);}
 const trunks=new Set([...carrierOwners].filter(([id,ids])=>ids.size>1).map(([id])=>id));
 for(const n of nodes){
  if(n.kind==='switch'&&map.get(n.parent)?.kind==='group'&&map.has(n.info.management_access)){
   n.parent=n.info.management_access;n.link='reachability';n.evidence='管理地址所在接入网络，物理上联端口未确认；'+text(n.evidence);
  }
  if(n.kind==='client'&&!n.info.ap_association&&n.link!=='wireless'&&n.link!=='remembered'&&map.has(n.info.switch_port)){n.parent=map.has(n.info.forwarding_parent)?n.info.forwarding_parent:map.has(n.info.shared_downstream_id)?n.info.shared_downstream_id:n.info.switch_port;n.link='learned';}
 }
 if(logicalView){
  for(const n of interfaces){
   const preserve=nodes.some(p=>trunks.has(p.id)&&arr(n.info.carrier_devices||n.info.physical_ports).includes(p.device))||n.info.pve_local===true;
   if(guest&&n.info.pve_local&&arr(n.logical).length)n.parent=ownerRoot;
   else if(!preserve){if(n.parent!==ownerRoot)carriers.add(n.parent);n.parent=ownerRoot;}n.link='membership';
   if(!guest&&n.info.role==='uplink')add({id:'view:upstream:'+n.id,parent:n.id,kind:'upstream',label:text(n.info.operator)||'互联网 / 上联网络',state:'route_estimate',link:'route',info:{operator:n.info.operator,operator_source:n.info.operator_source,operator_at:n.info.operator_at,addresses:arr(n.info.public_addresses)},evidence:(text(n.info.role_evidence)||'当前接口上联依据')+'；地址归属仅供参考，不是连接出口观测'});
  }
  for(const n of nodes)if(n.kind==='tunnel'){n.parent=ownerRoot;n.link='membership';}
  const docker=nodes.filter(n=>n.kind==='docker_network');
  if(docker.length){
   add({id:'view:docker',parent:ownerRoot,kind:'docker_service',label:'Docker',state:'sampled',link:'membership',info:{sources:['本机 Docker 网络清单']},evidence:'宿主逻辑组件；外网出口由目标、路由与代理决定'});
   for(const n of docker){const original=n.parent;if((map.get(original)?.device||map.get(original)?.kind==='bridge')&&(!guest||!arr(map.get(original)?.logical).length))carriers.add(original);n.info.sampled_parent=original;n.parent='view:docker';if(!guest&&original!=='router'&&map.get(original)?.device&&docker.filter(d=>(d.info.sampled_parent||d.parent)===original).length===1)for(const c of children(original))if(c.kind!=='docker_network')c.parent=n.id;}
  }
  // A physical NIC with one logical owner can attach its observed downstreams
  // to that owner. A trunk with several logical owners is never guessed.
  const owners=new Map();
  for(const n of interfaces)for(const d of arr(n.info.physical_ports)){const a=owners.get('if:'+d)||[];a.push(n.id);owners.set('if:'+d,a);}
  for(const [id,ids]of owners)if(ids.length===1&&id!==ids[0]){for(const child of children(id))if(child.id!==ids[0]&&!interfaces.includes(child)){child.parent=ids[0];}carriers.add(id);}
  const vlanOwners=new Map();
  for(const sw of nodes.filter(n=>n.kind==='switch'))for(const a of records(sw.info.local_attachments)){
   const owners=interfaces.filter(n=>arr(n.info.physical_ports).some(d=>'if:'+d===a.local_interface));
   for(const vid of arr(a.vlans)){let matched=owners.filter(n=>arr(n.info.transport_vlans).includes(vid));if(!matched.length)matched=owners.filter(n=>!arr(n.info.transport_vlans).length);const id=sw.id+':vlan:'+vid,v=map.get(id);if(v&&matched.length===1){const by=vlanOwners.get(id)||new Set();by.add(matched[0].id);vlanOwners.set(id,by);}}
  }
  for(const [id,owners]of vlanOwners)if(owners.size===1){const v=map.get(id),owner=map.get([...owners][0]);v.info.access_role=owner.info.role;v.info.local_interface=owner.label;
   if(owner.info.role==='uplink'){v.info.switch_chassis=v.parent;v.info.chassis_label=map.get(v.parent)?.label;v.parent=owner.id;v.link='learned';v.evidence='交换机动态 FDB 在此 VLAN 学习本机 WAN MAC；同一机箱的逻辑切片，不表示整台交换机属于 WAN';}
  }
  for(const n of nodes.slice())if(n.kind==='client'&&!n.info.ap_association&&!map.has(n.info.forwarding_parent)&&n.link!=='wireless'&&n.link!=='remembered'&&map.has(n.info.logical_vlan_parent)&&map.has(n.info.switch_port)){
   const original=map.get(n.info.switch_port),vid=n.info.logical_vlan_parent,id='view:'+vid+':port:'+original.id;
   add({...original,id,parent:vid,info:{...original.info,vlan:n.info.vlan},link:'membership'});n.parent=id;
  }
 }else{
  // Physical display resolves virtual PPP/VLAN ownership onto device-backed NICs.
  for(const n of interfaces)if(arr(n.info.physical_ports).length===1){
   const id='if:'+n.info.physical_ports[0],physical=map.get(id);
   if(physical&&id!==n.id&&!trunks.has(id)){physical.info.aliases=[...arr(physical.info.aliases),n.label];physical.info.role=physical.info.role||n.info.role;
    for(const child of children(n.id))if(child.id!==id)child.parent=id;
    if(physical.parent===n.id)physical.parent=ownerRoot;
    physical.info.public_addresses=[...arr(physical.info.public_addresses),...arr(n.info.public_addresses)];physical.info.operator=physical.info.operator||n.info.operator;physical.info.operator_source=n.info.operator_source;
    if(arr(n.info.internet_links).length)physical.info.internet_links=[...arr(physical.info.internet_links),...arr(n.info.internet_links)];
    carriers.add(n.id);
   }
  }
 }
 if(!logicalView)for(const n of interfaces)if(arr(n.info.physical_ports).some(d=>trunks.has('if:'+d))&&n.info.role==='uplink'){
  add({id:'view:upstream:'+n.id,parent:n.id,kind:'upstream',label:'互联网 / 上联网络',state:'route_estimate',link:'route',info:{internet_links:arr(n.info.internet_links)},evidence:'共用物理口上的独立逻辑上联；VLAN 来自内核与 netifd'});
 }
 if(!logicalView)for(const n of nodes.slice())if(n.info.physical&&!trunks.has(n.id)&&(n.info.role==='uplink'||arr(n.info.port_roles).includes('uplink'))){
  add({id:'view:upstream:'+n.id,parent:n.id,kind:'upstream',label:text(n.info.operator)||'互联网 / 上联网络',state:'route_estimate',link:'route',info:{operator:n.info.operator,addresses:arr(n.info.public_addresses)},evidence:'本机接口的当前默认路由；不是某条连接的实际出口'});
 }
 for(const n of nodes)if(n.kind==='upstream'&&arr(map.get(n.parent)?.info.internet_links).length){
  n.info.internet_links=arr(map.get(n.parent).info.internet_links);n.info.operator=n.info.operator||map.get(n.parent).info.operator;
  n.label='互联网 / 上联网络';n.evidence+='；上联连接状态来自本机接口与当前路由；外网可访问性另看 HTTPS 检测，地址库匹配仅为运营商参考';
 }
 // The logical tree belongs to OpenWrt. Show each confirmed carrier on
 // its interface card; the physical view keeps observed bridge links.
 for(const row of pveNicLinks(nodes)){
  const {n,bridge,observed,interfaces,vm}=row;
  const path={net:n.info.pve_net,device:n.device,label:pveNicPath(row),observed};
  n.info.pve_path=path.label;
  n.info.pve_owner=vm.label;
  n.info.pve_attachment_observed=observed;
  if(logicalView){
   for(const iface of interfaces)iface.info.pve_mappings=[...arr(iface.info.pve_mappings),path];
   if(interfaces.length!==1||interfaces[0].id===n.id)continue;
   const iface=interfaces[0];
   if(arr(iface.info.carrier_devices).length!==1)continue;
   for(const child of children(n.id))if(['switch','wifi','network_device','client','group'].includes(child.kind)){
    child.parent=iface.id;
   }
   carriers.add(n.id);
   continue;
  }
  if(!observed||n.parent!==ownerRoot)continue;
  n.parent=bridge.id;n.link='membership';
  carriers.delete(n.id);
  for(const iface of interfaces)if(iface.id!==n.id&&iface.parent===ownerRoot&&arr(iface.info.carrier_devices).length===1){
   iface.parent=n.id;iface.link='membership';
  }
 }
 if(logicalView&&guest){
  for(const vm of nodes.filter(n=>n.kind==='vm'&&n.info.pve_vm)){
   vm.parent='router';vm.link='hosting';
   vm.info.vm_bridges=[...new Set(children(vm.id).filter(n=>n.kind==='vm_nic').map(n=>text(n.info.bridge)).filter(Boolean))];
  }
  const wan=interfaces.filter(n=>n.info.pve_local&&(n.info.role==='uplink'||
   n.kind!=='tunnel'&&arr(n.logical).some(name=>/^wan\d*$/.test(name))));
  for(const n of wan)if(n.info.role!=='uplink'){
   n.info.role='uplink';
   n.info.role_evidence='OpenWrt 已配置的 WAN 接口名；当前上联状态看接口与路由';
  }
  if(wan.length){
   const group=add({id:'view:wan-group',parent:ownerRoot,kind:'wan_group',label:'WAN 上联',link:'membership',
    state:'local',info:{},evidence:'OpenWrt 当前接口及上联角色'});
   for(const n of wan){n.parent=group.id;n.link='membership';}
   add({id:'view:internet',parent:group.id,kind:'upstream',label:'互联网',link:'route',edgeHidden:true,
    state:'route_estimate',info:{wan_sources:wan.map(n=>n.id),internet_links:wan.flatMap(n=>arr(n.info.internet_links))},
    evidence:'各 WAN 接入的上游网络；连通状态以各接口检测结果为准'});
  }
 }
 // The physical topology may already have a confirmed AP -> switch-port edge.
 // Keep that observed edge in logical projection instead of recomputing it from LAN reachability.
 if(logicalView)for(const [id,edge]of confirmedApPorts){
  const ap=map.get(id),port=map.get(edge.parent);
  if(ap&&port?.kind==='switch_port'){
   const manual=map.get(ap.info.manual_parent);
   // A verified physical switch-port edge outranks a stale generic placement
   // (for example, an old manual parent of router/LAN). Explicit port or mesh
   // parent selections remain user-controlled.
   if(!manual||!['switch_port','wifi'].includes(manual.kind)){
    ap.parent=port.id;ap.link=edge.link;ap.info.ap_uplink_port=port.id;
   }
  }
 }
 // Fold a management-only interface into the host card. Keep physical
 // ports, bridges, shared addresses and interfaces that carry graph links.
 const host=map.get('router'),management=map.get('pve:if:'+host?.info.management_device);
 if(management?.kind==='host_interface'&&management.parent===host.id&&arr(management.info.addresses).length===1&&
    !arr(management.info.members).length&&!records(host.info.attachment_edges).some(e=>e.from===management.id||e.to===management.id)){
  carriers.add(management.id);
 }
 // Apply manual placement after the automatic layout relationships.
 for(const n of nodes)if((n.kind==='client'||n.kind==='wifi'||n.kind==='switch')&&n.info.manual_parent){
  const target=map.get(n.info.manual_parent);
  if(!attachmentTarget(target,n))continue;
  if(n.kind==='wifi'&&confirmedApPorts.has(n.id)&&!['switch_port','wifi'].includes(target.kind))continue;
  const seen=new Set([n.id]);
  let owner=target;
  while(owner&&!seen.has(owner.id)&&(owner.state!=='unavailable'||owner.kind==='switch')){seen.add(owner.id);owner=map.get(owner.parent);}
  if(owner)continue;
  if(n.kind==='client'&&n.link==='wireless')n.info.observed_wireless_link=true;
  n.parent=target.id;n.link='inference';n.info.manual_parent_label=target.label;
  for(const id of seen){const ancestor=map.get(id);if(ancestor&&ancestor.id!==n.id)ancestor.info.manual_attachment_group=true;}
 }
 // Only remove empty redundant carriers. Never remove the router or descendants.
 for(let i=0;i<8;i++){
  const drop=new Set(nodes.filter(n=>n.id!=='router'&&carriers.has(n.id)&&!children(n.id).length).map(n=>n.id));
  if(!drop.size)break;nodes=nodes.filter(n=>!drop.has(n.id));
 }
 return nodes;
}
function clientCardAddress(node){
 if(node.kind!=='client')return '';
 const addresses=arr(node.info.addresses).map(text).filter(Boolean);
 if(addresses.includes(node.label))return '';
 return addresses.find(address=>/^\d+(?:\.\d+){3}$/.test(address))
  ||addresses.find(address=>address.includes(':')&&!/^fe80:/i.test(address))||addresses[0]||'';
}
const cardWidth=112,cardHeight=68,cardTop=26;
const naturalNodeOrder=new Intl.Collator('zh-CN',{numeric:true,sensitivity:'base'});
function layoutNodes(input,query,hideClients,order,availableWidth=1200,showVirtual=false,logicalView=true,fullscreen=false,collapsedNodes=null){
 const nodes=projectNodes(input,logicalView),map=new Map(nodes.map(n=>[n.id,n])),keep=new Set(['router']);
 const attachedPorts=new Set(nodes.flatMap(n=>records(n.info.local_attachments).map(a=>a.switch_port)));
 const q=query.trim().toLowerCase(),suppressed=new Set(),unlocated=new Set(),idlePorts=new Set();
 for(const n of nodes){
  if(n.kind==='switch'&&n.state==='unavailable'&&!n.info.manual_attachment_group&&!n.info.historic_branch)unlocated.add(n.id);
  if(n.kind==='switch_port'&&n.state!=='up'&&!attachedPorts.has(n.id)&&!nodes.some(c=>c.parent===n.id))idlePorts.add(n.id);
  if(!logicalView&&n.kind==='switch_vlan')suppressed.add(n.id);
  if(n.kind==='group'&&n.parent==='router'&&!n.info.medium_group&&!n.info.lease_group&&!n.info.web_snapshot&&!n.info.manual_attachment_group&&!n.info.historic_branch)unlocated.add(n.id);
  if(!showVirtual&&!q&&(n.kind==='virtual'&&!n.info.pve_path||!logicalView&&['tunnel','docker_network','container'].includes(n.kind)))suppressed.add(n.id);
 }
 for(let i=0;i<32;i++)for(const n of nodes){if(suppressed.has(n.parent))suppressed.add(n.id);if(unlocated.has(n.parent))unlocated.add(n.id);}
 for(const n of nodes){
  if(suppressed.has(n.id)||unlocated.has(n.id)||!q&&idlePorts.has(n.id)||hideClients&&n.kind==='client'&&n.info.manual_icon!=='switch')continue;
  if(!q||[n.label,n.id,n.info.mac,n.info.pve_net,n.info.pve_bridge,...records(n.info.pve_mappings).map(m=>m.label),n.info.manual_camera?'摄像头 camera':'',deviceIcons[n.info.manual_icon],n.info.reader_address,n.info.management_device,...arr(n.info.addresses)].join(' ').toLowerCase().includes(q)){
   let p=n;const seen=new Set();while(p&&!seen.has(p.id)){keep.add(p.id);seen.add(p.id);p=map.get(p.parent);}
  }
 }
 const internet=map.get('view:internet');
 if(internet){
  const sources=arr(internet.info.wan_sources);
  if(q&&keep.has(internet.id))for(const id of sources)keep.add(id);
  if(sources.some(id=>keep.has(id)))keep.add(internet.id);
 }
 let visible=nodes.filter(n=>keep.has(n.id));
 for(let i=0;i<8;i++){
  const parents=new Set(visible.map(n=>n.parent));
  const next=visible.filter(n=>n.kind!=='group'||parents.has(n.id));
  if(next.length===visible.length)break;visible=next;
 }
 const allChildren=new Map();
 for(const n of visible)if(n.parent){const a=allChildren.get(n.parent)||[];a.push(n);allChildren.set(n.parent,a);}
 const descendantCounts=new Map();
 function countDescendants(id,seen=new Set()){
  if(seen.has(id))return 0;seen.add(id);let count=0;
  for(const child of allChildren.get(id)||[])count+=1+countDescendants(child.id,seen);
  seen.delete(id);descendantCounts.set(id,count);return count;
 }
 for(const n of visible)countDescendants(n.id);
 if(!q&&collapsedNodes?.size){
  const hidden=new Set(),hideBelow=id=>{for(const child of allChildren.get(id)||[])if(!hidden.has(child.id)){hidden.add(child.id);hideBelow(child.id);}};
  for(const id of collapsedNodes)if(allChildren.has(id))hideBelow(id);
  visible=visible.filter(n=>!hidden.has(n.id));
 }
 const children=new Map();
 for(const n of visible)if(n.parent){const a=children.get(n.parent)||[];a.push(n);children.set(n.parent,a);}
 const rank=(n,pve)=>n.kind==='vm_router'&&pve?-2:n.kind==='vm'&&pve?-1:
  n.info.role==='access'||pve&&arr(n.logical).includes('lan')?0:
  n.info.role==='uplink'||n.kind==='wan_group'?1:n.kind==='docker_service'?2:n.kind==='tunnel'?3:4;
 for(const [id,siblings]of children){
  const kind=map.get(id)?.kind,pve=['hypervisor','vm_router'].includes(kind);
  siblings.sort((x,y)=>{
   const rankDiff=kind==='wan_group'?Number(x.kind==='upstream')-Number(y.kind==='upstream'):
    id==='router'||pve?rank(x,pve)-rank(y,pve):0;
   if(rankDiff)return rankDiff;
   if(kind==='switch'){
    const childRank=n=>n.kind==='switch_port'?0:n.kind==='switch_vlan'?1:2;
    const typeDiff=childRank(x)-childRank(y);if(typeDiff)return typeDiff;
    if(x.kind==='switch_port'&&y.kind==='switch_port')
     return naturalNodeOrder.compare(x.label,y.label)||naturalNodeOrder.compare(x.id,y.id);
    if(x.kind==='switch_vlan'&&y.kind==='switch_vlan')
     return naturalNodeOrder.compare(x.label,y.label)||naturalNodeOrder.compare(x.id,y.id);
   }
   return (order.get(x.id)||0)-(order.get(y.id)||0);
  });
 }
 const pitch=cardWidth+8,gutter=12,levelStep=cardHeight+22,rowGap=12,weights=new Map();
 function count(n,seen=new Set()){
  if(seen.has(n.id))return 0;
  seen.add(n.id);
  const weight=1+(children.get(n.id)||[]).reduce((sum,child)=>sum+count(child,seen),0);
  weights.set(n.id,weight);
  return weight;
 }
 const root=map.get('router');
 count(root);
 function measure(n,budget,allowExpand=true){
  const source=children.get(n.id)||[];
  if(!source.length)return {n,rows:[],width:pitch,height:cardHeight};
  const limit=Math.max(pitch,budget-(source.length>1?gutter:0));
  const bareRouter=logicalView&&n===root&&n.kind==='router'&&
   source.some(child=>child.info.role==='uplink'||child.kind==='docker_service'||child.kind==='tunnel');
  const wideLan=logicalView&&(n.kind==='vm_router'||bareRouter)&&source.length>1
   ?source.find(child=>child.info.role!=='uplink'&&arr(child.logical).includes('lan')&&children.has(child.id)):null;
  // The guest shares the host's tree, but gets the full canvas width
  // below the other host branches in fullscreen.
  const fullRowGuest=fullscreen&&logicalView&&n.kind==='hypervisor'&&source.length>1
   ?source.find(child=>child.kind==='vm_router'):null;
  const separated=wideLan||fullRowGuest;
  const peers=separated?source.filter(child=>child!==separated):source;
  const height=rows=>rows.reduce((sum,row)=>sum+row.height,0)+Math.max(0,rows.length-1)*rowGap;
  function pack(items,width){
   const largest=Math.max(...items.map(child=>weights.get(child.id)));
   const share=logicalView&&(bareRouter||['vm_router','hypervisor'].includes(n.kind))&&width>=items.length*pitch;
   let budgets;
   if(share){
    const slots=Math.floor(width/pitch)-items.length;
    const demand=items.map(child=>Math.sqrt(weights.get(child.id))-1);
    const total=demand.reduce((sum,value)=>sum+value,0);
    const quota=demand.map((value,i)=>({i,exact:total?slots*value/total:0}));
    budgets=quota.map(q=>1+Math.floor(q.exact));
    const remainder=slots+items.length-budgets.reduce((sum,value)=>sum+value,0);
    if(total)for(const q of quota.sort((a,b)=>(b.exact%1)-(a.exact%1)).slice(0,remainder))budgets[q.i]++;
   }
   const boxes=items.map((item,i)=>{
    const suggested=budgets?budgets[i]*pitch:Math.round(width*Math.sqrt(weights.get(item.id)/largest)/pitch)*pitch;
    const switchBranch=item.kind==='switch'||item.info.manual_icon==='switch';
    const terminals=switchBranch?(children.get(item.id)||[]).filter(kid=>!children.has(kid.id)).length:0;
    const leafWidth=terminals>1?terminals*pitch+gutter:0;
    return measure(item,Math.min(width,Math.max(pitch,suggested,leafWidth)),allowExpand);
   });
   const localBranch=n.kind==='switch'||n.kind==='wifi'||n.info.manual_icon==='switch'||n.info.role==='access';
   const mustWrap=boxes.reduce((sum,box)=>sum+box.width,0)>width;
   if(localBranch&&n.kind!=='switch'&&mustWrap)boxes.sort((a,b)=>Number(a.rows.length>0)-Number(b.rows.length>0));
   const rows=[];
   for(const child of boxes){
    let row;
    if(child.n.id!=='view:internet'){
     const last=rows[rows.length-1];
     if(n.kind==='switch'){
      // Keep switch ports and VLANs together in natural port order.
      // Each child keeps its own downstream subtree below its assigned x-position.
      row=rows[0]||null;
     }else{
      row=rows.find(row=>row.width+child.width<=width&&row.height>=child.height);
      if(!row&&last&&last.width+child.width<=width)row=last;
     }
    }
    if(!row){row={kids:[],width:0,height:0};rows.push(row);}
    row.kids.push(child);
    row.width+=child.width;
    row.height=Math.max(row.height,child.height);
   }
   // A branch can initially receive a narrow weight-based budget even
   // when neighbouring branches leave room unused on its row.
   if(allowExpand)for(const row of rows){
    for(const [i,child]of row.kids.entries()){
     const spare=width-row.width;
     if(spare<gutter||!child.wrap||
      (child.n.kind!=='switch'&&child.n.info.manual_icon!=='switch'))continue;
     const expanded=measure(child.n,child.width+spare,false);
     if(expanded.width>child.width+spare||expanded.height>=child.height)continue;
     row.kids[i]=expanded;
     row.width+=expanded.width-child.width;
     row.height=Math.max(...row.kids.map(kid=>kid.height));
    }
   }
   return rows;
  }
  let rows=pack(bareRouter?source:peers,limit);
  if(wideLan){
   const branch=measure(wideLan,limit,allowExpand);
   if(!bareRouter)rows.push({kids:[branch],width:branch.width,height:branch.height});
   // Prefer a shorter side-by-side view when there is room for a wide LAN
   // and the other branches fit next to it in a single row.
   const minimumLan=pitch*(weights.get(wideLan.id)>=7?5:3);
   const maxLan=Math.min(limit-peers.length*pitch,branch.width);
   for(let width=maxLan;width>=minimumLan;width-=pitch){
    const lan=measure(wideLan,width,allowExpand);
    if(fullscreen&&n.kind==='vm_router'&&lan.width<branch.width*.75)continue;
    const other=pack(peers,limit-lan.width);
    if(other.length!==1||lan.width+other[0].width>limit)continue;
    const row={kids:[lan,...other[0].kids],width:lan.width+other[0].width,height:Math.max(lan.height,other[0].height)};
    if(row.height<height(rows)||(row.height===height(rows)&&(rows.length>1||row.width>rows[0].width)))rows=[row];
   }
  }
  if(fullRowGuest){
   const branch=measure(fullRowGuest,limit,allowExpand);
   rows.push({kids:[branch],width:branch.width,height:branch.height});
  }
  const wrap=rows.length>1||(n.kind==='switch'&&source.length>1);
  return {n,rows,wrap,width:Math.max(...rows.map(row=>row.width))+(wrap?gutter:0),
   height:levelStep+height(rows)};
 }
 const tree=measure(root,Math.max(pitch+gutter,availableWidth-40)),positioned=new Map();
 function place(box,left,top,parent){
  const n={...box.n,x:left+box.width/2,y:top+cardTop,zone:'main'};
  if(parent&&parent.wrap){const bus=parent.x,join=n.y-cardTop-9;n.edge='M '+parent.x+' '+(parent.y+cardHeight-cardTop)+' L '+bus+' '+(parent.y+cardHeight-cardTop)+' L '+bus+' '+join+' L '+n.x+' '+join+' L '+n.x+' '+(n.y-cardTop);}
  positioned.set(n.id,n);
  let rowTop=top+levelStep;
  const inset=box.wrap?gutter:0;
  for(const row of box.rows){
   let childLeft=left+inset+(box.width-inset-row.width)/2;
   for(const child of row.kids){
    place(child,childLeft,rowTop,{...n,left,wrap:box.wrap});
    childLeft+=child.width;
   }
   rowTop+=row.height+rowGap;
  }
 }
 place(tree,20,36);
 const extraEdges=[];if(!logicalView)for(const sw of nodes.filter(n=>n.kind==='switch'))for(const a of records(sw.info.local_attachments))if(positioned.has(a.local_interface)&&positioned.has(a.switch_port))extraEdges.push({from:a.local_interface,to:a.switch_port,label:'动态端口下游'+(arr(a.vlans).length?' · VLAN '+arr(a.vlans).join('/'):'')});
 for(const e of records(map.get('router')?.info.attachment_edges))if(positioned.has(e.from)&&positioned.has(e.to)&&map.get(e.to)?.parent!==e.from&&!(logicalView&&(map.get(e.to)?.info.pve_path||map.get(e.to)?.kind==='vm_nic'))&&!(map.get(e.to)?.kind==='vm_nic'&&map.get(map.get(e.to)?.parent)?.parent===e.from))extraEdges.push(e);
 if(positioned.has('view:internet'))for(const from of arr(internet.info.wan_sources)){
  if(positioned.has(from))extraEdges.push({from,to:'view:internet',label:positioned.get(from).label+' · 上游网络'});
 }
 return {extraEdges,nodes:[...positioned.values()],width:Math.max(320,tree.width+40),height:Math.max(240,tree.height+54),map:positioned,descendantCounts,collapsedNodes:!q&&collapsedNodes||new Set(),searching:!!q,zones:[{x:8,y:8,width:tree.width+24,height:tree.height+38,label:logicalView?'逻辑接入 · 按真实采集关系展开':'物理接口与端口下游 · 按证据展开'}],hiddenVirtual:suppressed.size,hiddenUnlocated:unlocated.size,hiddenIdlePorts:idlePorts.size};
}
// Fit the arrangement to the viewport at native card size. Use scrolling
// if the viewport is too small to display the resulting layout.
function adaptiveLayout(nodes,query,hideClients,order,width,height,showVirtual,logicalView,fullscreen=false,collapsedNodes=null){
 const w=Math.max(1,width-22),h=Math.max(180,height-18);
 let best;
 for(const factor of [1.45,1.3,1.15,1,.92,.84,.76,.68]){
  const budget=Math.max(212,w*factor);
  const layout=layoutNodes(nodes,query,hideClients,order,budget,showVirtual,logicalView,fullscreen,collapsedNodes);
  const overflow=Math.max(0,layout.width-w);
  const unused=Math.max(0,w-layout.width);
  const score=(overflow?10000+overflow*4:0)+layout.height+Math.max(0,layout.height-h)*.35+unused*.5;
  if(!best||score<best.score)best={layout,zoom:1,budget,score};
 }
 return best;
}
function previewLayout(nodes,query,hideClients,order,width,height,showVirtual,logicalView,screenWidth,screenHeight,fullscreen=false,collapsedNodes=null){
 const minimumZoom=.85;
 const usable=Math.max(1,width-22);
 if(logicalView&&screenWidth>900){
  // Use one desktop canvas for both views. Only the outer scale changes.
  const choice=adaptiveLayout(nodes,query,hideClients,order,screenWidth-64,screenHeight-160,showVirtual,true,true,collapsedNodes);
  return fullscreen?choice:{...choice,zoom:Math.min(.95,usable/choice.layout.width)};
 }
 if(fullscreen)return adaptiveLayout(nodes,query,hideClients,order,width,height,showVirtual,logicalView,true,collapsedNodes);
 const targetWidth=Math.max(width,screenWidth-64);
 const targetHeight=Math.max(height,screenHeight-160);
 const fit=(w,h)=>adaptiveLayout(nodes,query,hideClients,order,w,h,showVirtual,logicalView,false,collapsedNodes);
 const reference=fit(targetWidth,targetHeight);
 const choice=reference.layout.width*minimumZoom<=usable
  ?reference:fit(usable/minimumZoom+22,targetHeight);
 return {...choice,zoom:Math.max(minimumZoom,Math.min(.95,usable/choice.layout.width))};
}
function svg(tag,attrs,children){
 const n=document.createElementNS('http://www.w3.org/2000/svg',tag);
 for(const [key,value]of Object.entries(attrs||{}))n.setAttribute(key,String(value));
 for(const child of children||[])n.appendChild(typeof child==='string'?document.createTextNode(child):child);
 return n;
}
const iconPaths={switch:'M2 8h28v16H2z M6 12h3v3H6z M12 12h3v3h-3z M18 12h3v3h-3z M24 12h3v3h-3z M6 20h20',device:'M10 3h12l5 8v15H5V11z M11 16h10 M11 21h10',phone:'M9 2h14v28H9z M13 6h6 M14 26h4',tablet:'M5 2h22v28H5z M15 26h2',laptop:'M6 4h20v17H6z M2 25h28l-3-4H5z',computer:'M3 4h26v19H3z M16 23v6 M9 29h14',nas:'M5 3h22v26H5z M9 7h14v7H9z M9 18h14v7H9z M11 11h1 M11 22h1',server:'M4 3h24v26H4z M8 7h16v6H8z M8 18h16v6H8z',printer:'M8 3h16v8H8z M4 11h24v13h-5 M9 24H4 M9 19h14v11H9z',tv:'M2 5h28v20H2z M10 29h12 M16 25v4',camera:'M5 8h19v14H5z M24 12l6-4v14l-6-4 M9 25h11',upstream:'M8 25h17a6 6 0 0 0 1-12 10 10 0 0 0-19-2 7 7 0 0 0 1 14z',router:'M3 8h26v14H3z M8 13h3m4 0h3m4 0h3 M8 22v4m16-4v4',bridge:'M2 9h28v13H2z M7 14h3m4 0h3m4 0h3 M7 18h3m4 0h3m4 0h3',port:'M8 3h16v23H8z M11 7h10v8H11z M11 20h10',vlan:'M16 2L29 9v14l-13 7L3 23V9z M3 9l13 7 13-7 M16 16v14',wifi:'M3 10q13-12 26 0 M7 15q9-8 18 0 M12 20q4-4 8 0 M16 25h0',client:'M3 4h26v19H3z M16 23v6 M9 29h14',network_device:'M2 9h28v13H2z M7 15h3m4 0h3m4 0h3',group:'M4 4h9v7H4z M20 20h9v7h-9z M4 20h9v7H4z M8 11v5h16v4 M8 16v4',interface:'M6 6h20v20H6z M11 11h10v10H11z',tunnel:'M2 17q0-14 14-14t14 14 M5 17v12m22-12v12 M11 18h10v10H11z',virtual:'M5 4h22v23H5z M9 9h14m-14 5h14m-14 5h14'};
const supplementalIconPaths={
 windows:"M3 4h26v19H3z M16 23v6 M9 29h14 M9 9h14v9H9z M16 9v9 M9 13h14",
 mac:"M3 4h26v21H3z M3 19h26 M8 29h16 M16 25v4 M15 22h2",
 watch:"M12 2h8v5 M12 25v5h8v-5 M9 7h14v18H9z M16 11v5l3 2",
 fridge:"M7 3h18v25H7z M7 12h18 M11 7v2 M11 16v5",
 washer:"M4 3h24v25H4z M4 9h24 M8 6h4 M22 6h2 M22 18a6 6 0 1 1-12 0a6 6 0 1 1 12 0",
 air:"M3 5h26v13H3z M6 14h20 M9 21v5m7-5v7m7-7v5",
 heater:"M6 8h20v19H6z M10 4v4m12-4v4 M16 13q-4 5-4 7a4 4 0 0 0 8 0q0-2-4-7z",
 oven:"M3 6h26v20H3z M6 10h15v12H6z M24 12h2m-2 5h2",
 drop:"M16 3q-9 10-9 16a9 9 0 0 0 18 0q0-6-9-16z M12 20q0 4 4 4",
 robot:"M28 16a12 12 0 1 1-24 0a12 12 0 1 1 24 0 M21 11a5 5 0 1 1-10 0a5 5 0 1 1 10 0 M11 23h10",
 fan:"M16 13q-9-9-11-2t8 6 M19 16q9-9 2-11t-6 8 M16 19q9 9 11 2t-8-6 M13 16q-9 9-2 11t6-8",
 thermometer:"M13 19V6a3 3 0 0 1 6 0v13a5 5 0 1 1-6 0z M16 11v12 M22 9h4m-4 5h3",
 plug:"M11 4v7m10-7v7 M8 11h16v6l-5 5h-6l-5-5z M16 22v7",
 relay:"M6 3h20v26H6z M10 10h12v12H10z M13 14h6",
 light:"M10 23h12m-10 4h8 M12 23v-4a8 8 0 1 1 8 0v4",
 curtain:"M3 4h26 M5 4v23h9l2-8-2-15 M27 4v23h-9l-2-8 2-15",
 meter:"M5 4h22v24H5z M9 17a7 7 0 0 1 14 0 M16 17l4-5 M10 22h12",
 battery:"M5 8h23v16H5z M28 13h2v6h-2 M17 10l-5 7h5l-2 5",
 sensor:"M24 16a8 8 0 1 1-16 0a8 8 0 1 1 16 0 M16 16h0 M4 8l3 3m21-3-3 3 M4 24l3-3m21 3-3-3",
 door:"M5 28h22 M9 28V4h14v24 M18 16h2",
 lock:"M8 14h16v14H8z M11 14V9a5 5 0 0 1 10 0v5 M16 19v4",
 bell:"M6 23h20l-3-4v-7a7 7 0 0 0-14 0v7z M13 26q3 4 6 0",
 speaker:"M7 3h18v26H7z M18 9a2 2 0 1 1-4 0a2 2 0 1 1 4 0 M21 20a5 5 0 1 1-10 0a5 5 0 1 1 10 0",
 game:"M8 10h16l5 10q1 6-4 4l-5-5h-8l-5 5q-5 2-4-4z M8 15h6m-3-3v6 M20 14h1m3 3h1",
};
function makeIcon(kind){return svg('path',{d:supplementalIconPaths[deviceGlyphs[kind]]||iconPaths[kind==='hypervisor'||kind==='vm'||kind==='vm_router'?'server':kind==='vm_nic'||kind==='host_port'?'port':kind==='host_bridge'?'bridge':kind==='host_vlan'?'vlan':kind==='switch_vlan'?'vlan':kind==='docker_network'||kind==='docker_service'?'bridge':kind==='switch_port'?'port':deviceGlyphs[kind]||kind]||iconPaths.client,fill:'none',stroke:'#3864a6','stroke-width':1.7,'stroke-linecap':'round','stroke-linejoin':'round'});}
return baseclass.extend({
 render(){
  if(this.root)return this.root;
  this.zoom=1;this.autoFit=true;this.logicalView=true;this.showVirtual=false;this.collapsedNodes=new Set();this.collapseStateLoaded=false;this.collapseStateError=false;this.collapseSaveTimer=null;this.query='';this.hideClients=false;this.selected='router';this.order=new Map();this.nextOrder=0;this.lastAttempt=0;this.busy=false;this.paused=false;this.internetEnabled=false;this.lastInternetAttempt=0;
  this.cameraLabels=new Set();this.deviceLabels={};this.cameraReady=false;this.cameraEditing=false;
  this.viewport=E('div',{class:'tgeek-nettop-viewport'});this.detail=E('div',{class:'tgeek-nettop-detail'});this.message=E('small',{class:'tgeek-nettop-status',role:'status'});this.zoomLabel=E('span',{},'100%');
  this.search=E('input',{type:'search',placeholder:'搜索名称、类型、IP、MAC','aria-label':'搜索拓扑设备',input:e=>{this.query=e.target.value;this.draw(true);}});
  this.pauseButton=E('button',{class:'cbi-button',click:()=>{this.paused=!this.paused;this.pauseButton.textContent=this.paused?'恢复刷新':'暂停刷新';}},'暂停刷新');
  this.modeButton=E('button',{class:'cbi-button',type:'button',click:()=>{this.logicalView=!this.logicalView;this.modeButton.textContent=this.logicalView?'查看物理接口图':'查看逻辑接入图';this.draw(true);}},'查看物理接口图');
  this.virtualButton=E('button',{class:'cbi-button',type:'button','aria-pressed':'false',click:()=>{this.showVirtual=!this.showVirtual;this.virtualButton.textContent=this.showVirtual?'收起虚拟接口':'显示虚拟接口';this.virtualButton.setAttribute('aria-pressed',String(this.showVirtual));this.draw(true);}},'显示虚拟接口');
  this.fullscreenButton=E('button',{class:'cbi-button tgeek-nettop-enter',type:'button','aria-pressed':'false',click:()=>this.toggleFullscreen()},'全屏查看');
  this.foldButton=E('button',{class:'cbi-button',click:()=>{this.hideClients=!this.hideClients;this.foldButton.textContent=this.hideClients?'展开终端':'收起终端';this.draw(true);}},'收起终端');
  this.internetButton=E('button',{class:'cbi-button',type:'button','aria-pressed':'false',title:'开启后每分钟向 Cloudflare/ipify 发起指定 WAN 的 HTTPS 检测，并向 RIPEstat 查询地址归属；页面隐藏、折叠或暂停时停止。',click:()=>{this.internetEnabled=!this.internetEnabled;this.internetButton.setAttribute('aria-pressed',String(this.internetEnabled));this.internetButton.textContent=this.internetEnabled?'停止联网检测':'联网检测';if(this.internetEnabled)this.checkInternet();}},'联网检测');
  this.switchButton=E('button',{class:'cbi-button',type:'button',click:()=>this.openSwitches()},'交换机识别');
  this.wirelessButton=E('button',{class:'cbi-button',type:'button',click:()=>this.openWireless()},'无线识别');
  this.pveSummary=E('div',{class:'tgeek-nettop-pve'});
  this.mediumSummary=E('small',{class:'tgeek-nettop-legend'});
  this.fullscreenTools=E('button',{class:'cbi-button',type:'button','aria-expanded':'false',click:()=>{
   this.setFullscreenTools(this.fullscreenTools.getAttribute('aria-expanded')!=='true');
  }},'工具和说明');
  this.fullscreenExit=E('button',{class:'cbi-button',type:'button',click:()=>this.exitFullscreen()},'退出全屏');
  this.detailClose=E('button',{class:'cbi-button',type:'button',click:()=>this.closeNodePopup()},'关闭');
  this.nodePopup=E('div',{class:'tgeek-nettop-node-popup',hidden:'',click:e=>{if(e.target===this.nodePopup)this.closeNodePopup();}},[
   this.popupPanel=E('div',{class:'tgeek-nettop-node-panel',role:'dialog','aria-modal':'true','aria-label':'设备详情'},[
    E('div',{class:'tgeek-nettop-node-header'},[E('strong',{},'设备详情'),this.detailClose])
   ])
  ]);
  this.content=E('div',{class:'tgeek-nettop-content'},[
   E('div',{class:'tgeek-nettop-fullscreen-bar'},[this.fullscreenTools,this.fullscreenExit]),
   E('div',{class:'tgeek-nettop-toolbar'},[this.search,E('button',{class:'cbi-button',click:()=>this.scale(-.15)},'－'),this.zoomLabel,E('button',{class:'cbi-button',click:()=>this.scale(.15)},'＋'),this.expandAllButton=E('button',{class:'cbi-button',type:'button',click:()=>{if(!this.collapsedNodes?.size)return;this.collapsedNodes.clear();this.scheduleCollapseSave();this.draw(true);}},'展开全部'),E('button',{class:'cbi-button',click:()=>this.fit()},'适应窗口'),this.fullscreenButton,this.modeButton,this.virtualButton,this.foldButton,this.pauseButton,this.refreshButton=E('button',{class:'cbi-button',type:'button',click:()=>this.refresh(true)},'刷新'),this.internetButton,this.wirelessButton,this.switchButton]),
   this.message,this.mediumSummary,this.pveSummary,this.viewport,this.detail,this.nodePopup,
   E('small',{class:'tgeek-nettop-legend'},'实线：本机接口归属、LLDP 或动态端口下游；点线：无线关联；虚线：网段/管理接入推测。加深线条表示该接口采样有流量；端口下游不等于终端物理直连。'),
   E('details',{class:'tgeek-nettop-notes'},[E('summary',{},'来源与识别范围'),this.notes=E('div'),E('a',{href:'https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/blob/main/TGEEK-Panel-1.9.33-Install.md#交换机识别',target:'_blank',rel:'noopener noreferrer'},'交换机只读接入说明（无需手动配置层级）')])]);
  this.details=E('details',{open:''},[this.heading=E('summary',{},'网络拓扑 · 自动发现'),this.content]);
  this.root=E('section',{class:'tgeek-nettop'},[
   E('style',{},'.tgeek-nettop{border:1px solid var(--border-color-medium, #d4dce7);background:var(--background-color-high, transparent);color:var(--text-color-highest, inherit);border-radius:10px;padding:12px;margin:10px 0;font-size:12px;min-width:0}.tgeek-nettop-fullscreen{position:fixed;inset:0;width:100%;height:100vh;height:100dvh;max-width:none;max-height:none;margin:0;padding:12px;border:0;box-sizing:border-box;background:var(--background-color-high, #fff);color:var(--text-color-highest, #334155);z-index:2147483647;overflow:auto}.tgeek-nettop-fullscreen::backdrop{background:var(--background-color-high, #fff)}.tgeek-nettop-fullscreen>.tgeek-nettop{display:flex;flex-direction:column;height:100%;min-height:0;box-sizing:border-box;margin:0}.tgeek-nettop-fullscreen>.tgeek-nettop>details[open]{display:block;height:100%;min-height:0}.tgeek-nettop-fullscreen .tgeek-nettop-content{height:calc(100dvh - 74px);display:flex;flex-direction:column;min-height:0;width:100%}.tgeek-nettop-fullscreen .tgeek-nettop-viewport{flex:1 1 0;height:0!important;min-height:50px}.tgeek-nettop-fullscreen .tgeek-nettop-detail{max-height:90px;overflow:auto;flex-shrink:0}.tgeek-nettop-fullscreen .tgeek-nettop-notes{max-height:100px;overflow:auto;flex-shrink:0}.tgeek-nettop-fullscreen .tgeek-nettop-toolbar{flex-shrink:0;max-height:24dvh;overflow:auto;margin:4px 0;gap:5px}.tgeek-nettop-fullscreen .tgeek-nettop-viewport{min-height:50px}.tgeek-nettop-fullscreen .tgeek-nettop-legend{max-height:32px;overflow:auto;flex-shrink:0}.tgeek-nettop-fullscreen .tgeek-nettop-detail{max-height:min(90px,15dvh)}.tgeek-nettop summary{cursor:pointer;font-weight:600;font-size:14px}.tgeek-nettop-toolbar{display:flex;align-items:center;gap:7px;flex-wrap:wrap;margin:12px 0}.tgeek-nettop-toolbar input{max-width:280px;min-width:0;width:min(100%,280px);box-sizing:border-box;flex:1 1 180px}.tgeek-nettop-toolbar button{max-width:100%;white-space:normal}.tgeek-nettop-toolbar button{font-size:12px}.tgeek-nettop-viewport{height:var(--tgeek-nettop-height,calc(100vh - 240px));height:var(--tgeek-nettop-height,calc(100dvh - 240px));min-height:280px;width:100%;min-width:0;box-sizing:border-box;overflow:auto;position:relative;border:1px solid var(--border-color-medium, #e0e7f0);border-radius:9px;background:var(--background-color-high, #fff);color:var(--text-color-highest, #334155);overscroll-behavior:contain;scrollbar-gutter:stable;margin:8px 0;touch-action:pan-x pan-y}.tgeek-nettop-content{min-width:0}.tgeek-nettop-pve:not(:empty){display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr));gap:6px;margin:6px 0;max-height:105px;overflow:auto;flex-shrink:0}.tgeek-nettop-pve>div{border:1px solid var(--border-color-medium, #e0e7f0);border-radius:6px;padding:6px 8px;overflow-wrap:anywhere;background:var(--background-color-medium, transparent);color:var(--text-color-highest, inherit)}.tgeek-nettop-node-panel{overflow:auto;overscroll-behavior:contain}.tgeek-nettop-node-header,.tgeek-nettop-device-editor,.tgeek-nettop .tgeek-nettop-node-panel .tgeek-nettop-detail{flex-shrink:0}.tgeek-nettop-device-editor :is(input,select){max-width:100%}.tgeek-nettop-pve small{display:block;color:var(--text-color-high, #55657a)}.tgeek-nettop-fullscreen .tgeek-nettop-pve{max-height:12dvh;margin:3px 0}.tgeek-nettop-fullscreen .tgeek-nettop-viewport{margin:4px 0}.tgeek-nettop-fullscreen .tgeek-nettop-legend{margin-top:4px}.tgeek-nettop-content>[role="status"]{flex-shrink:0;max-height:36px;overflow:auto}.tgeek-nettop-surface{position:relative;min-width:100%;min-height:100%}.tgeek-nettop-viewport svg{display:block;margin:0;max-width:none!important}.tgeek-nettop-detail{border:1px solid var(--border-color-medium, #e0e7f0);border-radius:8px;padding:9px;display:flex;gap:12px;flex-wrap:wrap;overflow-wrap:anywhere}.tgeek-nettop-node-panel{overflow:auto;overscroll-behavior:contain}.tgeek-nettop-node-header,.tgeek-nettop-device-editor,.tgeek-nettop .tgeek-nettop-node-panel .tgeek-nettop-detail{flex-shrink:0}.tgeek-nettop-device-editor :is(input,select){max-width:100%}.tgeek-nettop-detail strong{font-size:13px}.tgeek-nettop-legend{display:block;margin-top:8px;opacity:.8}.tgeek-nettop-notes{margin-top:9px}.tgeek-nettop-notes summary{font-size:12px}.tgeek-nettop-notes small{display:block;margin:5px 0}.tgeek-nettop [data-node]{cursor:pointer;outline:none}.tgeek-nettop [data-node]:focus rect,.tgeek-nettop [data-node]:hover rect{stroke:var(--primary-color-high, #2f5496);stroke-width:2}@media(max-width:650px){.tgeek-nettop-viewport{min-height:260px}.tgeek-nettop-toolbar{gap:5px}}'),this.details]);
  this.root.appendChild(E('style',{},'.tgeek-nettop-flow-forward,.tgeek-nettop-flow-reverse{fill:none;stroke:#347fe0;stroke-width:2.4;stroke-linecap:round;stroke-dasharray:2 8;pointer-events:none}.tgeek-nettop-flow-forward{animation:tgeek-nettop-flow-forward 1.8s linear infinite}.tgeek-nettop-flow-reverse{animation:tgeek-nettop-flow-reverse 1.8s linear infinite}@keyframes tgeek-nettop-flow-forward{to{stroke-dashoffset:-30}}@keyframes tgeek-nettop-flow-reverse{to{stroke-dashoffset:30}}@media(prefers-reduced-motion:reduce){.tgeek-nettop-flow-forward,.tgeek-nettop-flow-reverse{animation:none!important;stroke-dasharray:2 8!important;stroke-dashoffset:0!important}}'));
  this.root.appendChild(E('style',{},'.tgeek-nettop-fullscreen-bar,.tgeek-nettop-fullscreen .tgeek-nettop-enter,.tgeek-nettop-node-popup[hidden]{display:none}.tgeek-nettop-fullscreen .tgeek-nettop-fullscreen-bar{display:flex;justify-content:flex-end;gap:6px;flex-wrap:wrap;flex-shrink:0}.tgeek-nettop-fullscreen .tgeek-nettop-content:not(.tgeek-nettop-tools-open) > :is(.tgeek-nettop-toolbar,.tgeek-nettop-status,.tgeek-nettop-legend,.tgeek-nettop-pve,.tgeek-nettop-notes),.tgeek-nettop-content > .tgeek-nettop-detail{display:none}.tgeek-nettop-fullscreen .tgeek-nettop > details > summary{display:none}.tgeek-nettop-node-popup:not([hidden]){position:fixed;inset:0;z-index:2000;display:grid;place-items:center;padding:16px;box-sizing:border-box;background:rgba(15,23,42,.42)}.tgeek-nettop-node-panel{box-sizing:border-box;width:min(100%,42rem);min-width:0;max-height:calc(100vh - 32px);max-height:calc(100dvh - 32px);display:flex;flex-direction:column;padding:12px;border:1px solid var(--border-color-medium, #d4dce7);border-radius:10px;background:var(--background-color-high, #fff);color:var(--text-color-highest, #334155);box-shadow:0 12px 36px rgba(15,23,42,.2)}.tgeek-nettop-node-header{display:flex;align-items:center;justify-content:space-between;gap:10px}.tgeek-nettop .tgeek-nettop-node-panel .tgeek-nettop-detail{display:flex;flex-direction:column;align-items:flex-start;flex:1 1 auto;min-height:0;max-height:none;overflow:auto;overflow-wrap:anywhere}.tgeek-nettop-node-panel{overflow:auto;overscroll-behavior:contain}.tgeek-nettop-node-header,.tgeek-nettop-device-editor,.tgeek-nettop .tgeek-nettop-node-panel .tgeek-nettop-detail{flex-shrink:0}.tgeek-nettop-device-editor :is(input,select){max-width:100%}'));
  this.observeSize();
  this.details.addEventListener('toggle',()=>{if(this.details.open&&!document.hidden)this.refresh();});
  poll.add(()=>{if(!this.root.isConnected||!this.details.open||this.paused||document.hidden)return Promise.resolve();return this.refresh().then(()=>this.internetEnabled?this.checkInternet():undefined);},60);
  this.message.textContent='正在读取本机网络…';this.viewport.replaceChildren(E('p',{},'正在读取本机网络…'));
  if(!document.hidden)this.startup=this.refresh();
  return this.root;
 },
 setFullscreenTools(open){
  this.fullscreenTools.setAttribute('aria-expanded',String(open));
  this.content.classList.toggle('tgeek-nettop-tools-open',open);
  if(this.fullscreenShell)this.resizeCanvas(true);
 },
 openNodePopup(){
  this.popupPanel.appendChild(this.detail);
  const node=this.layout.map.get(this.selected);
  const mac=placementKey(node);
  if(mac&&this.cameraReady){
   this.popupEditor=this.deviceEditor(mac,node);
   this.popupPanel.appendChild(this.popupEditor);
  }
  this.nodePopup.removeAttribute('hidden');
  if(!this.fullscreenShell){
   this.popupKeydown=e=>{
    if(e.key==='Escape'){e.preventDefault();this.closeNodePopup();}
    else if(e.key==='Tab')this.trapTab(e,this.popupPanel);
   };
   document.addEventListener('keydown',this.popupKeydown);
  }
  this.detailClose.focus({preventScroll:true});
 },
 closeNodePopup(restoreFocus=true){
  if(this.nodePopup.hasAttribute('hidden'))return;
  this.nodePopup.setAttribute('hidden','');
  if(this.popupKeydown){document.removeEventListener('keydown',this.popupKeydown);this.popupKeydown=null;}
  this.popupEditor?.remove();this.popupEditor=null;
  this.content.insertBefore(this.detail,this.nodePopup);
  if(restoreFocus){
   const node=[...this.viewport.querySelectorAll('[data-node]')].find(el=>el.getAttribute('data-node')===this.selected);
   (node||(this.fullscreenShell?this.fullscreenTools:this.fullscreenButton)).focus({preventScroll:true});
  }
 },
 trapTab(e,focusRegion){
  const controls=[...focusRegion.querySelectorAll('button,input,select,a[href],summary,[tabindex="0"]')].filter(n=>n.getClientRects().length&&!n.disabled);
  if(!controls.length)return;
  const first=controls[0],last=controls[controls.length-1];
  if(e.shiftKey&&(document.activeElement===first||!focusRegion.contains(document.activeElement))){e.preventDefault();last.focus();}
  else if(!e.shiftKey&&(document.activeElement===last||!focusRegion.contains(document.activeElement))){e.preventDefault();first.focus();}
 },
 toggleFullscreen(){
  if(this.fullscreenShell){this.exitFullscreen();return;}
  const parent=this.root.parentNode;if(!parent)return;
  this.closeNodePopup(false);
  this.embeddedView={zoom:this.zoom,autoFit:this.autoFit,layoutWidth:this.layoutWidth,
   left:this.viewport.scrollLeft,top:this.viewport.scrollTop};
  this.zoom=1;this.autoFit=false;
  this.fullscreenPlaceholder=E('span',{hidden:''});parent.insertBefore(this.fullscreenPlaceholder,this.root);
  this.fullscreenShell=E('dialog',{class:'tgeek-nettop-fullscreen','aria-label':'网络拓扑全屏查看'});
  this.pageOverflow={value:document.body.style.getPropertyValue('overflow'),priority:document.body.style.getPropertyPriority('overflow')};
  document.body.appendChild(this.fullscreenShell);this.fullscreenShell.appendChild(this.root);
  this.details.open=true;document.body.style.setProperty('overflow','hidden');
  this.fullscreenKeydown=e=>{
   if(e.key==='Escape'){e.preventDefault();if(this.nodePopup.hasAttribute('hidden'))this.exitFullscreen();else this.closeNodePopup();}
   else if(e.key==='Tab')this.trapTab(e,this.nodePopup.hasAttribute('hidden')?this.root:this.popupPanel);
  };
  document.addEventListener('keydown',this.fullscreenKeydown);
  const shell=this.fullscreenShell;
  shell.addEventListener('cancel',e=>{e.preventDefault();if(this.fullscreenShell===shell){if(this.nodePopup.hasAttribute('hidden'))this.exitFullscreen();else this.closeNodePopup();}});
  shell.addEventListener('close',()=>{if(this.fullscreenShell===shell)this.exitFullscreen();});
  try{if(typeof this.fullscreenShell.showModal==='function')this.fullscreenShell.showModal();else throw Error('unsupported');}
  catch(e){this.fullscreenShell.setAttribute('open','');this.fullscreenShell.setAttribute('role','dialog');this.fullscreenShell.setAttribute('aria-modal','true');}
  this.fullscreenButton.textContent='退出全屏';this.fullscreenButton.setAttribute('aria-pressed','true');this.fullscreenTools.focus({preventScroll:true});
  this.layout=null;this.resizeCanvas(true);this.draw(true);
 },
 exitFullscreen(){
  const shell=this.fullscreenShell;if(!shell)return;this.fullscreenShell=null;
  this.closeNodePopup(false);this.setFullscreenTools(false);
  const {zoom,autoFit,layoutWidth,left,top}=this.embeddedView;
  Object.assign(this,{zoom,autoFit,layoutWidth});
  const marker=this.fullscreenPlaceholder;
  if(marker&&marker.parentNode){marker.parentNode.insertBefore(this.root,marker);marker.remove();}
  document.removeEventListener('keydown',this.fullscreenKeydown);this.fullscreenKeydown=null;
  if(typeof shell.close==='function'&&shell.open)shell.close();shell.remove();
  if(this.pageOverflow.value)document.body.style.setProperty('overflow',this.pageOverflow.value,this.pageOverflow.priority);else document.body.style.removeProperty('overflow');
  this.fullscreenButton.textContent='全屏查看';this.fullscreenButton.setAttribute('aria-pressed','false');this.fullscreenButton.focus({preventScroll:true});
  this.showDetail();this.content.style.removeProperty('height');this.draw(autoFit);this.resizeCanvas(true);this.viewport.scrollLeft=left;this.viewport.scrollTop=top;
 },
 async openSwitches(){
  if(this.switchLoading)return;
  this.switchLoading=true;
  try{
   const config=await L.require('tgeek.switches');
   if(this.fullscreenShell)this.exitFullscreen();
   await config.open(()=>{this.lastAttempt=0;return this.refresh(true);});
  }catch(e){this.message.textContent='交换机识别设置无法打开 · '+text(e.message);}
  finally{this.switchLoading=false;}
 },
 deviceEditor(mac,node){
  const existing=this.deviceLabels[mac]||{};
  const name=E('input',{type:'text',value:existing.label||'',maxlength:80,placeholder:'自动识别的名称'});
  const iconGroups=deviceIconGroups.map(([label,items])=>
   E('optgroup',{label},items.map(([value,name])=>E('option',{value},name))));
  const icon=E('select',{},[E('option',{value:''},'自动识别'),...iconGroups]);
  icon.value=existing.icon||'';
  const topology=new Map(normalizeNodes(this.data).map(n=>{
   const icon=this.deviceLabels[placementKey(n)]?.icon;
   if(icon)n.info.manual_icon=icon;
   return [n.id,n];
  }));
  const path=node=>{
   const labels=[],seen=new Set();
   for(let n=node;n&&!seen.has(n.id);n=topology.get(n.parent)){
    labels.unshift(n.label);seen.add(n.id);
   }
   return labels.join(' › ');
  };
  const options=[...topology.values()].filter(n=>attachmentTarget(n,node)).map(n=>[n.id,path(n)]);
  const parent=E('select',{},[E('option',{value:''},'自动定位'),
   ...options.map(([id,label])=>E('option',{value:id},label)),
   ...(existing.parent&&!options.some(([id])=>id===existing.parent)?[E('option',{value:existing.parent},'已选设备暂不可用 · '+existing.parent)]:[])]);
  parent.value=existing.parent||'';
  const notice=E('p',{role:'status'});
  const apply=E('button',{type:'button',class:'cbi-button cbi-button-apply',click:async()=>{
   if(this.cameraEditing)return;
   this.cameraEditing=true;this.cameraGeneration={};apply.disabled=true;notice.textContent='保存中…';
   let saved=false;
   try{
    const label=name.value.trim(),kind=icon.value;
    const call=await this.cameraRpc('set_label',['mac','label','icon','parent']);
    const result=await call(mac,label,kind,parent.value);
    if(result.mac!==mac||result.label!==label||result.icon!==kind||result.parent!==parent.value)throw Error(result.error||'未收到保存确认');
    if(label||kind||parent.value)this.deviceLabels[mac]={label,icon:kind,parent:parent.value};else delete this.deviceLabels[mac];
    notice.textContent='已保存到 OpenWrt';saved=true;
   }catch(e){notice.textContent=text(e.message)||'保存失败';}
   finally{apply.disabled=false;this.cameraEditing=false;if(saved)this.draw(false);}
  }},'保存');
  return E('div',{class:'tgeek-nettop-device-editor'},[
   E('p',{},'手动指定仅调整拓扑里的上一级。选择「自动定位」可恢复自动关系。'),
   E('p',{},E('label',{},['名称 ',name])),E('p',{},E('label',{},['图标 ',icon])),
   E('p',{},E('label',{},[node?.kind==='wifi'?'AP 上联设备 ':node?.kind==='switch'?'交换机上联设备 ':'上一级设备 ',parent])),
   apply,notice]);
 },
 async openWireless(){
  if(this.wirelessLoading)return;
  this.wirelessLoading=true;this.wirelessButton.disabled=true;
  try{
   const wireless=await L.require('tgeek.wireless');
   if(!wireless||typeof wireless.open!=='function')throw Error('无线模块接口无效');
   if(this.fullscreenShell)this.exitFullscreen();
   await wireless.open(this.data,()=>{this.lastAttempt=0;return this.refresh(true);});
  }catch(e){
   this.message.textContent='无线设置暂时无法加载；基础拓扑继续显示。请重新登录 LuCI 并强制刷新。'+text(e&&e.message);
  }finally{this.wirelessLoading=false;this.wirelessButton.disabled=false;}
 },
 observeSize(){
  this.onResize=()=>this.resizeCanvas();
  if(typeof ResizeObserver!=='undefined'){this.sizeObserver=new ResizeObserver(this.onResize);this.sizeObserver.observe(this.viewport);}
  if(typeof window!=='undefined')window.addEventListener('resize',this.onResize);
 },
 sizeFullscreen(){
  if(!this.fullscreenShell||!this.root.getBoundingClientRect)return;
  const root=this.root.getBoundingClientRect(),content=this.content.getBoundingClientRect();
  const h=Math.max(100,Math.floor(root.bottom-content.top-14));
  if(this.content.style.height!==h+'px')this.content.style.height=h+'px';
 },
 sharedDesktopLayout(){
  return this.logicalView&&typeof window!=='undefined'&&window.innerWidth>900;
 },
 canvasSize(){
  const width=this.viewport.clientWidth||900;
  const height=this.fullscreenShell?(this.viewport.clientHeight||390):typeof window!=='undefined'?Math.max(280,window.innerHeight-240):(this.viewport.clientHeight||390);
  return {width,height};
 },
 resizeCanvas(force=false){
  this.sizeFullscreen();
  const w=this.viewport.clientWidth,h=this.viewport.clientHeight;if(!w||!h)return;
  const embedded=!this.fullscreenShell&&typeof window!=='undefined'&&window.innerWidth>900;
  const fullscreen=!!this.fullscreenShell,old=this.viewportSize;
  if(!force&&old&&old.w===w&&old.h===h&&old.embedded===embedded&&old.fullscreen===fullscreen)return;
  this.viewportSize={w,h,embedded,fullscreen};
  if(!this.layout)return;
  if(this.autoFit)this.draw(true);
  else{
   if(old&&old.w===w&&old.h===h){const left=this.viewport.scrollLeft,top=this.viewport.scrollTop;this.paint();this.viewport.scrollLeft=left;this.viewport.scrollTop=top;return;}
   const offset=this.surfaceOffset||{x:0,y:0};
   const x=(this.viewport.scrollLeft+(old?old.w:w)/2-offset.x)/this.zoom,y=(this.viewport.scrollTop+(old?old.h:h)/2-offset.y)/this.zoom;
   this.paint();this.viewport.scrollLeft=Math.max(0,x*this.zoom+this.surfaceOffset.x-w/2);this.viewport.scrollTop=Math.max(0,y*this.zoom+this.surfaceOffset.y-h/2);
  }
 },
 async checkInternet(){
  if(!this.internetEnabled||this.internetBusy||this.paused||document.hidden||!this.details.open||!this.root.isConnected||Date.now()-this.lastInternetAttempt<60000)return;
  this.internetBusy=true;this.lastInternetAttempt=Date.now();this.internetButton.disabled=true;this.internetButton.textContent='正在检测互联网…';
  try{
   const r=await fs.exec('/usr/libexec/tgeek-panel-internet',[]),data=r&&r.code===0?JSON.parse(r.stdout):null;
   if(!data||data.status!=='ok'||!Array.isArray(data.interfaces))throw Error('unavailable');this.internetData=data;this.internetError='';
  }catch(e){this.internetError='本轮联网检测不可用，不等于线路断网；检查 curl、证书或等待下一轮。';}
  finally{this.internetBusy=false;this.internetButton.disabled=false;this.internetButton.textContent=this.internetEnabled?'停止联网检测':'联网检测';this.draw(false);}
 },
 async readSnapshot(force=false){
  const args=force?['refresh']:[];
  // cgi-io is LuCI's supported path for larger command output and enforces
  // the same executable ACL. Older installations retain the RPC fallback.
  let directFailed=false;
  if(typeof fs.exec_direct==='function'){
   try{const data=await fs.exec_direct('/usr/libexec/tgeek-panel-topology',args,'json');this.transport='LuCI cgi-io';return data;}
   catch(e){directFailed=true;}
  }
  const r=await fs.exec('/usr/libexec/tgeek-panel-topology',args);
  if(!r||Number(r.code)!==0||typeof r.stdout!=='string'||!r.stdout.trim())throw Error(directFailed?'页面直读及 RPC 读取均失败':'页面 RPC 未返回有效结果');
  let data;try{data=JSON.parse(r.stdout);}catch(e){throw Error('页面收到的拓扑 JSON 不完整或格式无效');}
  this.transport='LuCI RPC';return data;
 },
 async topologyUiRpc(method,params=[]){
  const rpc=await L.require('rpc');
  const names=method==='save'?['state']:[];
  const call=rpc.declare({object:'tgeek.topology-ui',method,params:names,expect:{'':{}}});
  return call(...params);
 },
 async loadCollapseState(){
  if(this.collapseStateLoaded)return;
  this.collapseStateLoaded=true;
  try{
   const result=await this.topologyUiRpc('status');
   if(result?.ok===true&&Array.isArray(result.collapsed)){
    this.collapsedNodes=new Set(result.collapsed.filter(id=>typeof id==='string'&&id.length>0&&id.length<=180).slice(0,256));
    this.collapseStateError=false;
   }else this.collapseStateError=true;
  }catch(e){this.collapseStateError=true;}
 },
 scheduleCollapseSave(){
  if(this.collapseSaveTimer)clearTimeout(this.collapseSaveTimer);
  this.collapseSaveTimer=setTimeout(async()=>{
   this.collapseSaveTimer=null;
   try{
    const collapsed=JSON.stringify([...this.collapsedNodes].filter(id=>typeof id==='string'&&id.length>0&&id.length<=180).slice(0,256));
    const result=await this.topologyUiRpc('save',[collapsed]);
    if(result?.ok!==true)throw Error('后台未确认保存');
    this.collapseStateError=false;
   }catch(e){this.collapseStateError=true;}
   if(this.data&&this.root?.isConnected)this.draw(false);
  },400);
 },
 async cameraRpc(method,params=[]){
  const rpc=await L.require('rpc');
  return rpc.declare({object:'tgeek.devices',method,params,expect:{'':{}}});
 },
 async loadCameraLabels(data=this.data){
  if(this.cameraEditing)return;
  const generation=this.cameraGeneration;
  const macs=[...new Set(records(data?.nodes).slice(0,192).map(placementKey).filter(Boolean))];
  try{
   const call=await this.cameraRpc('labels',['macs']);
   const result=await call(macs.join(','));
   if(generation!==this.cameraGeneration||this.cameraEditing||result.ok!==true)return;
   const cameras=new Set(),labels={};
   for(const row of records(result.devices)){
    const mac=deviceMac(row.mac)||(/^switch@(?:\d{1,3}\.){3}\d{1,3}$/.test(row.mac)?row.mac:'');
    if(!mac)continue;
    if(row.camera===true)cameras.add(mac);
    const label=text(row.label),icon=Object.hasOwn(deviceIcons,row.icon)?row.icon:'';
    const parent=text(row.parent);
    if(label||icon||parent)labels[mac]={label,icon,parent};
   }
   const cameraSignature=[...cameras].sort().join(',');
   const labelSignature=JSON.stringify(labels);
   const changed=!this.cameraReady||cameraSignature!==this.cameraSignature||labelSignature!==this.deviceLabelSignature;
   this.cameraLabels=cameras;this.deviceLabels=labels;this.cameraReady=true;
   this.cameraSignature=cameraSignature;this.deviceLabelSignature=labelSignature;
   return changed;
  }catch(e){/* Keep the last successful read if the settings RPC is unavailable. */}
 },
 refreshLabels(data,force=false){
  if(!data||this.labelsPending||this.cameraEditing)return;
  const sampleAt=Number(data.sampled_at);
  if(!force&&Number.isFinite(sampleAt)&&this.labelsSampleAt===sampleAt)return;
  this.labelsPending=true;
  this.loadCameraLabels(data).then(changed=>{
   if(changed===undefined)return;
   if(Number.isFinite(sampleAt))this.labelsSampleAt=sampleAt;
   if(changed)this.draw(false);
  }).finally(()=>{this.labelsPending=false;});
 },
 async setCamera(mac,enabled){
  if(this.cameraEditing)return;
  this.cameraEditing=true;this.cameraGeneration={};this.cameraError='';this.showDetail();
  try{
   const call=await this.cameraRpc('set_camera',['mac','enabled']);
   const result=await call(mac,enabled);
   if(result.mac!==mac||result.enabled!==enabled)throw Error(result.error||'没有收到保存确认');
   if(enabled)this.cameraLabels.add(mac);else this.cameraLabels.delete(mac);
  }catch(e){this.cameraError='摄像头标记保存失败 · '+text(e.message);}
  finally{this.cameraEditing=false;this.draw(false);}
 },
 async refresh(force=false){
  if(this.busy||(!force&&Date.now()-this.lastAttempt<(this.collecting?3500:30000)))return;
  this.busy=true;this.lastAttempt=Date.now();
  if(this.refreshButton){this.refreshButton.disabled=true;this.refreshButton.textContent='正在刷新…';}
  let drawAfter=true;
  clearTimeout(this.collectionRetry);
  let readTimeout;
  try{
   await this.loadCollapseState();
   const timeout=new Promise((_,reject)=>{readTimeout=setTimeout(()=>reject(Error('拓扑读取超过 20 秒，已释放刷新状态')),20000);});
   const data=await Promise.race([this.readSnapshot(force),timeout]);
   if(data?.status==='busy'||data?.status==='ok'&&(data.collecting===true||data.refreshing===true)){
    this.collectionStarted??=Date.now();
    if(Date.now()-this.collectionStarted>=36000)throw Error('等待拓扑结果超时');
    this.collecting=true;this.error='';
    if(data.status==='ok'){
     const incoming=Number(data.sampled_at),current=Number(this.data?.sampled_at);
     if(!this.data||Number.isFinite(incoming)&&incoming>current)this.data=data;
     else drawAfter=false;
    }else drawAfter=false;
    if(this.data)this.refreshLabels(this.data,force);
    this.message.textContent=this.data?'显示最近一次拓扑 · 正在刷新':'正在采集网络拓扑';
    this.collectionRetry=setTimeout(()=>{
     if(this.root.isConnected&&this.details.open&&!this.paused&&!document.hidden)this.refresh();
    },4000);
    return;
   }
   if(!data||data.status!=='ok')throw Error(data&&typeof data.reason==='string'?data.reason.slice(0,160):'采集接口未返回有效拓扑');
   this.collecting=false;this.collectionStarted=null;this.data=data;this.error='';
   this.refreshLabels(data,false);
  }catch(e){
   if(String(e&&e.message||'').includes('已释放刷新状态'))this.lastAttempt=0;
   this.collecting=false;this.collectionStarted=null;
   this.error=(this.data?'本轮拓扑读取失败，显示最近一次资料。 ':'拓扑读取失败。 ')+text(e&&e.message).replace(/[\x00-\x1f\x7f]/g,' ').slice(0,180);
  }
  finally{clearTimeout(readTimeout);this.busy=false;if(this.refreshButton){this.refreshButton.disabled=false;this.refreshButton.textContent='刷新';}if(drawAfter)this.draw(!this.layout);}
 },
 draw(autoFit){
  const age=this.data&&Number.isFinite(this.data.sampled_at)?Date.now()/1000-this.data.sampled_at:Infinity;
  const stale=!!this.error||!this.collecting&&(age<0||age>120),expired=age<0||age>300;
  this.message.textContent=(stale?'过期／不可用 · ':'')+(this.error||(this.collecting?(this.data?.collecting?'已显示本机拓扑 · 正在补充可选来源':this.data?'显示最近一次拓扑 · 正在刷新':'正在采集网络拓扑'):'自动发现 · 支持手动标注层级'))+' · 采样：'+(this.data&&Number.isFinite(this.data.sampled_at)?new Date(this.data.sampled_at*1000).toLocaleString():'未提供');
  if(this.data&&this.data.pve&&text(this.data.pve.reason))this.message.textContent+=' · PVE：'+text(this.data.pve.reason);
  if(expired){this.closeNodePopup();this.pveSummary.replaceChildren();this.viewport.replaceChildren(E('p',{},this.busy||this.collecting?'正在读取本机网络关系…':'暂无有效拓扑，请等待采集或刷新。'));this.detail.replaceChildren();return;}
  const now=Date.now()/1000;
  const snapshot={...this.data,nodes:records(this.data.nodes).filter(n=>{
   if(n.kind!=='client'||n.state==='history_only'||!n.info?.remote_only)return true;
   const at=n.info.medium_at??n.info.association_at;
   return !Number.isFinite(at)||now-at<=90;
  })};
  const nodes=normalizeNodes(snapshot).map(n=>{
   if(arr(n.info.internet_links).length)n.info.internet_links=internetLinks(n.info,this.internetData);
   const mac=placementKey(n);
   if(mac){
    const tag=this.deviceLabels[mac];
    if(text(tag?.parent))n.info.manual_parent=tag.parent;
    if(text(tag?.label))n.label=text(tag.label);
    if(Object.hasOwn(deviceIcons,tag?.icon))n.info.manual_icon=tag.icon;
    if(n.kind==='client'&&this.cameraLabels.has(mac))n.info.manual_camera=true;
   }
   return n;
  });
  this.pveSummary.replaceChildren(...pveNicLinks(nodes).map(row=>{
   const names=[...new Set(row.interfaces.flatMap(n=>arr(n.logical).map(text).filter(Boolean)))];
   const ports=row.ports.map(n=>n.label).join(' / ');
   const status=row.observed?'桥成员已观测':'仅配置 · 桥成员未观测';
   return E('div',{},[E('strong',{},pveNicPath(row)+(names.length?' → '+names.join(' / '):'')),
    E('small',{},'OpenWrt VM '+row.vm.info.vmid+' · '+status+(ports?' · 宿主桥物理成员 '+ports:' · 宿主桥物理成员未识别'))]);
  }));
  const media={wireless:0,wired:0,unknown:0};for(const n of nodes)if(n.kind==='client')media[mediumInfo(n).state]++;
  const sources=Number(this.data.wireless?.valid_sources)||0;
  this.mediumSummary.textContent='终端接入：无线 '+media.wireless+' · 有线 '+media.wired+' · 待辨 '+media.unknown+'；'+(sources?'当前可读无线来源 '+sources+' 个':'尚未取得远端当前关联表，可在“无线识别”中接入主 Mesh / AC')+'。无线接入与 Mesh 回程分别判断。';
  for(const n of nodes)if(!this.order.has(n.id))this.order.set(n.id,this.nextOrder++);
  if(this.order.size>2048){const ids=new Set(nodes.map(n=>n.id));for(const id of this.order.keys())if(!ids.has(id))this.order.delete(id);}
  const left=this.viewport.scrollLeft,top=this.viewport.scrollTop;
  if(autoFit||!this.layout){
   if(!this.fullscreenShell)this.autoFit=true;
   const size=this.canvasSize();
   const args=[nodes,this.query,this.hideClients,this.order,size.width,size.height,this.showVirtual,this.logicalView];
   const choice=typeof window!=='undefined'
    ?previewLayout(...args,window.innerWidth,window.innerHeight,!!this.fullscreenShell,this.collapsedNodes):adaptiveLayout(...args,!!this.fullscreenShell,this.collapsedNodes);
   this.layout=choice.layout;this.layoutWidth=choice.budget;
   if(!this.fullscreenShell)this.zoom=choice.zoom;
   else if(this.autoFit)this.zoom=Math.max(.5,Math.min(.7,(size.width-22)/this.layout.width,(size.height-18)/this.layout.height));
   if(!this.fullscreenShell&&typeof window!=='undefined')this.viewport.style.setProperty('--tgeek-nettop-height',Math.round(Math.min(size.height,Math.max(280,this.layout.height*this.zoom+20)))+'px');
  }else this.layout=layoutNodes(nodes,this.query,this.hideClients,this.order,this.layoutWidth||this.viewport.clientWidth||1200,this.showVirtual,this.logicalView,!!this.fullscreenShell||this.sharedDesktopLayout(),this.collapsedNodes);
  this.paint();if(autoFit){this.viewport.scrollLeft=0;this.viewport.scrollTop=0;}else{this.viewport.scrollLeft=left;this.viewport.scrollTop=top;}
  if(!this.layout.map.has(this.selected)){this.selected='router';this.closeNodePopup();}this.showDetail();
  const cap=this.data.capabilities&&typeof this.data.capabilities==='object'?this.data.capabilities:{};
  this.notes.replaceChildren(...arr(this.data.warnings).map(w=>E('small',{},text(w))),...[E('small',{},'拓扑节点折叠状态保存在路由器，重新登录后继续沿用。')],...(this.collapseStateError?[E('small',{},'拓扑折叠状态保存/读取失败；当前页面操作仍有效。')]:[]),E('small',{},'拓扑线活动显示的是接口/端口聚合速率，不表示单台终端；RX 表示计数接口收到的流量并指向父级/上游，TX 表示接口发出的流量并指向子级/下游；动画仅表示采样间隔内的活动和分级强度，过期、失败或无流量时保持静态。'),E('small',{},'显示 '+this.layout.nodes.length+' 个图示节点 · 采集节点 '+nodes.length+' 个'+(this.layout.hiddenIdlePorts?' · 已收起 '+this.layout.hiddenIdlePorts+' 个未关联终端的交换机端口':'')+(this.layout.hiddenUnlocated?' · 未定位已收起 '+this.layout.hiddenUnlocated+' 个节点':'')+(this.layout.hiddenVirtual?' · 已收起 '+this.layout.hiddenVirtual+' 个虚拟/隧道节点':'')+(this.data.partial?' · 部分数据达到采集上限':'')),...Object.keys(cap).sort().map(k=>E('small',{},k+'：'+(cap[k]?'本轮可读':'未提供／不可用'))));
 },
 paint(){
  if(!this.layout)return;
  const z=this.zoom,l=this.layout;
  if(this.expandAllButton)this.expandAllButton.disabled=!(this.collapsedNodes?.size);
  this.zoomLabel.textContent=Math.round(z*100)+'%';
  const drawing=svg('svg',{viewBox:'0 0 '+l.width+' '+l.height,width:Math.round(l.width*z),height:Math.round(l.height*z),role:'img','aria-label':'仅展示采集可见关系的自动网络拓扑'});
  for(const zone of l.zones||[]){
   drawing.appendChild(svg('rect',{x:zone.x,y:zone.y,width:zone.width,height:zone.height,rx:12,fill:zone===l.zones[0]?'var(--background-color-high, #fbfdff)':'var(--background-color-medium, #f8fafc)',stroke:'var(--border-color-medium, #e7edf5)'}));
   drawing.appendChild(svg('text',{x:zone.x+12,y:zone.y+19,'font-size':11,fill:'var(--text-color-high, #6b7c93)'},[zone.label]));
  }
  const graphChildren=new Map();
  for(const child of l.nodes)if(!child.edgeHidden){graphChildren.set(child.parent,graphChildren.get(child.parent)||[]);graphChildren.get(child.parent).push(child);}
  for(const n of l.nodes){const p=l.map.get(n.parent);if(!p||n.edgeHidden)continue;
   const certain=['local','membership','lldp','learned','route'].includes(n.link),wireless=n.link==='wireless',pathData=n.edge||'M '+p.x+' '+(p.y+cardHeight-cardTop)+' C '+p.x+' '+(p.y+cardHeight-cardTop+6)+', '+n.x+' '+(n.y-cardTop-6)+', '+n.x+' '+(n.y-cardTop);
   const portChildren=graphChildren.get(n.id)||[];
   const singleMappedAP=portChildren.length===1&&portChildren[0].kind==='wifi'&&(portChildren[0].info.ap_uplink_fdb||portChildren[0].info.ap_uplink_inferred);
   const apUsesPortRate=n.kind==='wifi'&&p.kind==='switch_port'&&singleMappedAP&&portChildren[0].id===n.id;
   const portRateMoved=n.kind==='switch_port'&&singleMappedAP;
   const flowInfo=apUsesPortRate?p.info:n.info,flowKind=apUsesPortRate?p.kind:n.kind;
   const scope=String(flowInfo.activity_scope||''),interval=Number(flowInfo.rate_interval),sampleAt=Number(this.data?.sampled_at),age=Date.now()/1000-sampleAt,stale=!!this.error||this.data?.partial===true||!Number.isFinite(sampleAt)||age<0||age>Math.min(300,Math.max(30,(Number.isFinite(interval)&&interval>0?interval:30)*2));
   const aggregate=['switch_port','interface','bridge','vlan'].includes(flowKind)&&scope.includes('累计计数差值')&&scope.includes('不表示单台终端');
   const rx=Number(flowInfo.rx_rate),tx=Number(flowInfo.tx_rate),validFlow=aggregate&&!stale&&Number.isFinite(rx)&&Number.isFinite(tx)&&rx>=0&&tx>=0&&(rx+tx)>0&&!portRateMoved;
   const basePath=svg('path',{d:pathData,fill:'none',stroke:validFlow?'#548cdf':certain?'#a6c8ee':'#b8c3d2','stroke-width':validFlow?2.2:1.6,...(wireless?{'stroke-dasharray':'1 5','stroke-linecap':'round'}:!certain?{'stroke-dasharray':'5 5'}:{})});
   if(aggregate){
    const stamp=Number.isFinite(sampleAt)?new Date(sampleAt*1000).toLocaleTimeString():'未提供';
    const status=stale?(this.error?'采集失败或不完整':'样本过期'):(rx+tx>0?'采样期间有流量':'采样期间无流量');
    basePath.appendChild(svg('title',{},['接口/端口聚合速率 · '+status+' · RX '+(Number.isFinite(rx)?flowRate(rx):'未提供')+' · TX '+(Number.isFinite(tx)?flowRate(tx):'未提供')+' · RX 指向父级/上游，TX 指向子级/下游 · 样本 '+stamp+' · 间隔 '+(interval||'未知')+' 秒']));
   }
   drawing.appendChild(basePath);
   if(validFlow){
    const strength=rx+tx<1024?'低':rx+tx<102400?'中':'高',duration=rx+tx<1024?'2.8s':rx+tx<102400?'1.8s':'1.1s';
    const stamp=new Date(sampleAt*1000).toLocaleTimeString();
    const title='接口/端口聚合速率 · RX '+flowRate(rx)+' · TX '+flowRate(tx)+' · RX 指向父级/上游，TX 指向子级/下游 · 分级活动强度 '+strength+' · 样本 '+stamp+' · 间隔 '+(interval||'未知')+' 秒';
    const addFlow=(reverse)=>{const flow=svg('path',{d:pathData,class:reverse?'tgeek-nettop-flow-reverse':'tgeek-nettop-flow-forward',style:'animation-duration:'+duration});flow.appendChild(svg('title',{},[title]));drawing.appendChild(flow);};
    if(tx>0)addFlow(false);if(rx>0)addFlow(true);
   }
  }
  for(const e of l.extraEdges||[]){const from=l.map.get(e.from),to=l.map.get(e.to);if(!from||!to)continue;const path=svg('path',{d:'M '+from.x+' '+(from.y+49)+' C '+from.x+' '+(from.y+85)+', '+to.x+' '+(to.y-70)+', '+to.x+' '+(to.y-33),fill:'none',stroke:'#91b7dd','stroke-width':1.5});path.appendChild(svg('title',{},[e.label]));drawing.appendChild(path);}
  for(const n of l.nodes){
   const g=svg('g',{transform:'translate('+(n.x-cardWidth/2)+' '+(n.y-cardTop)+')','data-node':n.id,tabindex:0,role:'button','aria-label':n.label});
   g.appendChild(svg('rect',{x:0,y:0,width:cardWidth,height:cardHeight,rx:8,fill:'var(--background-color-high, #fff)',stroke:this.selected===n.id?'#2f5496':'var(--border-color-medium, #e0e7f0)','stroke-width':this.selected===n.id?2:1}));
   const net=(n.kind==='upstream'||n.info.role==='uplink'&&n.parent==='view:wan-group')&&arr(n.info.internet_links).length?internetSummary(n.info):null;
   const icon=svg('g',{transform:net?'translate(48 2) scale(.5)':'translate(43 4) scale(.8)'});icon.appendChild(makeIcon(n.kind==='client'?(n.info.manual_icon||(n.info.manual_camera?'camera':n.info.device_type||'device')):n.info.shared_downstream?(n.info.concurrent_inference?'group':'bridge'):n.kind));g.appendChild(icon);
   if(n.kind==='client'){const medium=mediumInfo(n);g.appendChild(svg('text',{x:7,y:17,'font-size':8,fill:medium.color},[medium.badge]));}
   const color=net?net.color:['local','up','associated','associated_unverified','sampled','web_online','recent','neighbor'].includes(n.state)?'#4fa77b':'#aeb7c3';
   g.appendChild(svg('circle',{cx:cardWidth-14,cy:11,r:4,fill:color}));
   const mappings=records(n.info.pve_mappings);
   const carrier=mappings.length===1?mappings[0].net+' · '+mappings[0].device:mappings.map(m=>m.net).join(' / ');
   if(net){
    for(const [line,y,size]of [[(n.kind==='upstream'?'互联网':arr(n.logical).join('/')||n.label)+' · '+net.status,28,10],[net.address,40,9],[net.owner,51,9],[carrier||net.wan,62,8]])g.appendChild(svg('text',{x:cardWidth/2,y,'text-anchor':'middle','font-size':size,fill:y===28?'var(--text-color-highest, #334155)':'var(--text-color-high, #7b8795)'},[text(line).slice(0,y===28?18:23)]));
   }else{
   g.appendChild(svg('text',{x:cardWidth/2,y:43,'text-anchor':'middle','font-size':11,fill:'var(--text-color-highest, #334155)',...(n.label.length>14?{textLength:cardWidth-12,lengthAdjust:'spacingAndGlyphs'}:{})},[((n.info.role==='uplink'?'WAN · ':n.info.role==='access'?'LAN · ':'')+n.label+(n.kind==='switch'&&n.info.web_reachable===true?' · Web在线':n.kind==='switch'&&n.info.web_reachable===false?' · Web未响应':n.kind==='switch'&&n.state==='unavailable'?' · 未读通':'')).slice(0,n.kind==='client'&&arr(n.info.addresses).includes(n.label)?48:19)]));
   const hostAddress=n.kind==='hypervisor'&&text(n.info.reader_address);
   const address=clientCardAddress(n);
   const sub=address||(n.info.manual_icon?(deviceIcons[n.info.manual_icon]+' · 自定义'):n.info.manual_camera?'摄像头 · 手动标记':n.state==='web_fdb_only'?'MAC 表 · 在线未确认':n.state==='lease_only'?'DHCP 保留 · 在线未确认':n.state==='static_only'?'静态绑定 · 在线未确认':hostAddress?((n.info.management_address?'管理 ':'采集 ')+hostAddress):carrier?carrier:arr(n.info.vm_bridges).length?arr(n.info.vm_bridges).join(' / '):n.info.pve_path?n.info.pve_net+' · '+n.info.pve_bridge:n.info.attachment_pending?'同 LAN 临时归集 · 端口待定位':n.kind==='vm_nic'?(text(n.info.bridge)+(n.info.vlan?' · VLAN '+n.info.vlan:'')):n.kind==='router'&&arr(n.info.physical_summary).length?arr(n.info.physical_summary).join(' / '):n.device&&arr(n.info.physical_ports).length?arr(n.info.physical_ports).join(' / '):n.info.nic_virtual?'虚拟网卡 · 非宿主物理口':n.kind==='switch'?(arr(n.info.addresses)[0]||'管理 IP 未提供'):['wifi','network_device'].includes(n.kind)&&arr(n.info.addresses).length?arr(n.info.addresses)[0]:n.kind==='upstream'?(text(n.info.operator)?'地址归属参考':'运营商未识别'):n.kind==='client'?(arr(n.info.addresses).includes(n.label)?'终端':n.info.mac||'地址未提供'):n.kind==='container'?(arr(n.info.addresses)[0]||'地址未提供'):(kinds[n.kind]||'设备'));
   g.appendChild(svg('text',{x:cardWidth/2,y:57,'text-anchor':'middle','font-size':hostAddress&&sub.length>24?8:9,...((address&&sub.length>22||hostAddress&&sub.length>30)?{textLength:cardWidth-12,lengthAdjust:'spacingAndGlyphs'}:{}),fill:'var(--text-color-high, #7b8795)'},[address||text(sub).slice(0,hostAddress?48:22)]));
   }
   g.appendChild(svg('title',{},[net?[n.label,net.status,net.probeStatus,net.wan,net.address,net.owner,...net.rows.map(r=>'IPv'+r.family+'：'+arr(r.addresses).map(text).join(' / '))].join(' · '):n.label+' · '+(states[n.state]||states.unknown)+' · '+text(n.evidence)]));
   const select=()=>{this.selected=n.id;const left=this.viewport.scrollLeft,top=this.viewport.scrollTop;this.paint();this.viewport.scrollLeft=left;this.viewport.scrollTop=top;this.showDetail();this.openNodePopup();};
   g.addEventListener('click',select);g.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();select();}});drawing.appendChild(g);
  }
  for(const n of l.nodes){
   const directChildren=graphChildren.get(n.id)||[];
   const collapsed=this.collapsedNodes?.has(n.id)===true;
   const count=l.descendantCounts?.get(n.id)||0;
   // The controller state is authoritative; do not let a stale layout hide the
   // only control that can reopen a persisted collapsed branch.
   if(n.kind==='hypervisor'||(!directChildren.length&&!collapsed)||n.edgeHidden||l.searching)continue;
   const label=(collapsed?'展开':'收起')+(count?' '+count+' 个下游节点':'下游节点');
   const control=svg('g',{transform:'translate('+n.x+' '+(n.y+53)+')',role:'button',tabindex:0,'aria-label':label,'data-topology-collapse':n.id,style:'cursor:pointer'});
   control.appendChild(svg('circle',{cx:0,cy:0,r:8,fill:'#0d6efd',stroke:'var(--background-color-high, #fff)','stroke-width':2}));
   control.appendChild(svg('text',{x:0,y:4,'text-anchor':'middle','font-size':13,'font-weight':700,fill:'#fff','pointer-events':'none'},[collapsed?'+':'−']));
   control.appendChild(svg('title',{},[label]));
   const toggle=e=>{e.preventDefault();e.stopPropagation();if(this.collapsedNodes.has(n.id))this.collapsedNodes.delete(n.id);else this.collapsedNodes.add(n.id);this.scheduleCollapseSave();this.draw(false);};
   control.addEventListener('click',toggle);control.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){toggle(e);}});
   drawing.appendChild(control);
  }
  const w=this.viewport.clientWidth||900,h=this.viewport.clientHeight||390,rw=Math.ceil(l.width*z),rh=Math.ceil(l.height*z);
  this.surfaceOffset={x:Math.max(0,(w-rw)/2),y:Math.max(0,(h-rh)/2)};
  drawing.setAttribute('style','position:absolute;left:'+this.surfaceOffset.x+'px;top:'+this.surfaceOffset.y+'px;width:'+rw+'px;height:'+rh+'px');
  const embedded=!this.fullscreenShell&&typeof window!=='undefined'&&window.innerWidth>900;
  // Keep the pixel-sized desktop drawing out of normal-flow intrinsic sizing.
  // The established viewport supplies size; oversized drawings scroll inside it.
  this.viewport.replaceChildren(E('div',{class:'tgeek-nettop-surface',style:(embedded?'position:absolute;left:0;top:0;':'')+'width:'+Math.max(w,rw)+'px;height:'+Math.max(h,rh)+'px'},[drawing]));
 },
 fit(){
  if(!this.data)return;this.autoFit=true;this.draw(true);
 },
 scale(delta){
  if(!this.layout)return;
  this.autoFit=false;
  const old=this.zoom,w=this.viewport.clientWidth||900,h=this.viewport.clientHeight||390,pad=this.surfaceOffset||{x:0,y:0};
  const x=(this.viewport.scrollLeft+w/2-pad.x)/old,y=(this.viewport.scrollTop+h/2-pad.y)/old;
  this.zoom=Math.max(.12,Math.min(4,this.zoom+delta));this.paint();
  this.viewport.scrollLeft=Math.max(0,x*this.zoom+this.surfaceOffset.x-w/2);this.viewport.scrollTop=Math.max(0,y*this.zoom+this.surfaceOffset.y-h/2);
 },
 showDetail(){
  const n=this.layout&&this.layout.map.get(this.selected);if(!n){this.detail.replaceChildren(E('span',{},'点击节点查看来源与连接依据'));return;}
  const i=n.info;
  const info=[E('strong',{},n.label),E('span',{},(kinds[n.kind]||'设备')+' · '+(n.kind==='upstream'&&arr(i.internet_links).length?internetSummary(i).status:states[n.state]||states.unknown)),E('span',{},'依据：'+(text(n.evidence)||'未提供'))];
  if(n.kind==='wifi'&&i.mesh_probe_result)info.push(E('span',{},'Mesh 子节点探测：'+({ 'authenticated-api':'子节点只读 API 认证成功','http-response':'管理地址有 HTTP 响应，认证查询未成功','no-response':'管理地址本轮无响应'}[i.mesh_probe_result]||i.mesh_probe_result)+'；'+text(i.mesh_probe_evidence)));
  if(i.downstream_observation_evidence)info.push(E('span',{},text(i.downstream_observation_evidence)));

  if(n.kind==='switch'&&text(i.web_url)){
   info.push(E('button',{type:'button',class:'cbi-button',click:()=>window.open(i.web_url,'_blank','noopener,noreferrer')},'打开交换机 Web 管理'));
   if(i.web_reachable===true)info.push(E('span',{},'本机本轮收到 HTTP '+(Number(i.web_http_status)||'响应')+'；这只确认管理页可访问，不代表已读取端口/MAC 表。'));
   else if(i.web_reachable===false)info.push(E('span',{},'本轮 Web 页面未响应；可能是地址、端口、协议或设备 Web 服务不可达。'));
   info.push(E('span',{},'浏览器登录会话由交换机页面和当前浏览器保存；自动填充登录需适配具体厂商与固件。'));
  }
  if(n.kind==='client'&&this.cameraReady&&deviceMac(i.mac)){
   info.push(E('button',{type:'button',class:'cbi-button','aria-pressed':String(!!i.manual_camera),...(this.cameraEditing?{disabled:''}:{}),
    click:()=>this.setCamera(deviceMac(i.mac),!i.manual_camera)},i.manual_camera?'取消摄像头标记':'标为摄像头'));
   if(this.cameraError)info.push(E('span',{role:'status'},this.cameraError));
  }
  if(n.kind==='group'&&i.medium_group)for(const client of this.layout.nodes.filter(c=>c.kind==='client'&&c.parent===n.id)){
   info.push(E('button',{type:'button',class:'cbi-button',click:()=>{
    this.closeNodePopup(false);this.selected=client.id;this.showDetail();this.openNodePopup();
   }},'定位 '+client.label));
  }
  if(Number.isFinite(i.last_attachment_at))info.push(E('span',{},'上次确认链路 · '+new Date(i.last_attachment_at*1000).toLocaleString()));
  if(i.manual_parent)info.push(E('span',{},i.manual_parent_label?'手动指定上一级 · '+i.manual_parent_label:'手动指定目标暂不可用 · 当前显示自动关系'));
  if(i.attachment_pending&&!i.manual_parent_label)info.push(E('span',{},'临时归集：仅同 LAN，交换机端口与有线/无线尚未定位；后续真实采集自动覆盖'));
  if(n.kind==='client'){
   const medium=mediumInfo(n);info.push(E('span',{},'终端接入：'+medium.label+(medium.stale?' · 关联记录已过期':i.medium_conflict?' · 当前来源存在有线/无线冲突':'')));
   const historical=medium.historical||medium.stale;
   const sources=medium.historical?i.last_attachment_sources:i.medium_sources;
   const observedAt=medium.historical?i.last_attachment_at:i.medium_at??i.association_at;
   if(arr(sources).length)info.push(E('span',{},(historical?'上次接入依据：':'接入依据：')+arr(sources).map(text).join(' / ')));
   else if(!historical)info.push(E('span',{},'缺少当前客户端关联记录；FDB/ARP 不足以判断无线或有线'));
   if(Number.isFinite(observedAt))info.push(E('span',{},(historical?'上次接入采样：':'接入采样：')+new Date(observedAt*1000).toLocaleString()));
   if(i.asus_pending)info.push(E('span',{},text(i.asus_pending.source||'ASUS 在线标记待确认')+' · 未作为当前在线/接入依据'+(Number.isFinite(i.asus_pending.at)?' · '+new Date(i.asus_pending.at*1000).toLocaleString():'')));
   if(i.medium_ap_pending)info.push(E('span',{},'Wi-Fi 已确认，AP 待定位；保留已知转发表路径。'));
   if(i.wireless_path==='backhaul')info.push(E('span',{},'该终端接入方式与回程不同：已知路径包含 Mesh 无线回程；不把终端自身改标为 Wi-Fi。'));
  }
  if(n.kind==='wifi'&&i.ap_uplink_lldp){
   const port=this.layout.map.get(i.ap_uplink_port),sw=this.layout.map.get(i.ap_uplink_switch);
   info.push(E('span',{},'AP 物理上联：'+(sw?sw.label+' / ':'')+(port?port.label:'交换机端口')+' · '+text(i.ap_uplink_evidence_source||'交换机 LLDP')+' · 管理/机箱 MAC 唯一匹配'));
   if(Number.isFinite(i.ap_uplink_lldp_at))info.push(E('span',{},'LLDP 样本：'+new Date(i.ap_uplink_lldp_at*1000).toLocaleString()));
  }
  if(n.kind==='wifi'&&i.ap_uplink_fdb){
   const port=this.layout.map.get(i.ap_uplink_port),sw=this.layout.map.get(i.ap_uplink_switch);
   const vlan=arr(i.ap_uplink_vlans).join('/');
   info.push(E('span',{},'AP 转发路径：'+(sw?sw.label+' / ':'')+(port?port.label:'交换机端口')+(vlan?' · VLAN '+vlan:'')+' · '+text(i.ap_uplink_evidence_source||'FDB')+' · FDB 定位不等同于物理直连'));
   if(Number.isFinite(i.ap_uplink_fdb_at))info.push(E('span',{},'AP 上联 FDB 样本：'+new Date(i.ap_uplink_fdb_at*1000).toLocaleString()));
  }
  if(n.kind==='wifi'&&i.ap_uplink_inferred){
   const port=this.layout.map.get(i.ap_uplink_port),sw=this.layout.map.get(i.ap_uplink_switch);
   info.push(E('span',{},'推断 AP 上联：'+(sw?sw.label+' / ':'')+(port?port.label:'交换机端口')+(i.ap_uplink_vlan?' · VLAN '+i.ap_uplink_vlan:'')+' · '+text(i.ap_uplink_evidence_source||'AP 客户端关联 + 动态 FDB')+' · 端口路径推断，不证明物理直连'));
   if(Number.isFinite(i.ap_uplink_inferred_at))info.push(E('span',{},'推断采样：'+new Date(i.ap_uplink_inferred_at*1000).toLocaleString()));
  }
  if(n.kind==='wifi'&&i.ap_uplink_pending&&!i.ap_uplink_inferred){
   info.push(E('span',{},'AP 已确认，上联端口待定位；没有唯一的动态 FDB、LLDP 或端口证据。'));
   if(Number.isFinite(i.ap_uplink_at))info.push(E('span',{},'AP 上联核对采样：'+new Date(i.ap_uplink_at*1000).toLocaleString()));
  }
  if(n.kind==='hypervisor'&&i.reader_address)info.push(E('span',{},i.management_address?'管理地址 '+i.management_address+' · '+i.management_device:'PVE 采集地址 '+i.reader_address+' · 宿主管理接口待确认'));
  if(i.pve_vm)info.push(E('span',{},'PVE 同机设备 · VMID '+(Number(i.vmid)||'')+'；宿主网桥关系单独展示'));
  for(const m of records(i.pve_mappings))if(!i.pve_path||i.pve_path!==m.label)info.push(E('span',{},'PVE 承载 '+m.label+' · '+(m.observed?'桥成员已观测':'仅配置，桥成员未观测')));
  if(i.pve_path)info.push(E('span',{},'PVE 接入：'+i.pve_path+' · '+i.pve_owner+' · '+(i.pve_attachment_observed?'当前桥成员已观测':'仅配置，当前桥成员未观测')));
  if(n.id==='router'&&this.data.pve){const p=this.data.pve;info.push(E('span',{},'PVE 自动匹配：'+text(p.reason)+(Number.isFinite(p.config_age)?'；配置快照年龄 '+p.config_age+' 秒':'')));}
  if(n.kind==='vm_nic')info.push(E('span',{},'宿主接入：'+(i.attachment_observed?'当前桥成员已观测':i.attachment_reason==='link_disabled'?'配置中链路已禁用':i.attachment_reason==='bridge_unavailable'?'当前未读到对应宿主网桥':'当前未观测到对应 tap/veth/防火墙桥成员')+'；缺失成员不等同于虚拟机不存在'));
  if(i.device_role)info.push(E('span',{},'转发设备类型：'+text(i.device_role)+'；'+text(i.role_evidence)));
  if(i.forwarding_parent)info.push(E('span',{},'该端口唯一转发设备的 FDB 下游；接入介质待辨，不能据此认定 Wi-Fi 或物理直连'));
  if(arr(i.internet_links).length){
   info.push(E('span',{},internetSummary(i).probeStatus+'；主状态与颜色依据本机 WAN 上联，WAN 连接本身不保证所有外网服务可访问。'));
   if(this.internetError)info.push(E('span',{},this.internetError));
   for(const r of internetLinks(i,null)){
    const label='IPv'+r.family+' · '+(arr(r.logical).map(text).join('/')||'逻辑接口未提供')+' · '+text(r.device);
    info.push(E('span',{},label+'：'+internetStates[r.status]+'；接口 '+(r.up===true?'已连接':r.up===false?'未连接':'状态不可读')+'；默认路由 '+(r.default_route?'存在':'未发现')));
    info.push(E('span',{},'WAN 接口地址：'+(arr(r.addresses).map(text).join(' / ')||'未提供')+'（不等同于 NAT 后公网地址）'));
    if(text(r.public_ip))info.push(E('span',{},(r.status==='stale'?'上次检测公网地址':'检测公网地址')+'：'+text(r.public_ip)+' · '+text(r.source)));
    if(text(r.local_ip))info.push(E('span',{},'检测请求源地址：'+text(r.local_ip)+'；IPv6 可取自本机已分配的全局地址，仍绑定上述出接口'));
    if(text(r.wan_operator)){
     info.push(E('span',{},'WAN 运营商（本地地址库参考）：'+text(r.wan_operator)+(r.wan_operator_multi?' · 多归属，未强选一家':'')));
     info.push(E('span',{},'匹配依据：'+text(r.wan_operator_basis)));
     info.push(E('span',{},'地址库匹配：'+arr(r.wan_operator_addresses).map(text).join(' / ')+' → '+arr(r.wan_operator_prefixes).map(text).join(' / ')));
     info.push(E('span',{},'来源：'+text(r.wan_operator_source)+'；库快照：'+text(r.wan_operator_database_at)));
     if(Number.isFinite(r.wan_operator_at))info.push(E('span',{},'本地归属匹配时间：'+new Date(r.wan_operator_at*1000).toLocaleString()));
    }else info.push(E('span',{},'WAN 运营商：本地地址库未收录或接口为非公网地址；可选联网查询归属，不把检测地址归属直接当作宽带合同运营商'));
    if(text(r.owner))info.push(E('span',{},'联网查询的地址归属参考：'+text(r.owner)+(Number.isFinite(r.asn)?' · AS'+r.asn:'')+'；'+text(r.owner_basis)+'；'+text(r.owner_source)));
    if(text(r.reason))info.push(E('span',{},'检测依据：'+text(r.reason)));
    if(Number.isFinite(r.checked_at))info.push(E('span',{},'联网检测时间：'+new Date(r.checked_at*1000).toLocaleString()));
    if(Number.isFinite(r.owner_at))info.push(E('span',{},'地址归属时间：'+new Date(r.owner_at*1000).toLocaleString()));
   }
   info.push(E('span',{},'公网地址是检测服务所见的此次请求地址；透明代理、VPN 或上级 NAT 可能改变它，不代表每台终端或每条连接都走此出口。'));
  }
  if(i.read_capabilities&&typeof i.read_capabilities==='object'){
   const c=i.read_capabilities;
   const readings=[['端口映射',c.port_map],['动态 MAC',c.mac_table],['VLAN / PVID',c.vlan],['LLDP 邻居',c.lldp]];
   info.push(E('span',{},'SNMP 本轮读取 · '+readings.map(([label,read])=>label+' '+(read?'已读':'无数据')).join(' · ')));
   if(c.object_id)info.push(E('span',{},'SNMP sysObjectID '+c.object_id));
  }
  if(i.port_diagnostics&&typeof i.port_diagnostics==='object')info.push(E('span',{},'端口诊断：bridgePort→ifIndex 已映射 '+(Number(i.port_diagnostics.mapped_bridge_ports)||0)+'/'+(Number(i.port_diagnostics.bridge_ports)||0)+'；动态 MAC '+(Number(i.port_diagnostics.dynamic_macs)||0)+'；缺失物理映射时仍按桥端口关联，不把桥端口号当机箱口号'));
  if(i.port_mapping==='bridge_only')info.push(E('span',{},'物理口映射未提供；这是交换机桥端口 '+text(i.bridge_port)+'，可关联 MAC/VLAN，但不能认定为机箱同号端口'));
  if(i.shared_downstream)info.push(E('span',{},'共享下游推测：'+(Number(i.learned_clients)||0)+' 个终端 MAC；可能是无管理交换机、AP 或虚拟化主机，品牌/型号/层数未识别'));
  if(n.kind==='switch'&&!text(i.management_interface))info.push(E('span',{},'管理地址绑定接口：未提供（不能推测专用管理口）'));
  if(n.kind==='switch'&&Number.isFinite(i.management_iftype))info.push(E('span',{},'管理接口类型：'+(i.management_iftype===53?'逻辑接口':i.management_iftype===6?'以太网接口':'ifType '+i.management_iftype)+'；不代表专用管理物理口'));
  if(arr(i.physical_summary).length)info.push(E('span',{},'物理接口：'+arr(i.physical_summary).map(text).join(' / ')));
  if(arr(i.physical_ports).length)info.push(E('span',{},'物理承载：'+arr(i.physical_ports).map(text).join(' / ')));
  if(arr(i.aliases).length)info.push(E('span',{},'逻辑接口：'+arr(i.aliases).map(text).join(' / ')));
  if(i.manual_camera)info.push(E('span',{},'类型：摄像头 · 手动标记'));
  else if(i.device_type_label)info.push(E('span',{},'类型：'+text(i.device_type_label)+' · '+text(i.device_type_evidence)));
  if(arr(i.switch_vlans).length)info.push(E('span',{},'Web MAC 表 VLAN：'+arr(i.switch_vlans).map(String).join(' / ')));
  if(i.vlan_evidence)info.push(E('span',{},'VLAN 依据：'+text(i.vlan_evidence)));
  for(const [key,label]of [['sampled_at','节点采样'],['association_at','关联采样'],['operator_at','地址归属采样']])if(Number.isFinite(i[key]))info.push(E('span',{},label+'：'+new Date(i[key]*1000).toLocaleString()));
  if(i.activity_scope)info.push(E('span',{},text(i.activity_scope)));
  if(i.role_evidence)info.push(E('span',{},'角色：'+text(i.role_evidence)));
  if(i.mac)info.push(E('span',{},'MAC：'+text(i.mac)));
  if(arr(i.addresses).length)info.push(E('span',{},'地址：'+arr(i.addresses).map(text).join(' / ')));
  for(const [key,label]of [['ports','VLAN 成员接口'],['untagged_ports','无标签接口'],['default_candidates','当前默认路由候选（非实际出口）']])if(arr(i[key]).length)info.push(E('span',{},label+'：'+arr(i[key]).map(text).join(' / ')));
  if(arr(i.management_interfaces).length)info.push(E('span',{},'管理地址邻居接口：'+arr(i.management_interfaces).map(text).join(' / ')));
  if(arr(i.sources).length)info.push(E('span',{},'来源：'+arr(i.sources).map(text).join(' / ')));
  for(const [key,label]of [['model','型号'],['local_port','本机接口'],['remote_port','LLDP 远端端口'],['description','邻居描述'],['chassis_label','所属交换机'],['local_interface','对应本机接口'],['device_kind','内核类型'],['nic_driver','网卡驱动'],['operator','地址归属参考'],['operator_source','地址归属来源'],['management_interface','管理地址绑定接口'],['management_ifindex','管理接口 ifIndex'],['driver','Docker 驱动'],['attachment','Docker 接入位置']])if(text(i[key]))info.push(E('span',{},label+'：'+text(i[key])));
  for(const [key,label]of [['rx_rate','接口接收 B/s'],['tx_rate','接口发送 B/s'],['rate_interval','速率采样间隔 秒'],['activity_scope','速率口径'],['speed_mbps','接口速率 Mbps'],['rx_bytes','累计接收字节'],['tx_bytes','累计发送字节'],['switch_candidates','交换机候选数'],['pvid','端口 PVID']])if(Number.isFinite(i[key]))info.push(E('span',{},label+'：'+i[key]));
  if(Number.isFinite(i.vlan))info.push(E('span',{},'VLAN：'+i.vlan));
  this.detail.replaceChildren(...info);
 }
});
