#!/bin/bash
# Read-only local diagnostics; no tokens, VM UUIDs, full configs or VM actions.
set -eu
MODULE=/usr/local/libexec/tgeek-pve-network.py
if [[ ! -r $MODULE ]]; then
 echo '未找到 TGEEK PVE 宿主网络采集模块；请在 PVE 宿主安装或升级 TGEEK 采集器。'
 exit 1
fi
for unit in tgeek-pve-exporter.service tgeek-pve-network-snapshot.timer; do
 printf '%s: ' "$unit"
 systemctl is-active "$unit" || :
done
families=$(systemctl show -p RestrictAddressFamilies --value tgeek-pve-exporter.service 2>/dev/null) || families=
printf '采集服务地址族限制: %s\n' "${families:-未提供}"
if [[ -n $families && $families != *AF_NETLINK* && $families != '~'* ]]; then
 echo '发现旧采集服务缺少 AF_NETLINK；root 手工诊断可正常，而 nobody 服务中的 ip/bridge 会失败。请升级 TGEEK PVE 1.4.2。'
fi
python3 - "$MODULE" <<'PY'
import importlib.util,json,sys
try:
 spec=importlib.util.spec_from_file_location('tgeek_network',sys.argv[1])
 network=importlib.util.module_from_spec(spec);spec.loader.exec_module(network)
 data=network.topology()
 if not isinstance(data,dict):raise TypeError()
except Exception:
 print('TGEEK 网络模块加载或采集失败；未输出原始异常。请确认 TGEEK 安装文件完整，CPU/温度服务单独保留。')
 raise SystemExit(1)
print(json.dumps({k:data.get(k)for k in ('schema','available','reason_code','link_source','commands','config_fresh','config_age','partial','network_partial')},ensure_ascii=False))
print('宿主接口数:',len(data.get('interfaces',[])),'虚拟系统数:',len(data.get('guests',[])))
labels={'observed':'当前桥成员已读到','link_disabled':'配置中链路已禁用','bridge_unavailable':'对应宿主网桥未读到','member_not_observed':'当前桥成员未读到'}
for guest in data.get('guests',[]):
 print('VMID',guest['vmid'],guest.get('type','qemu'),'网卡数',len(guest.get('nics',[])))
 for nic in guest.get('nics',[]):
  print(' ',nic['net'],'→',nic['bridge'],'VLAN',nic.get('vlan','untagged'),'；',labels.get(nic.get('attachment_reason'),'当前未观测'))
if not data.get('config_fresh'):
 print('配置快照不新鲜：检查上述 timer 与 tgeek-pve-network-snapshot.service；本诊断不刷新或改动任何配置。')
PY
