"""Run actual readers against synthetic PVE files and bounded fake commands.
No systemd, network, VM or real host setting is changed.
"""
import importlib.util,json,pathlib,subprocess,sys,tempfile,types

root=pathlib.Path(__file__).resolve().parents[1]
def load(name,path):
 spec=importlib.util.spec_from_file_location(name,path);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m
network=load('network_fixture',root/'tgeek-pve-network.py')
with tempfile.TemporaryDirectory()as tmp:
 p=pathlib.Path(tmp);net=p/'net';net.mkdir()
 for name in ['fabric','carrier','tap301i0']:
  (net/name).mkdir();(net/name/'operstate').write_text('up\n');(net/name/'address').write_text('02:00:00:00:00:01\n')
 (net/'fabric'/'bridge').mkdir();(net/'fabric'/'brif').mkdir();(net/'fabric'/'brif'/'tap301i0').touch()
 (net/'carrier'/'device').mkdir();(net/'carrier'/'master').symlink_to('../fabric')
 config=p/'topology.json';config.write_text(json.dumps({'at':1000,'guests':[{'vmid':301,'name':'fixture','nics':[{'net':'net0','mac':'02:00:00:00:00:31','bridge':'fabric','vlan':23}]}]}))
 command=network.command_json
 def denied(args,diagnostics=None,key=None):
  if diagnostics is not None:diagnostics[key]={'status':'netlink_denied','code':1}
  return None
 network.command_json=denied
 data=network.topology(net,config,now=1001)
 assert data['available']and data['network_partial']and not data['partial']and data['link_source']=='sysfs'
 assert data['guests'][0]['nics'][0]['attached']and data['guests'][0]['nics'][0]['vlan']==23
 carrier=next(i for i in data['interfaces']if i['name']=='carrier');assert carrier['master']=='fabric'and carrier['physical']
 assert all(not i['addresses']for i in data['interfaces']),'fallback must not invent IP addresses'
 assert not any('vlan'in i for i in data['interfaces']),'guest configured tag is not a sysfs-observed host VLAN'
 network.command_json=command
 fake=p/'fake';fake.write_text('#!/usr/bin/env python3\nimport sys\nsys.stderr.write("Cannot open netlink socket: Operation not permitted; NEVER_RETURN_SECRET")\nsys.exit(1)\n');fake.chmod(0o755)
 diag={};assert network.command_json([str(fake)],diag,'links')is None
 assert diag['links']['status']=='netlink_denied'and 'NEVER_RETURN_SECRET'not in json.dumps(diag)
 assert network.command_json(['/nonexistent/tgeek-optional'],diag,'missing')is None and diag['missing']['status']=='missing_command'
 fake.write_text('#!/usr/bin/env python3\nprint("{}")\n');assert network.command_json([str(fake)],diag,'invalid')is None and diag['invalid']['status']=='invalid_json'
 fake.write_text('#!/usr/bin/env python3\nprint(" "*262145)\n');assert network.command_json([str(fake)],diag,'limit')is None and diag['limit']['status']=='output_limit'

installer=(root/'install.sh').read_text();unit=installer.split('cat > "$UNIT" <<\'EOF\'\n',1)[1].split('\nEOF',1)[0]
settings=dict(line.split('=',1)for line in unit.splitlines()if '='in line)
assert 'AF_NETLINK'in settings['RestrictAddressFamilies'].split()
assert settings['User']=='nobody'and settings['CapabilityBoundingSet']==''and settings['NoNewPrivileges']=='true'and settings['ProtectSystem']=='strict'
assert 'PrivateNetwork'not in settings,'the topology reader must see the existing host network'

exporter=load('exporter_fixture',root/'tgeek-pve-exporter.py')
def fail():raise RuntimeError('NEVER_RETURN_SECRET')
exporter.network_topology=types.SimpleNamespace(topology=fail)
assert exporter.collect_network_topology()=={'available':False,'reason_code':'collector_failed'}
exporter.network_topology=types.SimpleNamespace(topology=lambda:{'available':True,'oversized':'x'*180001})
assert exporter.collect_network_topology()['reason_code']=='metadata_limit'
exporter.network_topology=types.SimpleNamespace(topology=fail)
exporter.kernel_temperatures=lambda:'';exporter.network_ports=lambda:[];exporter.mapped_vm_links=lambda:[];exporter.cpu_metrics=lambda:{'usage':12};exporter.structured_temperatures=lambda:{'package':42}
data=json.loads(exporter.payload());assert data['cpu']['usage']==12 and data['temperatures']['package']==42 and data['topology']['reason_code']=='collector_failed'
assert 'NEVER_RETURN_SECRET'not in json.dumps(data)
print('PASS: sysfs fallback preserves current bridge/VM attachment under denied Netlink; no guessed IP/VLAN; bounded failure codes, no raw errors, minimal service families and optional failure preserves metrics; synthetic files only')
