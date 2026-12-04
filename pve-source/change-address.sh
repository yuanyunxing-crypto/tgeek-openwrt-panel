#!/bin/bash
# Only update exporter bind/source/port. Never change PVE networking.
set -euo pipefail
[[ $(id -u) -eq 0 ]] || { echo '请在 PVE 上使用 root'; exit 1; }
[[ $# -ge 2 && $# -le 3 ]] || { echo '用法: bash change-address.sh PVE_IP OpenWrt源IP [18765]'; exit 2; }
python3 - "$1" "$2" "${3:-18765}" <<'PY'
import ipaddress,json,os,pathlib,subprocess,sys,tempfile
bind,allow,port=sys.argv[1:]
b=ipaddress.IPv4Address(bind);ipaddress.IPv4Address(allow)
assert not b.is_unspecified and (b.is_private or b.is_link_local), 'PVE 必须为明确内网地址'
assert port.isdigit() and 1<=int(port)<=65535, '端口无效'
addresses=json.loads(subprocess.check_output(['ip','-j','-4','addr','show']))
assert any(a.get('local')==bind for i in addresses for a in i.get('addr_info',[])), '本机尚未配置该 PVE 地址；本脚本不会替你修改宿主机网络'
cfg=pathlib.Path('/etc/default/tgeek-pve-exporter')
text=cfg.read_text(); values={'BIND':bind,'ALLOW':allow,'PORT':port}
assert any(x.startswith('TOKEN=') and len(x.partition('=')[2])>=32 for x in text.splitlines()), '原 Token 缺失，请先完成安装'
lines=[x for x in text.splitlines() if x.partition('=')[0] not in values]
lines.extend(k+'='+v for k,v in values.items())
fd,tmp=tempfile.mkstemp(prefix='.tgeek-pve-',dir=str(cfg.parent))
try:
 with os.fdopen(fd,'w') as out:out.write('\n'.join(lines)+'\n')
 os.chmod(tmp,0o600);os.replace(tmp,cfg)
finally:
 if os.path.exists(tmp):os.unlink(tmp)
print('已更新采集地址、来源限制和端口；原 Token 保持不变')
PY
systemctl restart tgeek-pve-exporter.service
systemctl --no-pager status tgeek-pve-exporter.service
