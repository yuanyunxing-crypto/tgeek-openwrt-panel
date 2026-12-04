#!/bin/bash
set -euo pipefail
BASE=$(cd -- "$(dirname -- "$0")" && pwd)
if [[ $# -eq 0 ]]; then
 read -rp 'PVE 实际内网管理 IPv4: ' PVE_IP
 read -rp 'OpenWrt 访问 PVE 时的实际源 IPv4: ' OWRT_IP
 read -rp '监控端口 [18765]: ' PORT; PORT=${PORT:-18765}
 TOKEN=$(python3 -c 'import secrets; print(secrets.token_urlsafe(32))')
 echo "生成的 API Token（请安全保存，并在 OpenWrt 配置时使用）：$TOKEN"
else
 [[ $# -eq 4 ]] || { echo '用法: bash setup.sh PVE_IP OpenWrt源IP PORT TOKEN'; exit 2; }
 PVE_IP=$1; OWRT_IP=$2; PORT=$3; TOKEN=$4
fi
bash "$BASE/install.sh" install --bind "$PVE_IP" --allow "$OWRT_IP" --port "$PORT" --token "$TOKEN"
bash "$BASE/verify.sh"
