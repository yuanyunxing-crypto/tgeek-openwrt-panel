"""Actual offline Lua lookup and WAN enrichment; no network or subprocess probes."""
import hashlib,ipaddress,json,pathlib,shutil,subprocess,sys,tempfile
base=pathlib.Path(__file__).resolve().parents[1];lua=pathlib.Path(sys.argv[1]).resolve();lib=pathlib.Path(sys.argv[2]).resolve();share=base/'root/usr/share/tgeek-panel'
with tempfile.TemporaryDirectory()as tmp:
 p=pathlib.Path(tmp);db=p/'isp';shutil.copytree(share/'isp',db);cache=p/'cache';cache.mkdir()
 metadata=json.loads((db/'metadata.json').read_text());assert 'MIT License'in(db/'LICENSE').read_text()
 for item in metadata['files']:
  data=(db/item['name']).read_bytes();assert hashlib.sha1(b'blob '+str(len(data)).encode()+b'\0'+data).hexdigest()==item['git_blob_sha']
  rows=data.decode().splitlines();assert len(rows)==item['rows']
  for prefix in rows:ipaddress.ip_network(prefix,strict=True)
 source=(share/'topology-operator.lua').read_text().replace('/usr/share/tgeek-panel/isp/',str(db)+'/').replace('/usr/share/tgeek-panel/',str(share)+'/').replace('/var/run/tgeek-topology/',str(cache)+'/')
 script=p/'operator.lua';script.write_text(source)
 net=(share/'topology-internet.lua').read_text().replace('/usr/share/tgeek-panel/topology-operator.lua',str(script));network=p/'internet.lua';network.write_text(net)
 addresses=['183.128.180.229','101.70.97.170','211.136.112.50','2408:8240:e1c:3680::1','240e::1','2409:8000::1','8.8.8.8','100.70.1.2','192.168.2.1','2001:db8::1']
 def run(code):
  shim="local d=dofile("+json.dumps(str(lib))+");package.preload['luci.jsonc']=function()return {parse=function(s)return d.decode(s)end,stringify=function(v)return d.encode(v)end}end;os.execute=function()error('offline lookup must not execute a command')end;io.popen=function()error('offline lookup must not start a process')end;local json=require 'luci.jsonc';local m=dofile("+json.dumps(str(script))+");"+code
  r=subprocess.run([str(lua),'-e',shim],capture_output=True,text=True);assert r.returncode==0,r.stderr;return json.loads(r.stdout)
 code='local result={};for _,address in ipairs('+ '{'+','.join(json.dumps(a)for a in addresses)+'}'+')do local v=m.lookup(address,1700000000);result[address]=v or false end;print(json.stringify(result))'
 result=run(code)
 for address in addresses[:6]:
  a=ipaddress.ip_address(address);expected=[]
  for key,label in [('chinanet','中国电信'),('unicom','中国联通'),('cmcc','中国移动')]:
   file=db/(key+('6'if a.version==6 else '')+'.txt')
   if any(a in ipaddress.ip_network(prefix)for prefix in file.read_text().splitlines()):expected.append(label)
  assert result[address]['providers']==expected,(address,result[address],expected)
 assert result['183.128.180.229']['label']=='中国电信'and result['183.128.180.229']['prefixes']==['183.128.0.0/11']
 for address in addresses[6:]:assert not result[address]or not result[address].get('label'),'unknown/private/docs addresses are never assigned an operator'
 later=run("print(json.stringify(m.lookup('183.128.180.229',1700000030)))");assert later['at']==1700000000,'cache hits retain lookup time'
 # Real WAN model enriches by the current interface IP with no active checks.
 setup="local internet=dofile("+json.dumps(str(network))+");local snapshot={interface={{interface='line',device='nicA',l3_device='pppA',proto='pppoe',up=true,['ipv4-address']={{address='183.128.180.229',mask=32}},route={{target='0.0.0.0',mask=0}}}}};local out={sampled_at=1700000030,capabilities={},nodes={{device='pppA',info={role='uplink'}}}};internet.enrich(out,snapshot,nil,nil,nil,nil);print(json.stringify(out))"
 enriched=run(setup);row=enriched['nodes'][0]['info']['internet_links'][0];assert row['wan_operator']=='中国电信'and row['status']=='not_checked'and 'public_ip'not in row and enriched['capabilities']['local_operator']
 no_route=run(setup.replace("route={{target='0.0.0.0',mask=0}}","route={}"));row=no_route['nodes'][0]['info']['internet_links'][0];assert row['up']is True and row['status']=='no_route'and row['wan_operator']=='中国电信'
 delegated=setup.replace("proto='pppoe'","proto='dhcpv6'").replace("['ipv4-address']={{address='183.128.180.229',mask=32}}","['ipv6-address']={{address='fe80::1',mask=64}},['ipv6-prefix']={{address='240e::',mask=56}}").replace("target='0.0.0.0'","target='::'")
 row=run(delegated)['nodes'][0]['info']['internet_links'][0];assert row['family']==6 and row['wan_operator']=='中国电信'and row['wan_operator_basis']=='WAN 委派 IPv6 前缀'and row['addresses']==['fe80::1/64']and row['wan_operator_addresses']==['240e::/56']
 # The source lists can overlap. Retain all candidates rather than forcing one.
 for item in metadata['files']:(db/item['name']).write_text('')
 (db/'chinanet.txt').write_text('9.0.0.0/8\n');(db/'unicom.txt').write_text('9.9.0.0/16\n')
 overlap=run("print(json.stringify(m.lookup('9.9.9.9',1700000000)))");assert overlap['multiple']and overlap['providers']==['中国电信','中国联通']
 (db/'metadata.json').write_text('{}');unavailable=run("print(json.stringify({available=m.available,result=m.lookup('183.128.180.229',1700000060)}))");assert not unavailable['available']and 'result'not in unavailable
 fallback=run(setup);assert not fallback['capabilities']['local_operator']and fallback['nodes'][0]['info']['internet_links'][0]['up']is True
 print('PASS: all 6918 source prefix blobs verified; real offline IPv4/IPv6 lookup including 183.128.180.229→中国电信, independent stdlib checks, WAN enrichment without a probe, unknown/private rejection, dated cache, overlap ambiguity and missing-database downgrade; no network/process calls')
