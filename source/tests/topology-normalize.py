"""Actual Lua normalizer and target-preparation fixtures, no network/devices used.
python3 tests/topology-normalize.py /path/to/lua /path/to/dkjson.lua
"""
import json,pathlib,subprocess,sys,tempfile
base=pathlib.Path(__file__).resolve().parents[1]
lua=pathlib.Path(sys.argv[1]).resolve();lib=pathlib.Path(sys.argv[2]).resolve()
with tempfile.TemporaryDirectory() as tmp:
 p=pathlib.Path(tmp)
 code=(base/'root/usr/libexec/tgeek-topology-normalize.lua').read_text().replace('/usr/share/tgeek-panel/',str(base/'root/usr/share/tgeek-panel')+'/')
 (p/'normalizer.lua').write_text(code)
 shim="local d=dofile("+json.dumps(str(lib))+");package.preload['luci.jsonc']=function()return {parse=function(s)return d.decode(s)end,stringify=function(v)return d.encode(v)end}end;arg={[1]="+json.dumps(str(p))+"};dofile("+json.dumps(str(p/'normalizer.lua'))+")"
 def run():
  r=subprocess.run([str(lua),'-e',shim],text=True,capture_output=True);assert r.returncode==0,r.stderr;return json.loads(r.stdout),r.stdout
 (p/'network').write_text('{"interface":[]}');(p/'links').write_text('[]');(p/'neighbors').write_text('[null,{"state":null},{"state":[null]}]')
 job=p/'switch-0';job.mkdir();(job/'meta').write_text('{"address":"192.0.2.10","label":"test"}')
 (job/'system').write_text('.1.3.6.1.2.1.1.5.0 = STRING: "switch"\n')
 (job/'interfaces').write_text('.1.3.6.1.2.1.2.2.1.2.7 = STRING: "port7"\n.1.3.6.1.2.1.2.2.1.8.7 = INTEGER: 1\n')
 result,raw=run();assert result['status']=='ok' and result['capabilities']['remote_snmp'];assert result['partial'];assert any(n['id']=='switch:192.0.2.10:port:7'for n in result['nodes'])
 (job/'system.status').write_text('1');(job/'interfaces.status').write_text('124');result,_=run();assert not result['capabilities']['remote_snmp'];assert result['counts']['readable_switches']==0
 (p/'docker-0').write_text(json.dumps([{'Id':'abc123','Name':'bridge-net','Driver':'bridge','Labels':{'secret':'NEVER_RETURN_ME'},'Containers':{'def456':{'Name':'service','IPv4Address':'172.18.0.2/16','Env':['SECRET=NEVER_RETURN_ME']}}}]))
 result,raw=run();assert result['counts']['docker_networks']==1;assert 'NEVER_RETURN_ME'not in raw and 'Labels'not in raw and 'Env'not in raw
 (p/'network.status').write_text('1');(p/'links.status').write_text('1');result,_=run();assert result['status']=='unavailable'
 # Run target preparer with only its own fixed paths redirected into a temp dir.
 config=p/'switches.json';config.write_text(json.dumps([{'address':'192.0.2.10','community':'SECRET_NEVER_RETURN','label':'core'},{'address':'1.2.3.4;touch /tmp/no','community':'bad'},{'address':'192.0.2.11','community':'bad\ndefCommunity injected'}]))
 prep=(base/'root/usr/libexec/tgeek-topology-switches.lua').read_text().replace("not dir:match('^/var/run/tgeek%-topology/work%.[%w]+$')","dir~="+json.dumps(str(p))).replace('/etc/tgeek-panel/switches.json',str(config))
 (p/'prep.lua').write_text(prep);r=subprocess.run([str(lua),'-e',shim.replace('normalizer.lua','prep.lua')],capture_output=True,text=True);assert r.returncode==0,r.stderr
 assert 'SECRET_NEVER_RETURN' in (job/'snmp.conf').read_text();assert not (p/'switch-1').exists();assert 'SECRET_NEVER_RETURN'not in (job/'meta').read_text();assert 'SECRET_NEVER_RETURN'not in r.stdout
 print('PASS: actual normalizer, missing optional sources, nulls, failed/timeout command downgrade, private target preparation and credential/config injection rejection')
 # Execute the actual shell worker with only PATH/private temp paths redirected.
 # The fake CLI makes NO SNMP network requests.
 (job/'target').write_text('192.0.2.10')
 binary=p/'bin';binary.mkdir()
 (binary/'snmpwalk').write_text('''#!/bin/sh
printf '%s\\n' "$*" >> "$SNMPCONFPATH/argv.log"
test -r "$SNMPCONFPATH/snmp.conf" || exit 1
printf '.1.3.6.1.2.1.1.5.0 = STRING: "fixture"\\n'
''');(binary/'snmpwalk').chmod(0o755)
 worker=(base/'root/usr/libexec/tgeek-topology-snmp').read_text().replace('/var/run/tgeek-topology/work.*/switch-[0-3]',str(p)+'/switch-[0-3]').replace('export PATH=/usr/sbin:/usr/bin:/sbin:/bin LC_ALL=C','export PATH='+str(binary)+':/usr/bin:/bin LC_ALL=C')
 (p/'worker.sh').write_text(worker)
 r=subprocess.run(['sh',str(p/'worker.sh'),str(job)],capture_output=True,text=True);assert r.returncode==0,r.stderr
 args=(job/'argv.log').read_text();assert len(args.splitlines())==9;assert '-c 'not in args and 'SECRET_NEVER_RETURN'not in args;assert not (job/'snmp.conf').exists();assert (job/'system.status').read_text().strip()=='0'
 print('PASS: actual worker falls back to snmpwalk, fixed nine read-only subtrees, credentials absent from argv and private temporary config removed (CLI simulated)')
