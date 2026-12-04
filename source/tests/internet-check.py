"""Execute the actual WAN checker with fake HTTPS responses; no network calls."""
import json,pathlib,subprocess,sys,tempfile
base=pathlib.Path(__file__).resolve().parents[1];lua=pathlib.Path(sys.argv[1]).resolve();lib=pathlib.Path(sys.argv[2]).resolve()
with tempfile.TemporaryDirectory()as tmp:
 p=pathlib.Path(tmp);work=p/'work';work.mkdir();state=p/'state';state.mkdir();scenario=p/'scenario.json'
 fake=p/'curl';fake.write_text('''#!/usr/bin/env python3
import json,pathlib,sys
config=pathlib.Path(sys.argv[-1]);p=config.parent.parent;case=json.loads((p/'scenario.json').read_text());values={};flags=[]
for line in config.read_text().splitlines():
 if ' = 'in line:
  k,v=line.split(' = ',1);values[k]=json.loads(v)if v.startswith('"')else v
 else:flags.append(line)
assert values['proxy']==''and values['noproxy']=='*'and values['proto']=='=https'
assert 'insecure'not in flags and 'location'not in flags
url=values['url'];binding=values.get('interface');family=6 if 'ipv6'in flags else 4
with (p/'calls.jsonl').open('a')as out:out.write(json.dumps({'url':url,'binding':binding,'family':family})+'\\n')
if 'stat.ripe.net/'in url:
 data={'data':{'asns':[12345]}}if '/network-info/'in url else {'data':{'holder':'TEST NETWORK'}}
 body=json.dumps(data);source='9.9.9.9'
else:
 assert binding and binding.startswith('if!')
 if case.get('fail'):sys.exit(case['fail'])
 if case.get('fallback')and 'one.one.one.one'in url:sys.exit(28)
 source=case.get('wrong_source')or case['sources'][binding[3:]][str(family)]
 address=case.get('bad_public')or('2001:4860::8888'if family==6 else '8.8.4.4')
 body='ip='+address+'\\ncolo=TEST\\n'if '/trace'in url else json.dumps({'ip':address})
pathlib.Path(values['output']).write_text(body);print(source,end='')
''');fake.chmod(0o755)
 original=(base/'root/usr/libexec/tgeek-internet-check.lua').read_text()
 script=p/'check.lua';script.write_text(original.replace('/usr/share/tgeek-panel/',str(base/'root/usr/share/tgeek-panel')+'/').replace('/var/run/tgeek-internet/',str(state)+'/').replace("not dir:match('^/var/run/tgeek%-internet/work%.[%w]+$')",'dir~='+json.dumps(str(work))).replace('timeout 3 curl -q','timeout 3 '+str(fake)+' -q'))
 now=1700000000
 def run(net,case,advance=0,save=True):
  global now
  now+=advance;scenario.write_text(json.dumps(case));(work/'network').write_text(json.dumps(net))
  shim="local d=dofile("+json.dumps(str(lib))+");package.preload['luci.jsonc']=function()return {parse=function(s)return d.decode(s)end,stringify=function(v)return d.encode(v)end}end;os.time=function()return "+str(now)+" end;arg={[1]="+json.dumps(str(work))+"};dofile("+json.dumps(str(script))+")"
  r=subprocess.run([str(lua),'-e',shim],capture_output=True,text=True);assert r.returncode==0,r.stderr
  assert 'NEVER_RETURN_SECRET'not in r.stdout
  result=json.loads(r.stdout)
  if save:(state/'sample').write_text(r.stdout)
  return result
 def calls():return [json.loads(x)for x in (p/'calls.jsonl').read_text().splitlines()]if(p/'calls.jsonl').exists()else []
 def iface(name,dev,address,proto='dhcp',up=True):return {'interface':name,'device':dev,'l3_device':dev,'up':up,'proto':proto,'route':[{'target':'0.0.0.0','mask':0}],'ipv4-address':[{'address':address,'mask':24}],'password':'NEVER_RETURN_SECRET'}
 wan=iface('uplink-a','access0','10.20.0.2');lan=iface('office','local0','192.168.5.1');lan['route']=[]
 net={'interface':[wan,lan]};case={'sources':{'access0':{'4':'10.20.0.2'}}}
 result=run(net,case);r=result['interfaces'][0]
 assert len(result['interfaces'])==1 and r['status']=='online'and r['public_ip']=='8.8.4.4'and r['addresses']==['10.20.0.2/24']and r['owner']=='TEST NETWORK'
 assert r['owner_address']=='8.8.4.4'and r['owner_basis']=='公网检测地址归属'
 assert all(c['binding']=='if!access0'for c in calls()if 'stat.ripe.net'not in c['url'])
 count=len(calls());again=run(net,case,advance=30);assert len(calls())==count and again['interfaces'][0]['checked_at']==r['checked_at'],'cache must preserve observation time'
 wan['ipv4-address'][0]['address']='10.20.0.3';case['sources']['access0']['4']='10.20.0.3';again=run(net,case);assert len(calls())==count+1 and again['interfaces'][0]['local_ip']=='10.20.0.3','address change invalidates fresh check'
 case['wrong_source']='192.168.5.1';bad=run(net,case,advance=61)['interfaces'][0];assert bad['status']=='failed'and 'public_ip'not in bad,'a different local source must not be attributed to this WAN'
 del case['wrong_source'];case['bad_public']='192.168.99.1';bad=run(net,case,advance=61)['interfaces'][0];assert bad['status']=='failed'and 'public_ip'not in bad
 del case['bad_public'];case['fail']=60;bad=run(net,case,advance=61)['interfaces'][0];assert bad['status']=='unavailable'and '断网'not in bad['reason']
 del case['fail'];case['fallback']=True;good=run(net,case,advance=61)['interfaces'][0];assert good['status']=='online'and good['source']=='ipify / HTTPS'
 # PPP may use a LAN global IPv6 address for a request bound to the WAN.
 net['interface'].append({'interface':'v6-a','device':'access0','l3_device':'access0','proto':'dhcpv6','up':True,'ipv6-address':[{'address':'fe80::1','mask':64}],'route':[{'target':'::','mask':0}]})
 lan['ipv6-address']=[{'address':'2001:4860:1::1','mask':64}];case['sources']['access0']['6']='2001:4860:1::1';case.pop('fallback')
 result=run(net,case,advance=61);v6=next(r for r in result['interfaces']if r['family']==6);assert v6['status']=='online'and v6['local_ip']=='2001:4860:1::1'and v6['addresses']==['fe80::1/64']
 wan['up']=False;net['interface']=[wan];count=len(calls());down=run(net,case)['interfaces'][0];assert down['status']=='link_down'and 'public_ip'not in down and len(calls())==count
 net={'interface':[iface('tunnel','tunnelX','198.18.0.1','wireguard'),iface('bad','x;touch /tmp/no','9.9.9.9')]};count=len(calls());assert not run(net,case)['interfaces']and len(calls())==count
 # Six uplinks remain discovered; only four get active requests per cycle.
 net={'interface':[iface('line'+str(i),'link'+str(i),'10.0.'+str(i)+'.2')for i in range(6)]};case={'sources':{'link'+str(i):{'4':'10.0.'+str(i)+'.2'}for i in range(6)}}
 count=len(calls());result=run(net,case);assert len(result['interfaces'])==6 and sum(r['status']=='online'for r in result['interfaces'])==4 and len(calls())-count==4
 count=len(calls());first_time={r['device']:r.get('checked_at')for r in result['interfaces']};result=run(net,case,advance=61);assert all(r['status']=='online'for r in result['interfaces'])and len(calls())-count==4,'never-tested paths go first even when other caches expire'
 assert result['interfaces'][0]['device']=='link4'and result['interfaces'][1]['device']=='link5'
 assert next(r for r in result['interfaces']if r['device']=='link3')['checked_at']==first_time['link3'],'deferred refresh must not invent a newer observation time'
 # Passive collection never invokes this helper. The page starts opted out.
 collect=(base/'root/usr/libexec/tgeek-topology-collect').read_text();assert 'tgeek-panel-internet'not in collect and 'tgeek-internet-check'not in collect
 frontend=(base/'root/www/luci-static/resources/tgeek/topology.js').read_text();assert 'this.internetEnabled=false'in frontend
 assert not(work/'curl.conf').exists()and not(work/'body').exists()and not(work/'meta').exists()
 print('PASS: real WAN checker with fake HTTPS: explicit opt-in, WAN/family binding, NAT vs interface IP, source validation, IPv6 PPP, TLS failure, fallback, caches/address changes, bounded fair multi-WAN, injection rejection and redaction; no real network')
