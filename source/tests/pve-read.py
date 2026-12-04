"""Actual OpenWrt PVE reader with fake UCI and curl; no real credentials or network."""
import json,pathlib,subprocess,sys,tempfile
base=pathlib.Path(__file__).resolve().parents[1];lua=pathlib.Path(sys.argv[1]).resolve();lib=pathlib.Path(sys.argv[2]).resolve()
with tempfile.TemporaryDirectory()as tmp:
 p=pathlib.Path(tmp);work=p/'work';work.mkdir();fake=p/'curl'
 fake.write_text('''#!/usr/bin/env python3
import json,pathlib,sys
config=pathlib.Path(sys.argv[-1]);values={}
for line in config.read_text().splitlines():
 if ' = 'in line:
  key,value=line.split(' = ',1);values[key]=json.loads(value)if value.startswith('"')else value
assert values['url']=='http://10.0.0.2:18765/metrics'
assert values['header']=='Authorization: Bearer '+('FIXTURE_ONLY_'*4)
assert values['proxy']==''and values['noproxy']=='*'
(config.parent/'called').write_text('yes')
pathlib.Path(values['output']).write_text(json.dumps({'host':'fixture','password':'NEVER_COPY_SECRET','topology':{'schema':1,'available':True,'at':1000,'config_at':995,'config_fresh':True,'interfaces':[],'guests':[]}}))
''');fake.chmod(0o755)
 source=(base/'root/usr/libexec/tgeek-topology-pve.lua').read_text().replace('/usr/share/tgeek-panel/',str(base/'root/usr/share/tgeek-panel')+'/').replace("not dir:match('^/var/run/tgeek%-topology/work%.[%w]+$')",'dir~='+json.dumps(str(work))).replace('timeout 4 curl -q','timeout 4 '+str(fake)+' -q')
 script=p/'reader.lua';script.write_text(source)
 def run(url,enabled='1'):
  cfg={'pve_enabled':enabled,'pve_url':url,'pve_token':'FIXTURE_ONLY_'*4}
  shim='local d=dofile('+json.dumps(str(lib))+');package.preload["luci.jsonc"]=function()return {parse=function(s)return d.decode(s)end,stringify=function(v)return d.encode(v)end}end;local cfg=d.decode('+json.dumps(json.dumps(cfg))+');io.popen=function(cmd)local key=cmd:match("tgeek%%-panel.main.([%%w_]+)");return {read=function()return cfg[key]or ""end,close=function()end}end;arg={[1]='+json.dumps(str(work))+'};dofile('+json.dumps(str(script))+')'
  shim=shim.replace('tgeek%%-panel','tgeek%-panel').replace('[%%w_]','[%w_]')
  result=subprocess.run([str(lua),'-e',shim],text=True,capture_output=True);assert result.returncode==0,result.stderr
  assert 'FIXTURE_ONLY'not in result.stdout and 'FIXTURE_ONLY'not in result.stderr
 run('http://10.0.0.2:18765/metrics');assert(work/'called').exists()
 assert isinstance(json.loads((work/'pve').read_text())['received_at'],int)
 assert 'NEVER_COPY_SECRET'not in(work/'pve').read_text();assert not(work/'pve-curl.conf').exists()and not(work/'pve-body').exists()
 (work/'called').unlink();run('http://10.0.0.2;touch/bad:18765/metrics');assert not(work/'called').exists()
 assert json.loads((work/'pve').read_text())['reason_code']=='unsupported_endpoint'
 run('http://10.0.0.2:18765/metrics',enabled='0');assert not(work/'called').exists()
print('PASS: actual private PVE reader, existing configuration reuse, fixed private endpoint, no credentials in argv/output, cleanup, disabled/injection rejection; curl and UCI simulated')
