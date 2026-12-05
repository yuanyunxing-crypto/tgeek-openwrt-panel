const fs=require('fs'),assert=require('assert/strict');
const current=fs.readFileSync(__dirname+'/../root/www/luci-static/resources/tgeek/topology.js','utf8');
const previous=fs.readFileSync(__dirname+'/fixtures/topology-1.9.2.js','utf8');
const read=s=>new Function(s.slice(0,s.indexOf('return baseclass.extend'))+'return {normalizeNodes,adaptiveLayout};')();
const now=read(current),old=read(previous);
const input=now.normalizeNodes(require('./fixtures/topology-desktop.js'));
const snapshot=JSON.stringify(input),order=new Map(input.map((n,i)=>[n.id,i]));
const columns=l=>new Set(l.nodes.filter(n=>n.kind==='client').map(n=>n.x)).size;
for(const [width,height]of [[360,400],[390,600],[768,680],[950,450],[1380,660],[1920,760],[3440,1100]]){
 const actual=now.adaptiveLayout(input,'',false,order,width,height,false,true);
 const baseline=old.adaptiveLayout(input,'',false,order,width,height,false,true);
 const {layout,zoom}=actual;
 assert.ok(layout.width*zoom<=width-21.9,'drawing fits its viewport at '+width);
 assert.equal(zoom,1,'card scale remains fixed at '+width);
 assert.deepEqual(layout.extraEdges,baseline.layout.extraEdges);
 const relationships=l=>l.nodes.map(n=>[n.id,n.parent,n.link,n.edgeHidden]).sort();
 assert.deepEqual(relationships(layout),relationships(baseline.layout),'preserves displayed relationships at '+width);
 for(const [i,a] of layout.nodes.entries())for(const b of layout.nodes.slice(i+1)){
  assert.ok(Math.abs(a.x-b.x)>=112||Math.abs(a.y-b.y)>=68,'cards do not overlap at '+width);
 }
 if(width===390){
  assert.ok(columns(layout)>columns(baseline.layout),'mobile puts some sibling terminals side by side');
  assert.ok(layout.height*zoom<baseline.layout.height*baseline.zoom*.8,'mobile reduces vertical scrolling');
 }
 if(width>=1380)assert.ok(columns(layout)>columns(baseline.layout),'wide views let dense groups use more columns');
}
assert.equal(JSON.stringify(input),snapshot);
console.log('PASS: uneven branches, seven viewport widths, readable scale, no card overlap and unchanged displayed relationships');

const project=new Function(current.slice(0,current.indexOf('return baseclass.extend'))+'return {projectNodes,pveNicLinks};')();
const pve=now.normalizeNodes({
 nodes:[
  {id:'router',kind:'hypervisor',info:{openwrt_node:'vm'}},
  {id:'vm',kind:'vm_router',parent:'router',info:{vmid:101}},
  {id:'pve:if:vmbr0',kind:'host_bridge',parent:'router',info:{members:['nic0']}},
  {id:'ubuntu',kind:'vm',parent:'pve:if:vmbr0',info:{pve_vm:true}},
  {id:'ubuntu:net0',kind:'vm_nic',parent:'ubuntu',info:{bridge:'vmbr0'}},
  {id:'windows',kind:'vm',parent:'pve:if:vmbr0',info:{pve_vm:true}},
  {id:'wan7',kind:'interface',device:'eth7',parent:'vm',logical:['wan7'],state:'down',info:{pve_local:true}},
  {id:'nikki',kind:'tunnel',parent:'eth0'},
  {id:'nic0',kind:'host_port',label:'nic0',parent:'pve:if:vmbr0'},
  {id:'eth0',kind:'port',device:'eth0',parent:'vm',info:{pve_local:true,pve_net:'net0',pve_bridge:'vmbr0',pve_vlan:3}},
  {id:'eth1',kind:'port',device:'eth1',parent:'vm',info:{pve_local:true,pve_net:'net1',pve_bridge:'vmbr0'}},
  {id:'lan',kind:'interface',device:'br-lan',parent:'vm',logical:['lan'],info:{pve_local:true,carrier_devices:['eth0']}},
  {id:'wan',kind:'interface',device:'pppoe-wan',parent:'eth1',logical:['wan'],info:{pve_local:true,role:'uplink',carrier_devices:['eth1']}},
  {id:'switch',kind:'switch',parent:'eth0'},
  {id:'wireless',kind:'wifi',parent:'switch'},
  {id:'phone',kind:'client',parent:'wireless',link:'wireless',info:{ap_association:true}},
  {id:'wired',kind:'client',parent:'switch'},
  {id:'docker:network',kind:'docker_network',parent:'lan',info:{driver:'macvlan'}},
  {id:'docker:container',kind:'container',parent:'docker:network'},
  {id:'shared',kind:'bridge',device:'br-shared',parent:'vm',logical:['shared'],info:{pve_local:true,carrier_devices:['eth0','eth1']}}
 ],
 attachment_edges:[{from:'pve:if:vmbr0',to:'eth0'}]
});
const rows=project.pveNicLinks(pve);
assert.equal(rows[0].observed,true);
assert.deepEqual(rows[0].ports.map(n=>n.id),['nic0']);
assert.equal(rows[1].observed,false);
const logical=new Map(project.projectNodes(pve,true).map(n=>[n.id,n]));
for(const peer of ['lan','view:wan-group','view:docker','nikki','shared'])assert.equal(logical.get(peer).parent,'vm');
assert.ok(logical.has('eth0')&&logical.has('eth1'),'shared carrier cards remain visible');
assert.equal(logical.get('lan').info.pve_mappings[0].label,'vmbr0 / net0 · PVE VLAN 3 → eth0');
assert.equal(logical.get('wan').info.pve_mappings[0].observed,false);
assert.equal(logical.get('wan').info.pve_mappings[0].net,'net1');
assert.equal(logical.get('shared').info.pve_mappings.length,2,'multi-carrier interface keeps both mappings');
assert.equal(logical.get('switch').parent,'eth0','shared carrier retains downstream without claiming LAN');
assert.equal(logical.get('wireless').parent,'switch');
assert.equal(logical.get('phone').parent,'wireless');
assert.equal(logical.get('wired').parent,'switch');
for(const peer of ['ubuntu','windows','vm'])assert.equal(logical.get(peer).parent,'router');
assert.deepEqual(logical.get('ubuntu').info.vm_bridges,['vmbr0']);
assert.equal(logical.get('ubuntu:net0').parent,'ubuntu');
assert.equal(logical.get('wan').parent,'view:wan-group');
assert.equal(logical.get('wan7').parent,'view:wan-group');
assert.equal(logical.get('wan7').state,'down');
assert.deepEqual(logical.get('view:internet').info.wan_sources,['wan7','wan']);
assert.equal(logical.get('docker:container').parent,'docker:network');
assert.equal(logical.get('docker:network').parent,'view:docker');
const physical=new Map(project.projectNodes(pve,false).map(n=>[n.id,n]));
assert.equal(physical.get('eth0').parent,'pve:if:vmbr0');
assert.equal(physical.get('lan').parent,'eth0');
assert.equal(physical.get('eth1').parent,'vm');
assert.equal(physical.get('shared').parent,'vm');
const single=pve.filter(n=>n.id!=='shared');
const projected=new Map(project.projectNodes(single,true).map(n=>[n.id,n]));
assert.equal(projected.get('switch').parent,'lan','uniquely mapped LAN inherits the switch and its subtree');
assert.ok(!projected.has('eth0')&&!projected.has('eth1'));
const vmOrder=new Map(single.map((n,i)=>[n.id,i]));
const vmLayout=now.adaptiveLayout(single,'',false,vmOrder,1380,660,false,true).layout;
assert.ok(vmLayout.map.get('lan').y>vmLayout.map.get('view:wan-group').y);
assert.equal(vmLayout.map.get('lan').parent,'vm');
assert.equal(vmLayout.map.get('view:wan-group').y,vmLayout.map.get('view:docker').y);
assert.ok(vmLayout.map.get('view:internet').y>vmLayout.map.get('wan7').y);
assert.deepEqual(vmLayout.extraEdges.filter(e=>e.to==='view:internet').map(e=>e.from).sort(),['wan','wan7']);
assert.equal(physical.get('ubuntu').parent,'pve:if:vmbr0');
const dense=single.concat(Array.from({length:18},(_,i)=>({
 id:'lan-client-'+i,parent:'lan',kind:'client',label:'LAN client '+i,info:{}
})));
const denseOrder=new Map(dense.map((n,i)=>[n.id,i]));
const denseLayout=now.adaptiveLayout(dense,'',false,denseOrder,1380,660,false,true).layout;
const clients=denseLayout.nodes.filter(n=>n.id.startsWith('lan-client-'));
assert.ok(new Set(clients.map(n=>n.x)).size>=5,'busy LAN fits at least five terminal columns at desktop width');
assert.ok(clients.every(n=>n.parent==='lan'&&n.y>denseLayout.map.get('lan').y));
const wideLayout=now.adaptiveLayout(dense,'',false,denseOrder,2048,840,false,true);
assert.equal(wideLayout.zoom,1);
assert.equal(wideLayout.layout.map.get('lan').parent,'vm');
assert.equal(wideLayout.layout.map.get('lan').y,wideLayout.layout.map.get('view:wan-group').y,'wide LAN starts alongside WAN');
assert.ok(wideLayout.layout.height<denseLayout.height,'wide view reduces the vertical stack');
assert.ok(new Set(wideLayout.layout.nodes.filter(n=>n.id.startsWith('lan-client-')).map(n=>n.x)).size>=8);
assert.ok(wideLayout.layout.width>1800&&wideLayout.layout.width<=2026,'wide view uses the available horizontal space');
const preview=new Function(current.slice(0,current.indexOf('return baseclass.extend'))+'return previewLayout;')();
const normal=preview(dense,'',false,denseOrder,1480,620,false,true,2112,1000);
const full=preview(dense,'',false,denseOrder,2048,840,false,true,2112,1000,true);
assert.ok(normal.zoom<.85&&normal.layout.width*normal.zoom<=1458);
assert.equal(full.zoom,1);
assert.deepEqual(normal.layout.nodes.map(n=>[n.id,n.parent,n.x,n.y]),
 full.layout.nodes.map(n=>[n.id,n.parent,n.x,n.y]),'desktop preview scales the full arrangement without reflow');
const narrow=preview(dense,'',false,denseOrder,390,400,false,true,390,700);
assert.ok(narrow.layout.width*narrow.zoom<=368);
assert.equal(narrow.layout.map.get('lan').parent,'vm');
const switched=dense.filter(n=>!n.id.startsWith('lan-client-')).concat(
 Array.from({length:24},(_,i)=>({id:'sw-terminal-'+i,parent:'switch',kind:'client',info:{}})),
 Array.from({length:4},(_,i)=>({id:'pve:if:fwbr'+i,parent:'router',kind:'host_bridge',info:{}}))
);
const swOrder=new Map(switched.map((n,i)=>[n.id,i]));
const stacked=now.adaptiveLayout(switched,'',false,swOrder,1920,840,false,true,true);
const regular=now.adaptiveLayout(switched,'',false,swOrder,1920,840,false,true);
const maxColumns=l=>{
 const rows=new Map();
 for(const n of l.nodes.filter(n=>n.id.startsWith('sw-terminal-')))rows.set(n.y,(rows.get(n.y)||0)+1);
 return Math.max(...rows.values());
};
assert.equal(stacked.zoom,1);
assert.equal(stacked.layout.map.get('vm').parent,'router');
assert.ok(stacked.layout.map.get('vm').y>stacked.layout.map.get('ubuntu:net0').y);
assert.equal(stacked.layout.map.get('switch').parent,'lan');
assert.ok(maxColumns(stacked.layout)>maxColumns(regular.layout),'the switch gets more terminals per row in fullscreen');
const midFull=now.adaptiveLayout(switched,'',false,swOrder,1364,840,false,true,true);
assert.ok(maxColumns(midFull.layout)>=8,'WAN and Docker must not squeeze the LAN at a medium fullscreen width');
assert.ok(stacked.layout.height<regular.layout.height);
const guestBridge=single.map(n=>n.id==='eth0'?{...n,parent:'lan'}:n);
const bridged=new Map(project.projectNodes(guestBridge,true).map(n=>[n.id,n]));
assert.equal(bridged.get('lan').parent,'vm');
assert.equal(bridged.get('switch').parent,'lan');
assert.ok(!bridged.has('eth0'));
assert.equal(pve.find(n=>n.id==='switch').parent,'eth0');
console.log('PASS: PVE interfaces share a VM layer, uniquely mapped LAN keeps its downstream, WAN leads to the Internet, and Docker stays separate');
pve[0].info.management_device='admin0';
pve[0].info.reader_address='192.0.2.40';
pve.push({id:'pve:if:admin0',parent:'router',kind:'host_interface',info:{addresses:['192.0.2.40/24']}});
assert.ok(!project.projectNodes(pve,true).some(n=>n.id==='pve:if:admin0'));
pve.push({id:'pve:if:admin0.7',parent:'pve:if:admin0',kind:'host_vlan',info:{}});
assert.ok(project.projectNodes(pve,true).some(n=>n.id==='pve:if:admin0'),'keep a management interface that carries a topology branch');

const bare=now.normalizeNodes({nodes:[
 {id:'router',kind:'router'},
 {id:'lan0',parent:'router',kind:'interface',device:'eth0',logical:['lan'],info:{role:'access'}},
 {id:'wan0',parent:'router',kind:'interface',device:'eth1',logical:['wan'],info:{role:'uplink'}},
 {id:'tun0',parent:'router',kind:'tunnel'},
 {id:'local-bridge',parent:'router',kind:'bridge'},
 {id:'lan-group',parent:'lan0',kind:'group'},
 ...Array.from({length:18},(_,i)=>({id:'client-'+i,parent:'lan-group',kind:'client'})),
 ...Array.from({length:4},(_,i)=>({id:'docker-net-'+i,parent:'router',kind:'docker_network'})),
 {id:'container',parent:'docker-net-0',kind:'container'}
]});
const bareOrder=new Map(bare.map((n,i)=>[n.id,i]));
const bareWide=preview(bare,'',false,bareOrder,1510,800,false,true,1920,1000).layout;
for(const id of ['wan0','view:docker','tun0']) {
 assert.equal(bareWide.map.get(id).y,bareWide.map.get('lan0').y);
 assert.equal(bareWide.map.get(id).parent,'router');
}
assert.equal(bareWide.map.get('client-0').parent,'lan-group');
assert.equal(bareWide.map.get('container').parent,'docker-net-0');

const bareFull=preview(bare,'',false,bareOrder,1856,840,false,true,1920,1000,true);
assert.equal(bareFull.zoom,1);
assert.deepEqual(bareWide.nodes.map(n=>[n.id,n.parent,n.x,n.y]),bareFull.layout.nodes.map(n=>[n.id,n.parent,n.x,n.y]));
