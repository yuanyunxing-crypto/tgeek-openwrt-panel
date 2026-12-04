"""Execute optional Lua collectors with a fake curl. No network or real devices."""
import base64,json,pathlib,subprocess,sys,tempfile
base=pathlib.Path(__file__).resolve().parents[1];lua=pathlib.Path(sys.argv[1]).resolve();lib=pathlib.Path(sys.argv[2]).resolve()
with tempfile.TemporaryDirectory()as tmp:
 p=pathlib.Path(tmp);work=p/'work';work.mkdir();cfg=p/'config';cfg.mkdir();state=p/'state';state.mkdir()
 fake=p/'curl';fake.write_text('''#!/usr/bin/env python3
import json,sys,pathlib
p=pathlib.Path(sys.argv[-1]);lines=p.read_text().splitlines();values={};headers=[]
for line in lines:
 if ' = 'in line:
  k,v=line.split(' = ',1)
  try:v=json.loads(v)
  except:pass
  values[k]=v
  if k=='header':headers.append(v)
url=values['url'];log=p.parent.parent/'calls.jsonl'
with log.open('a')as f:f.write(json.dumps({'url':url,'argv':sys.argv[1:]})+'\\n')
assert values['proxy']==''and values['noproxy']=='*'
if '/JNAP/'in url:
 action=next(h for h in headers if h.startswith('X-JNAP-Action:'))
 assert 'Set'not in action and 'Reboot'not in action
 if 'GetDevices3'in action:
  data={'result':'OK','output':{'secret':'RAW_API_SECRET','devices':[{'nodeType':'master','deviceID':'ap1','friendlyName':'Linksys','connections':[{'macAddress':'02:00:00:00:01:01','ipAddress':'192.168.2.200'}]},{'deviceID':'phone','friendlyName':'iPhone','connections':[{'parentDeviceID':'ap1','macAddress':'02:00:00:00:02:01','ipAddress':'192.168.2.88'}],'knownInterfaces':[{'macAddress':'02:00:00:00:02:01','interfaceType':'Wireless'}]}]}}
 else:data={'result':'OK','output':{'backhaulDevices':[]}}
elif '/login.cgi'in url:data={'asus_token':'TESTTOKEN1234'}
elif 'get_cfg_clientlist()'in str(values):data={'get_cfg_clientlist':[{'mac':'02:00:00:00:03:01','ip':'192.168.2.201','online':'1','alias':'ASUS'}]}
elif 'get_allclientlist()'in str(values):data={'get_allclientlist':{'02:00:00:00:03:01':{'5G':{'02:00:00:00:04:01':{'ip':'192.168.2.99'}}}}}
elif '/network-info/'in url:data={'data':{'asns':[4837]}}
elif '/as-overview/'in url:data={'data':{'holder':'CHINA UNICOM'}}
else:raise AssertionError(url)
pathlib.Path(values['output']).write_text(json.dumps(data))
''');fake.chmod(0o755)
 source=(base/'root/usr/libexec/tgeek-topology-optional.lua').read_text().replace('/usr/share/tgeek-panel/',str(base/'root/usr/share/tgeek-panel')+'/').replace('/etc/tgeek-panel/',str(cfg)+'/').replace('/var/run/tgeek-topology/',str(state)+'/').replace("not dir:match('^/var/run/tgeek%-topology/work%.[%w]+$')",'dir~='+json.dumps(str(work))).replace('timeout 3 curl -q','timeout 3 '+str(fake)+' -q')
 script=p/'optional.lua';script.write_text(source)
 def run(mode):
  shim="local d=dofile("+json.dumps(str(lib))+");package.preload['luci.jsonc']=function()return {parse=function(s)return d.decode(s)end,stringify=function(v)return d.encode(v)end}end;arg={[1]="+json.dumps(str(work))+",[2]="+json.dumps(mode)+"};dofile("+json.dumps(str(script))+")"
  r=subprocess.run([str(lua),'-e',shim],text=True,capture_output=True);assert r.returncode==0,r.stderr;assert 'MY_PASSWORD'not in r.stdout and 'MY_PASSWORD'not in r.stderr
 def calls():return [json.loads(x)for x in (p/'calls.jsonl').read_text().splitlines()]if(p/'calls.jsonl').exists()else []
 (cfg/'topology.json').write_text('{"operator_lookup":false}');run('operator');assert not calls(),'default must not query third parties'
 net={'interface':[{'up':True,'proto':'pppoe','route':[{'mask':0,'target':'0.0.0.0'}],'ipv4-address':[{'address':'9.9.9.9'}]},{'up':True,'route':[{'mask':0,'target':'0.0.0.0'}],'ipv4-address':[{'address':'100.70.1.1'},{'address':'192.168.2.1'}]}]}
 (work/'network').write_text(json.dumps(net));(cfg/'topology.json').write_text('{"operator_lookup":true}');run('operator');assert len(calls())==2;run('operator');assert len(calls())==2,'address owner cache should avoid repeat queries';assert len(json.loads((work/'operators').read_text())['addresses'])==1
 (cfg/'access-points.json').write_text(json.dumps([{'vendor':'linksys','address':'192.168.2.200','password':'MY_PASSWORD'},{'vendor':'asus','address':'192.168.2.201','password':'MY_PASSWORD'}]));run('ap');assert len(calls())==7
 snapshot=(work/'aps').read_text();assert 'MY_PASSWORD'not in snapshot and 'RAW_API_SECRET'not in snapshot and 'TESTTOKEN'not in snapshot;assert len(json.loads(snapshot)['snapshots'])==2;run('ap');assert len(calls())==7,'no repeated login inside minute'
 assert not(work/'optional-curl.conf').exists();assert not(work/'optional-body').exists();assert 'MY_PASSWORD'not in json.dumps(calls())
 (cfg/'access-points.json').write_text(json.dumps([{'vendor':'asus','address':'192.168.2.1;touch /tmp/evil','password':'MY_PASSWORD'},{'vendor':'linksys','address':'192.168.2.202','password':'bad\nheader'}]));run('ap');assert len(calls())==7,'reject command/header injection'
 print('PASS: actual optional collectors with fake curl, opt-in only external lookup, private/CGNAT exclusion, 24h owner cache, fixed vendor reads, minute login cache, credential/response redaction, injection rejection and temp cleanup; no real devices')
