"""Archive and isolated APK checks. Run under root/unshare -Ur, with apk-tools v3.
python3 tests/packages.py /path/to/apk /optional/path/to/previous.apk
No package scripts run, no real router/network is used.
"""
import hashlib,io,pathlib,subprocess,sys,tarfile,tempfile
base=pathlib.Path(__file__).resolve().parents[1];apk=pathlib.Path(sys.argv[1]).resolve()
expected={str(p.relative_to(base/'root')):p for p in (base/'root').rglob('*')if p.is_file()}
with tarfile.open(base/'luci-app-tgeek-panel_1.9.10-1_all.ipk')as ar:
 data=tarfile.open(fileobj=io.BytesIO(ar.extractfile('./data.tar.gz').read()));control=tarfile.open(fileobj=io.BytesIO(ar.extractfile('./control.tar.gz').read()))
 actual={m.name.removeprefix('./'):m for m in data if m.isfile()};assert set(actual)==set(expected)
 for path,m in actual.items():assert m.uid==m.gid==0 and data.extractfile(m).read()==expected[path].read_bytes()
 for name in ['switches.json','access-points.json','topology.json']:assert actual['etc/tgeek-panel/'+name].mode==0o600
 conffiles=control.extractfile('./conffiles').read().decode()
 for name in ['switches.json','access-points.json','topology.json']:assert '/etc/tgeek-panel/'+name in conffiles
with tempfile.TemporaryDirectory(dir=base.parent)as tmp:
 p=pathlib.Path(tmp);empty=p/'empty';empty.mkdir();stage=p/'root';stage.mkdir()
 def run(*args):
  r=subprocess.run([str(apk),*map(str,args)],stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
  assert r.returncode==0,r.stdout.decode()
 deps=p/'deps.apk'
 run('mkpkg','--info','name:tgeek-topology-test-deps','--info','version:1-r1','--info','arch:noarch','--info','provides:luci-base rpcd-mod-file jsonfilter ip-full coreutils-timeout smartmontools lua luci-lib-jsonc curl','--files',empty,'--output',deps)
 flags=['--root',stage,'--no-scripts','--allow-untrusted']
 initial=pathlib.Path(sys.argv[2]).resolve()if len(sys.argv)>2 else base/'luci-app-tgeek-panel-1.9.10-r1.apk'
 run(*flags,'--initdb','add',deps,initial)
 run(*flags,'add',base/'luci-app-tgeek-panel-1.9.10-r1.apk')
 for path,src in expected.items():
  dst=stage/path;assert dst.read_bytes()==src.read_bytes(),path;assert dst.stat().st_uid==dst.stat().st_gid==0
 cfg=stage/'etc/tgeek-panel/switches.json';assert cfg.stat().st_mode&0o777==0o600
 cfg.write_text('[{"address":"192.0.2.10","community":"fixture"}]\n')
 apcfg=stage/'etc/tgeek-panel/access-points.json';apcfg.write_text('[{"vendor":"asus","address":"192.168.2.201","password":"fixture"}]\n');options=stage/'etc/tgeek-panel/topology.json';options.write_text('{"operator_lookup":true}\n')
 fixture=p/'fixture.apk';run('mkpkg','--info','name:luci-app-tgeek-panel','--info','version:1.9.11-r1','--info','arch:noarch','--files',base/'root','--output',fixture)
 run(*flags,'add',fixture);assert 'fixture'in cfg.read_text();assert 'fixture'in apcfg.read_text();assert 'true'in options.read_text()
 run(*flags,'del','luci-app-tgeek-panel');assert 'fixture'in cfg.read_text();assert not(stage/'usr/libexec/tgeek-panel-topology').exists();assert not(stage/'www/luci-static/resources/tgeek/topology.js').exists()
print('PASS: identical complete IPK/APK source payload, root ownership, private config, conffiles, isolated install/upgrade/config retention/uninstall (scripts disabled, dependencies simulated)')
