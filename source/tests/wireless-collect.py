"""Actual Lua private settings/RPC/collectors, all network CLIs simulated.
python3 tests/wireless-collect.py /path/to/lua-with-popen /path/to/dkjson.lua
"""
import json,os,pathlib,shutil,subprocess,sys,tempfile,time
base=pathlib.Path(__file__).resolve().parents[1];lua=pathlib.Path(sys.argv[1]).resolve();lib=pathlib.Path(sys.argv[2]).resolve()
def lua_pattern(s):
 return ''.join('%'+c if c in '^$()%.[]*+-?'else c for c in s)
with tempfile.TemporaryDirectory()as tmp:
 p=pathlib.Path(tmp);cfg=p/'cfg';cfg.mkdir();state=p/'state';state.mkdir();binary=p/'bin';binary.mkdir();modules=p/'modules';modules.mkdir();work=state/'work.fixture';work.mkdir()
 source=base/'root/usr/share/tgeek-panel'
 for f in ['topology-ap.lua','topology-wireless.lua']:
  shutil.copy(source/f,modules/f)
 code=(source/'wireless-config.lua').read_text().replace('/etc/tgeek-panel',str(cfg)).replace('/var/run/tgeek-wireless-admin',str(state/'admin')).replace('/var/run/tgeek-topology/',str(state)+'/')
 code=code.replace("path:match('^/etc/tgeek%-panel/%.wireless%.[%w]+$')",'path:match('+json.dumps('^'+lua_pattern(str(cfg))+'/%.wireless%.[%w]+$')+')')
 (modules/'wireless-config.lua').write_text(code)
 rpc=(base/'root/usr/libexec/rpcd/tgeek.wireless').read_text().replace('/usr/share/tgeek-panel/',str(modules)+'/');(p/'rpc.lua').write_text(rpc)
 worker=(base/'root/usr/libexec/tgeek-topology-wireless.lua').read_text().replace('/usr/share/tgeek-panel/',str(modules)+'/').replace('/etc/tgeek-panel/',str(cfg)+'/').replace('/var/run/tgeek-topology/',str(state)+'/').replace('^/var/run/tgeek%-topology', '^'+lua_pattern(str(state)))
 (p/'worker.lua').write_text(worker)
 shim='local d=dofile('+json.dumps(str(lib))+');package.preload["luci.jsonc"]=function()return {parse=function(s)return d.decode(s)end,stringify=function(v)return d.encode(v)end}end;'
 env=dict(os.environ,PATH=str(binary)+':'+os.environ['PATH'],TGEEK_FIXTURE_LOG=str(p/'calls.jsonl'))
 def run(script,args,body=''):
  code=shim+'arg=dofile('+json.dumps(str(p/'args.lua'))+');dofile('+json.dumps(str(script))+')'
  (p/'args.lua').write_text('return {'+','.join('['+str(i+1)+']='+json.dumps(v)for i,v in enumerate(args))+'}')
  r=subprocess.run([str(lua),'-e',code],input=body,capture_output=True,text=True,env=env,umask=0o077)
  assert r.returncode==0,r.stderr
  assert 'NEVER_RETURN'not in r.stdout+r.stderr
  return r.stdout
 def call(method,data=None):return json.loads(run(p/'rpc.lua',['call',method],json.dumps(data or {})))
 def calls():return [json.loads(x)for x in(p/'calls.jsonl').read_text().splitlines()]if(p/'calls.jsonl').exists()else []
 (cfg/'access-points.json').write_text('[]')
 signature=json.loads(run(p/'rpc.lua',['list']));assert signature['status']=={};assert signature['save']['password']==''and signature['save']['port']==32
 result=call('save',{'address':'10.99.0.10','kind':'http','vendor':'linksys','username':'admin','password':'NEVER_RETURN_PASSWORD','port':80})
 assert result['targets'][0]['credentials_configured']and 'password'not in json.dumps(result)
 assert(cfg/'access-points.json').stat().st_mode&0o777==0o600
 first_revision=json.loads((cfg/'access-points.json').read_text())[0]['revision'];assert len(first_revision)==32
 result=call('save',{'address':'10.99.0.10','kind':'http','vendor':'linksys','username':'admin','password':'','port':80});assert not result.get('error')
 saved=json.loads((cfg/'access-points.json').read_text())[0];assert saved['password']=='NEVER_RETURN_PASSWORD'and saved['revision']!=first_revision
 for field,value in [('address','010.99.0.10'),('address','8.8.8.8'),('address','10.99.0.10;touch /tmp/evil'),('password','bad\nheader')]:
  data={'address':'10.99.0.10','kind':'http','vendor':'linksys','password':'fixture','port':80};data[field]=value;assert call('save',data).get('error')
 # The fake curl sees the private config, never credentials in process argv.
 (binary/'curl').write_text('''#!/usr/bin/env python3
import json,os,pathlib,sys
lines=pathlib.Path(sys.argv[-1]).read_text().splitlines();v={};headers=[]
for line in lines:
 if ' = 'in line:
  k,x=line.split(' = ',1);x=json.loads(x)if x.startswith('"')else x;v[k]=x
  if k=='header':headers.append(x)
assert 'NEVER_RETURN'not in str(sys.argv)
with open(os.environ['TGEEK_FIXTURE_LOG'],'a')as f:f.write(json.dumps({'cli':'curl','argv':sys.argv[1:]})+'\\n')
fail_once=os.environ.get('TGEEK_FIXTURE_FAIL_ONCE')
if fail_once and pathlib.Path(fail_once).exists():
 pathlib.Path(fail_once).unlink()
 raise SystemExit(7)
url=v['url'];data={};raw=None
if '/openapi/authorize/token?'in url:
 assert url=='https://10.99.0.14:8043/openapi/authorize/token?grant_type=client_credentials'
 assert 'insecure'not in lines and v['request']=='POST'
 assert json.loads(v['data'])==dict(omadacId='controller1',client_id='reader',client_secret='NEVER_RETURN_OMADA')
 data={'errorCode':0,'result':{'accessToken':'NEVER_RETURN_OMADA_TOKEN'}}
elif '/openapi/v1/'in url:
 assert 'Authorization: AccessToken=NEVER_RETURN_OMADA_TOKEN'in headers and 'request'not in v
 prefix='https://10.99.0.14:8043/openapi/v1/controller1/sites/site1/clients?pageSize=50&page='
 assert url in (prefix+'1',prefix+'2')
 rows=[{'mac':'02-00-00-00-00-06','wireless':True,'apMac':'02-00-00-00-AA-01','name':'wireless-fixture'},
       {'mac':'02-00-00-00-00-07','wireless':True,'active':False}] if url.endswith('1') else [
       {'mac':'02-00-00-00-00-08','connectType':2},
       {'mac':'02-00-00-00-00-09','wireless':False,'connectType':1}]
 data={'errorCode':0,'result':{'totalRows':4,'data':rows}}
elif url.endswith('/Main_Login.asp'):raw='<html>ASUS asusrouter login_authorization</html>'
elif '/JNAP/'in url:
 action=next(h for h in headers if h.startswith('X-JNAP-Action:'));assert 'Set'not in action and 'Reboot'not in action
 if 'GetDevices3'in action:data={'result':'OK','output':{'secret':'NEVER_RETURN_RAW','devices':[{'deviceID':'station','friendlyName':'phone','connections':[{'macAddress':'02:00:00:00:00:01','parentDeviceID':'unavailable-ap'}],'knownInterfaces':[{'macAddress':'02:00:00:00:00:01','interfaceType':'Wireless'}]}]}}
 else:data={'result':'OK','output':{}}
elif url.endswith('/login.cgi'):data={'asus_token':'NEVER_RETURN_TOKEN'}
elif 'get_cfg_clientlist()'in str(v):data={'get_cfg_clientlist':[]}
elif 'get_allclientlist()'in str(v):data={'get_allclientlist':{'02:00:00:00:aa:01':{'5G':{'02:00:00:00:00:02':{'isOnline':'1'}}}}}
elif 'get_clientlist()'in str(v):data={'get_clientlist':{'02:00:00:00:00:03':{'mac':'02:00:00:00:00:03','isOnline':'1','isWL':'0'}}}
else:raise AssertionError(url)
pathlib.Path(v['output']).write_text(raw if raw is not None else json.dumps(data))
''');(binary/'curl').chmod(0o755)
 # SNMP credential is available only via a private snmp.conf.
 (binary/'snmpbulkwalk').write_text('''#!/usr/bin/env python3
import json,os,pathlib,sys
assert 'NEVER_RETURN'not in str(sys.argv)
assert 'NEVER_RETURN_COMMUNITY'in(pathlib.Path(os.environ['SNMPCONFPATH'])/'snmp.conf').read_text()
with open(os.environ['TGEEK_FIXTURE_LOG'],'a')as f:f.write(json.dumps({'cli':'snmp','argv':sys.argv[1:]})+'\\n')
print('.1.3.6.1.4.1.25506.2.75.3.1.1.1.5.2.0.0.0.0.4 = Unsigned32: 7')
''');(binary/'snmpbulkwalk').chmod(0o755)
 (binary/'ssh').write_text('''#!/usr/bin/env python3
import json,os,sys
if sys.argv[1:]==['-V']:print('OpenSSH_fixture');raise SystemExit()
assert 'NEVER_RETURN'not in str(sys.argv)
assert sys.argv[-1]in['show ac-config client','display wlan client']
assert '-oStrictHostKeyChecking=yes'in sys.argv and '-oClearAllForwardings=yes'in sys.argv
with open(os.environ['TGEEK_FIXTURE_LOG'],'a')as f:f.write(json.dumps({'cli':'ssh','argv':sys.argv[1:]})+'\\n')
print('STA MAC IPV4 Address AP Wlan Vlan Status')
print('0200.0000.0005 10.99.0.5 0200.0000.aa01/1 1 23 Run')
''');(binary/'ssh').chmod(0o755)
 (cfg/'keys').mkdir();(cfg/'keys'/'ac-key').write_text('NEVER_RETURN_PRIVATE_KEY');(cfg/'keys'/'known_hosts').write_text('fixture-pinned-key')
 for data in [dict(address='10.99.0.11',kind='http',vendor='auto',username='admin',password='NEVER_RETURN_PASSWORD',port=80),dict(address='10.99.0.12',kind='snmp',community='NEVER_RETURN_COMMUNITY',port=161),dict(address='10.99.0.13',kind='ssh',username='monitor',key_name='ac-key',port=22)]:
  assert not call('save',data).get('error')
 run(p/'worker.lua',[str(work),'prepare'])
 samples=[]
 for job in sorted(work.glob('wireless-*')):
  if not job.is_dir():continue
  run(p/'worker.lua',[str(job),'collect']);sample=json.loads((job/'sample').read_text());samples.append(sample);assert 'NEVER_RETURN'not in(json.dumps(sample));assert sample['valid']
  assert not(job/'config').exists()and not(job/'curl.conf').exists()and not(job/'snmp.conf').exists()
 assert len(samples)==4 and any(c.get('wireless')is True for s in samples for c in s['clients'])
 before=len(calls())
 shutil.rmtree(work);work.mkdir();run(p/'worker.lua',[str(work),'prepare'])
 for job in sorted(work.glob('wireless-*')):
  if job.is_dir():run(p/'worker.lua',[str(job),'collect'])
 assert len(calls())==before,'minute cache must avoid new login, walk or SSH requests'
 assert 'NEVER_RETURN'not in json.dumps(calls())
 # A failed request after OpenWrt restart must not poison the last-good cache.
 # The next collection retries successfully without restarting the AP.
 fail_once=state/'fail-first-curl';fail_once.touch();env['TGEEK_FIXTURE_FAIL_ONCE']=str(fail_once)
 shutil.rmtree(work);work.mkdir();run(p/'worker.lua',[str(work),'prepare'])
 linksys_job=None
 for job in sorted(work.glob('wireless-*')):
  if job.is_dir() and json.loads((job/'config').read_text()).get('address')=='10.99.0.10':linksys_job=job
 assert linksys_job is not None
 job_config=json.loads((linksys_job/'config').read_text())
 linksys_cache=state/('wireless-'+job_config['id']+'-'+job_config['revision']+'.json')
 last_good=json.loads(linksys_cache.read_text());assert last_good['valid']
 last_good['at']=int(time.time())-61;linksys_cache.write_text(json.dumps(last_good))
 run(p/'worker.lua',[str(linksys_job),'collect'])
 failed=json.loads((linksys_job/'sample').read_text())
 print('TRANSIENT FAILURE SAMPLE',json.dumps(failed,ensure_ascii=False))
 assert failed.get('valid') is False and failed.get('target',{}).get('state')=='unavailable'
 preserved=json.loads(linksys_cache.read_text())
 assert preserved['valid'] and preserved['at']==last_good['at'],'failed response must not replace last-good cache'
 run(p/'worker.lua',[str(linksys_job),'collect'])
 recovered=json.loads((linksys_job/'sample').read_text())
 assert recovered['valid'] and recovered['target']['state']=='readable'
 assert not (linksys_job/'config').exists(),'successful retry consumes private job config'
 assert json.loads(linksys_cache.read_text())['at']>last_good['at']
 env.pop('TGEEK_FIXTURE_FAIL_ONCE',None)
 target=call('status')['targets'][0];assert not call('remove',{'id':target['id']}).get('error')
 assert len(call('status')['targets'])==3
 cfg_omada=dict(address='10.99.0.14',kind='omada',username='reader',password='NEVER_RETURN_OMADA',controller_id='controller1',site_id='site1')
 assert call('save',{**cfg_omada,'site_id':'site1/../../bad'}).get('error')
 target=call('save',cfg_omada)['targets'][-1];assert target['https']and target['port']==8043
 shutil.rmtree(work);work.mkdir();run(p/'worker.lua',[str(work),'prepare'])
 run(p/'worker.lua',[str(work/'wireless-3'),'collect'])
 sample=json.loads((work/'wireless-3'/'sample').read_text())
 assert sample['valid'] and 'NEVER_RETURN'not in json.dumps(sample)
 assert [(c['mac'],c['wireless'],c.get('parent'))for c in sample['clients']]==[
  ('02:00:00:00:00:06',True,'02:00:00:00:aa:01'),('02:00:00:00:00:08',False,None)]
 assert not sample.get('truncated') and len(sample['nodes'])==1
 assert sample['nodes'][0]['mac']=='02:00:00:00:aa:01'
 assert samples[-1]['clients'][0]['parent']=='02:00:00:00:aa:01'
 updated=call('save',{**cfg_omada,'target_id':target['id'],'password':''})
 assert not updated.get('error') and json.loads((cfg/'access-points.json').read_text())[-1]['password']==cfg_omada['password']
 assert len(call('remove',{'id':target['id']})['targets'])==3
 # Edit a saved identity in place and preserve its credential.
 target=call('status')['targets'][0]
 old=json.loads((cfg/'access-points.json').read_text())[0]
 change={**old,'target_id':target['id'],'port':8443}
 for secret in ('password','community','key_name'):
  if secret in change:change[secret]=''
 updated=call('save',change);assert len(updated['targets'])==3 and updated['targets'][0]['port']==8443
 assert call('remove',{'id':target['id']}).get('error')
 saved_row=json.loads((cfg/'access-points.json').read_text())[0]
 for secret in ('password','community','key_name'):
  assert saved_row.get(secret)==old.get(secret)
 # A legacy entry missing credentials is listed and removable.
 rows=json.loads((cfg/'access-points.json').read_text())
 rows.append({'address':'10.99.0.99','vendor':'linksys'})
 (cfg/'access-points.json').write_text(json.dumps(rows))
 legacy=call('status')['targets'][-1];assert legacy['invalid'] and legacy['id']
 assert len(call('remove',{'id':legacy['id']})['targets'])==3
 for target in call('status')['targets']:assert not call('remove',{'id':target['id']}).get('error')
 assert call('status')['targets']==[] and json.loads((cfg/'access-points.json').read_text())==[]
 print('PASS: actual private RPC save/list/remove, 0600 config, secret retention/redaction, revision cache isolation, canonical local targets and injection rejection; actual HTTP/SNMP/SSH workers with simulated CLIs, fixed commands/host-key checks, media without AP location, minute cache and temp cleanup')
