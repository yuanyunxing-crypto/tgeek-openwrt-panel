"""Run the actual normalizer with temporary snapshots and a harmless fake ip binary.
Usage: python3 tests/normalize.py /path/to/lua /path/to/dkjson.lua
The JSON shim is test-only; installed code always uses luci.jsonc.
"""
import json, os, pathlib, subprocess, sys, tempfile
base=pathlib.Path(__file__).resolve().parents[1]
lua=pathlib.Path(sys.argv[1]).resolve();json_lib=pathlib.Path(sys.argv[2]).resolve()
with tempfile.TemporaryDirectory() as tmp:
 p=pathlib.Path(tmp)
 (p/'network').write_text(json.dumps({'interface':[
  {'interface':'local_custom','l3_device':'br-site','up':True,'proto':'static','ipv4-address':[{'address':'192.0.2.1','mask':24}]},
  {'interface':'fiber_custom','l3_device':'ppp-custom','up':True,'proto':'pppoe','ipv4-address':[{'address':'100.64.12.3','mask':32}]}]}))
 (p/'links').write_text('[]')
 (p/'routes4').write_text('default dev ppp-custom\n');(p/'routes6').write_text('')
 for f in (4,6): (p/f'rules{f}').write_text('0: from all lookup local\n32766: from all lookup main\n')
 (p/'forward4').write_text('1');(p/'forward6').write_text('0')
 (p/'conntrack').write_text('ipv4 2 tcp 6 100 ESTABLISHED src=192.0.2.8 dst=203.0.113.9 sport=50000 dport=443 src=203.0.113.9 dst=100.64.12.3 sport=443 dport=50000 mark=0\n')
 (p/'proxy').write_text(json.dumps({'api_secret':'NEVER_RETURN_ME','connections':[]}))
 (p/'proxy_status').write_text('available')
 (p/'bin').mkdir();(p/'bin/ip').write_text('#!/bin/sh\nprintf "%s\\n" "203.0.113.9 dev ppp-custom src 192.0.2.8"\n');(p/'bin/ip').chmod(0o755)
 normalizer=(base/'root/usr/libexec/tgeek-egress-normalize.lua').read_text().replace("'/usr/share/tgeek-egress/model.lua'",json.dumps(str(base/'root/usr/share/tgeek-egress/model.lua')))
 (p/'normalize.lua').write_text(normalizer)
 shim="local d=dofile("+json.dumps(str(json_lib))+"); package.preload['luci.jsonc']=function() return {parse=function(s)return d.decode(s) end,stringify=function(v)return d.encode(v) end} end; arg={[1]="+json.dumps(str(p))+"};dofile("+json.dumps(str(p/'normalize.lua'))+")"
 env={**os.environ,'PATH':str(p/'bin')+os.pathsep+os.environ['PATH']}
 r=subprocess.run([str(lua),'-e',shim],capture_output=True,text=True,env=env,check=False)
 assert r.returncode==0,r.stderr
 result=json.loads(r.stdout)
 assert result['status']=='ok'
 assert result['connections'][0]['status']=='inferred'
 assert result['connections'][0]['exit_device']=='ppp-custom'
 assert result['collection']['route_queries']==1
 assert 'NEVER_RETURN_ME' not in r.stdout and 'api_secret' not in r.stdout
 # A failed/truncated route or rule command cannot be treated as an empty successful snapshot.
 (p/'rules4.status').write_text('1\n')
 r=subprocess.run([str(lua),'-e',shim],capture_output=True,text=True,env=env,check=False)
 assert r.returncode==0,r.stderr
 result=json.loads(r.stdout);assert result['connections'][0]['status']=='pending'
 assert result['collection']['route_queries']==0
 print('PASS: actual normalizer with bounded fixtures, route subprocess, API credential stripping, and failed-rule-command downgrade')
