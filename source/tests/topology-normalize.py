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
 def run(expected_exit=0,mode=None):
  command=shim if mode is None else shim.replace('};dofile(', ',[2]='+json.dumps(mode)+'};dofile(');r=subprocess.run([str(lua),'-e',command],text=True,capture_output=True);assert r.returncode==expected_exit,r.stderr;return json.loads(r.stdout),r.stdout
 (p/'network').write_text('{"interface":[]}');(p/'links').write_text('[]');(p/'neighbors').write_text('[null,{"state":null},{"state":[null]}]')
 job=p/'switch-0';job.mkdir();(job/'meta').write_text('{"address":"192.0.2.10","label":"test"}')
 (job/'system').write_text('.1.3.6.1.2.1.1.5.0 = STRING: "switch"\n')
 (job/'interfaces').write_text('.1.3.6.1.2.1.2.2.1.2.7 = STRING: "port7"\n.1.3.6.1.2.1.2.2.1.8.7 = INTEGER: 1\n')
 preview,_=run(mode='preview');assert preview['collecting'] and not preview['capabilities'].get('remote_snmp')
 result,raw=run();assert result['status']=='ok' and result['capabilities']['remote_snmp'];assert result['partial'];assert any(n['id']=='switch:192.0.2.10:port:7'for n in result['nodes'])
 (job/'system.status').write_text('1');(job/'interfaces.status').write_text('124');result,_=run();assert result['capabilities']['remote_snmp']and result['partial'];assert any(n['id']=='switch:192.0.2.10:port:7'for n in result['nodes']),'a timed-out walk must retain explicitly returned valid rows'
 (job/'system').write_text('');(job/'interfaces').write_text('');result,_=run();assert not result['capabilities']['remote_snmp'];assert result['counts']['readable_switches']==0
 (p/'docker-0').write_text(json.dumps([{'Id':'abc123','Name':'bridge-net','Driver':'bridge','Labels':{'secret':'NEVER_RETURN_ME'},'Containers':{'def456':{'Name':'service','IPv4Address':'172.18.0.2/16','Env':['SECRET=NEVER_RETURN_ME']}}}]))
 result,raw=run();assert result['counts']['docker_networks']==1;assert 'NEVER_RETURN_ME'not in raw and 'Labels'not in raw and 'Env'not in raw
 # Cross-module fixture: non-main PPP route + sysfs counters + opt-in display.
 import time
 now=int(time.time())
 (p/'network').write_text(json.dumps({'interface':[{'interface':'uplink','device':'nicX','l3_device':'pppX','proto':'pppoe','up':True,'ipv4-address':[{'address':'9.9.9.9','mask':32}],'route':[{'target':'0.0.0.0','mask':0,'table':317}]}]}))
 (p/'links').write_text(json.dumps([{'ifname':'nicX','address':'02:00:00:00:00:01','operstate':'UP'},{'ifname':'pppX','operstate':'UP'}]))
 (p/'physical').write_text('nicX\ti226\t1000\t2000\t2500\n')
 (p/'previous').write_text(json.dumps({'sampled_at':now-30,'nodes':[{'id':'if:nicX','info':{'rx_bytes':400,'tx_bytes':800}}]}))
 (p/'operators').write_text(json.dumps({'enabled':False,'addresses':[{'address':'9.9.9.9','holder':'MOCK HOLDER','at':now}]}))
 result,_=run();nic=next(n for n in result['nodes']if n['id']=='if:nicX');wan=next(n for n in result['nodes']if n['id']=='if:pppX');assert 19<=nic['info']['rx_rate']<=20 and wan['info']['role']=='uplink'and wan['info']['physical_ports']==['nicX'];assert 'operator'not in wan['info']
 (p/'operators').write_text(json.dumps({'enabled':True,'addresses':[{'address':'9.9.9.9','holder':'MOCK HOLDER','at':now}]}));result,_=run();wan=next(n for n in result['nodes']if n['id']=='if:pppX');assert wan['info']['operator']=='MOCK HOLDER'
 print('PASS: actual cross-module normalizer for non-main PPP, NIC resolution, two-sample rates, and ownership shown only after opt-in')
 # Current station identity survives missing AP location, independently of FDB.
 (p/'network').write_text(json.dumps({'interface':[{'interface':'inside','device':'office','l3_device':'office','up':True,'ipv4-address':[{'address':'10.99.0.1','mask':24}]}]}))
 (p/'links').write_text(json.dumps([{'ifname':'office','operstate':'UP'}]))
 neighbors=[];stations=[]
 for i in range(96):
  m=f'02:00:00:00:01:{i:02x}';neighbors.append({'dev':'office','dst':f'10.99.0.{i+2}','lladdr':m,'state':['REACHABLE']});stations.append({'mac':m,'wireless':i%2==0,'source':'fixture current association'})
 (p/'neighbors').write_text(json.dumps(neighbors));(p/'wireless-status').write_text('{"configured":4}')
 for i in range(4):
  w=p/f'wireless-{i}';w.mkdir();(w/'sample').write_text(json.dumps({'at':now,'valid':True,'nodes':[],'clients':stations,'source':f'fixture{i}','target':{'address':f'10.99.0.{i+200}','kind':'snmp','state':'readable','reason':'fixture current table'}}))
 result,raw=run();assert result['status']=='ok' and len(raw.encode())<=196608
 assert result['counts']['medium_wireless']==48 and result['counts']['medium_wired']==48 and result['wireless']['valid_sources']==4
 assert all(n['info'].get('medium_ap_pending')for n in result['nodes']if n['kind']=='client'and n['info']['connection_medium']=='wireless')
 assert any(isinstance(n['info'],dict)and n['info'].get('medium_group')for n in result['nodes'])
 # A failed/old station table does not turn its missing clients into wired ones.
 for i in range(4):
  (p/f'wireless-{i}'/'sample').write_text(json.dumps({'at':now-120,'valid':True,'clients':stations}))
 result,_=run();assert result['counts']['medium_unknown']==96 and result['counts']['medium_wireless']==0 and result['counts']['medium_wired']==0
 print('PASS: actual complete normalizer, 96 current terminals/four sources within output budget, AP-unlocated wireless grouping, explicit wired identity and expired-source downgrade')
 (p/'network.status').write_text('1');(p/'links.status').write_text('1');result,_=run(expected_exit=1);assert result['status']=='unavailable'
 # Run target preparer with only its own fixed paths redirected into a temp dir.
 config=p/'switches.json';config.write_text(json.dumps([{'address':'192.0.2.10','community':'SECRET_NEVER_RETURN','label':'core'},{'address':'1.2.3.4;touch /tmp/no','community':'bad'},{'address':'192.0.2.11','community':'bad\ndefCommunity injected'}]))
 switch_config=(base/'root/usr/share/tgeek-panel/switch-config.lua').read_text().replace('/etc/tgeek-panel/switches.json',str(config))
 (p/'switch-config.lua').write_text(switch_config)
 prep=(base/'root/usr/libexec/tgeek-topology-switches.lua').read_text().replace("not dir:match('^/var/run/tgeek%-topology/work%.[%w]+$')","dir~="+json.dumps(str(p))).replace('/usr/share/tgeek-panel/switch-config.lua',str(p/'switch-config.lua'))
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
 args=(job/'argv.log').read_text();assert len(args.splitlines())==10;assert '.1.3.6.1.2.1.17.1.4.1.2'in args;assert '-c 'not in args and 'SECRET_NEVER_RETURN'not in args;assert not (job/'snmp.conf').exists();assert (job/'system.status').read_text().strip()=='0'
 print('PASS: actual worker falls back to snmpwalk, nine fixed read-only subtrees plus missing bridge-map retry, credentials absent from argv and private temporary config removed (CLI simulated)')
