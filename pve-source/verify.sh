#!/bin/bash
set -euo pipefail
CFG=/etc/default/tgeek-pve-exporter
UNIT=tgeek-pve-exporter.service
echo '===== TGEEK PVE V1.4.1 安全检查 ====='
systemctl is-active --quiet "$UNIT" && echo 'PASS: 服务运行中'
[[ -r $CFG ]] || { echo 'FAIL: 配置缺失'; exit 1; }
. "$CFG"
python3 - "$BIND" "$ALLOW" "$PORT" "$TOKEN" <<'PY'
import ipaddress,sys
b=ipaddress.ip_address(sys.argv[1]); ipaddress.ip_address(sys.argv[2]); p=int(sys.argv[3]); t=sys.argv[4]
assert not b.is_unspecified and (b.is_private or b.is_link_local)
assert 1<=p<=65535 and len(t)>=32
print('PASS: 私有绑定、端口及 Token 长度检查')
PY
ss -lnt 2>/dev/null | grep -F "$BIND:$PORT" >/dev/null && echo 'PASS: 监听指定地址' || { echo 'WARN: 未检测到预期监听地址'; exit 1; }
echo '提示：请从允许的 OpenWrt 主机验证 Bearer Token，并在 PVE 防火墙限制源 IP。'
