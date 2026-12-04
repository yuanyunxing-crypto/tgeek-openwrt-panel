"""Actual host metadata parser with fake PVE files/sysfs. No host/network mutations."""
import importlib.util,json,pathlib,sys,tempfile
module=pathlib.Path(sys.argv[1]).resolve();spec=importlib.util.spec_from_file_location('network_fixture',module);network=importlib.util.module_from_spec(spec);spec.loader.exec_module(network)
with tempfile.TemporaryDirectory()as tmp:
 p=pathlib.Path(tmp);q=p/'qemu';q.mkdir();l=p/'lxc';l.mkdir();sysnet=p/'net';sysnet.mkdir()
 (q/'101.conf').write_text('name: router\nsmbios1: uuid=12345678-1234-1234-1234-123456789abc\nnet0: virtio=02:00:00:00:00:01,bridge=fabricA,tag=23\nnet1: virtio=02:00:00:00:00:02,bridge=fabricB,trunks=13;17;23\nargs: NEVER_RETURN_SECRET\ncipassword: NEVER_RETURN_SECRET\n')
 (l/'202.conf').write_text('hostname: service\nnet0: name=eth0,bridge=fabricA,hwaddr=02:00:00:00:00:20,type=veth\npassword: NEVER_RETURN_SECRET\n')
 snapshot=network.config_snapshot(q,l,now=1000)
 assert len(snapshot['guests'])==2 and 'NEVER_RETURN_SECRET'not in json.dumps(snapshot)
 assert snapshot['guests'][0]['uuid']=='12345678-1234-1234-1234-123456789abc'
 config=p/'topology.json';config.write_text(json.dumps(snapshot))
 for name,members in [('fabricA',['hostNIC','tap101i0','veth202i0']),('fabricB',['fwpr101p1'])]:
  d=sysnet/name;(d/'bridge').mkdir(parents=True);(d/'brif').mkdir()
  for m in members:(d/'brif'/m).touch()
 (sysnet/'hostNIC'/'device').mkdir(parents=True)
 links=[{'ifname':'fabricA','ifindex':1,'operstate':'UP','linkinfo':{'info_kind':'bridge'}},{'ifname':'fabricB','ifindex':2,'operstate':'UP','linkinfo':{'info_kind':'bridge'}},{'ifname':'hostNIC','master':1,'operstate':'UP','address':'02:00:00:00:ff:01'},{'ifname':'hostNIC.23','link_index':3,'linkinfo':{'info_kind':'vlan','info_data':{'id':23}}}];links[2]['ifindex']=3
 addr=[{'ifname':'fabricA','addr_info':[{'local':'192.0.2.2','prefixlen':24}]}]
 vlans=[{'ifname':'hostNIC','vlans':[{'vlan':23,'flags':['PVID','Egress Untagged']}]}]
 result=network.topology(sysnet,config,now=1001,links=links,addresses=addr,vlans=vlans)
 assert result['config_fresh']and result['available']
 assert all(n['attached']for g in result['guests']for n in g['nics'])
 assert result['guests'][0]['nics'][0]['vlan']==23
 assert next(i for i in result['interfaces']if i['name']=='hostNIC')['master']=='fabricA'
 assert next(i for i in result['interfaces']if i['name']=='hostNIC.23')['lower']=='hostNIC'
 assert 'NEVER_RETURN_SECRET'not in json.dumps(result)
 stale=network.topology(sysnet,config,now=1200,links=links,addresses=addr,vlans=vlans);assert not stale['config_fresh']and not stale['guests']
 (sysnet/'fabricB'/'brif'/'fwpr101p1').unlink()
 result=network.topology(sysnet,config,now=1002,links=links,addresses=addr,vlans=vlans);assert result['guests'][0]['nics'][1]['attached']is False
 assert network.command_json(['/nonexistent/optional-command'])is None
print('PASS: actual PVE QEMU/LXC parsing, current sysfs bridge and firewall/veth attachments, VLAN/bond-style members, UUID, credential exclusion, stale config and missing command downgrade; no real host or VM changes')
