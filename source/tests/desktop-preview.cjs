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
 assert.ok(zoom>=.8,'node labels remain readable at '+width);
 assert.deepEqual(layout.extraEdges,baseline.layout.extraEdges);
 const relationships=l=>l.nodes.map(n=>[n.id,n.parent,n.link,n.edgeHidden]).sort();
 assert.deepEqual(relationships(layout),relationships(baseline.layout),'preserves displayed relationships at '+width);
 for(const [i,a] of layout.nodes.entries())for(const b of layout.nodes.slice(i+1)){
  assert.ok(Math.abs(a.x-b.x)>=128||Math.abs(a.y-b.y)>=82,'cards do not overlap at '+width);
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
  {id:'nic0',kind:'host_port',label:'nic0',parent:'pve:if:vmbr0'},
  {id:'eth0',kind:'port',device:'eth0',parent:'vm',info:{pve_local:true,pve_net:'net0',pve_bridge:'vmbr0',pve_vlan:3}},
  {id:'eth1',kind:'port',device:'eth1',parent:'vm',info:{pve_local:true,pve_net:'net1',pve_bridge:'vmbr0'}},
  {id:'lan',kind:'interface',device:'br-lan',parent:'vm',logical:['lan'],info:{pve_local:true,carrier_devices:['eth0']}},
  {id:'shared',kind:'bridge',device:'br-shared',parent:'vm',logical:['shared'],info:{pve_local:true,carrier_devices:['eth0','eth1']}}
 ],
 attachment_edges:[{from:'pve:if:vmbr0',to:'eth0'}]
});
const rows=project.pveNicLinks(pve);
assert.equal(rows[0].observed,true);
assert.deepEqual(rows[0].ports.map(n=>n.id),['nic0']);
assert.equal(rows[1].observed,false);
for(const logical of [true,false]){
 const nodes=new Map(project.projectNodes(pve,logical).map(n=>[n.id,n]));
 assert.equal(nodes.get('eth0').parent,'pve:if:vmbr0');
 assert.equal(nodes.get('lan').parent,'eth0');
 assert.equal(nodes.get('eth1').parent,'vm');
 assert.equal(nodes.get('shared').parent,'vm');
 assert.equal(nodes.get('eth0').info.pve_path,'vmbr0 / net0 · PVE VLAN 3 → eth0');
}
assert.equal(pve.find(n=>n.id==='eth0').parent,'vm');
console.log('PASS: only observed PVE NICs join the bridge branch; shared guest interfaces keep their parent');
pve[0].info.management_device='admin0';
pve[0].info.reader_address='192.0.2.40';
pve.push({id:'pve:if:admin0',parent:'router',kind:'host_interface',info:{addresses:['192.0.2.40/24']}});
assert.ok(!project.projectNodes(pve,true).some(n=>n.id==='pve:if:admin0'));
pve.push({id:'pve:if:admin0.7',parent:'pve:if:admin0',kind:'host_vlan',info:{}});
assert.ok(project.projectNodes(pve,true).some(n=>n.id==='pve:if:admin0'),'keep a management interface that carries a topology branch');
