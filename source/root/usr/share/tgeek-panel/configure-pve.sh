#!/bin/sh
# Configure optional PVE host metrics, without changing firewall/network.
set -eu
MODE=${1:-status}
[ "$(id -u)" -eq 0 ] || { echo '请以 root 运行'; exit 1; }
case "$MODE" in
 enable)
   HOST=${2:-}
   PORT=${3:-18765}
   TOKEN=${4:-}
   case "$HOST" in ''|*[!0-9.]* ) echo '当前版本只允许输入可信的局域网 IPv4'; exit 2;; esac
   printf '%s\n' "$HOST" | awk -F. 'NF!=4 {exit 1} {for(i=1;i<=4;i++) if($i=="" || $i !~ /^[0-9]+$/ || $i>255) exit 1}' || exit 2
   [ "${#TOKEN}" -ge 32 ] || { echo '必须提供 PVE API Token（至少 32 字符）'; exit 2; }
   case "$TOKEN" in *[!A-Za-z0-9_=-]*) echo 'Token 格式无效'; exit 2;; esac
   case "$PORT" in ''|*[!0-9]*) echo '端口无效'; exit 2;; esac
   [ "$PORT" -ge 1 ] && [ "$PORT" -le 65535 ] || exit 2
   # Fresh installs have no UCI package file. Create it before uci set.
   # Do not touch existing configurations.
   if [ ! -e /etc/config/tgeek-panel ]; then
     (umask 077; : > /etc/config/tgeek-panel)
   fi
   uci -q get tgeek-panel.main >/dev/null 2>&1 || uci set tgeek-panel.main=main
   uci set tgeek-panel.main.pve_enabled=1
   uci set tgeek-panel.main.pve_url="http://$HOST:$PORT/metrics"
   uci set tgeek-panel.main.pve_token="$TOKEN"
   uci commit tgeek-panel
   chmod 600 /etc/config/tgeek-panel 2>/dev/null || true
   echo "PVE 监控已启用: http://$HOST:$PORT/metrics"
   echo "连通性验证: wget -qO- http://$HOST:$PORT/metrics"
   echo "路由及实际源地址: ip -4 route get $HOST"
   ;;
 disable)
   # Fresh installs have no UCI package file. Create it before uci set.
   # Do not touch existing configurations.
   if [ ! -e /etc/config/tgeek-panel ]; then
     (umask 077; : > /etc/config/tgeek-panel)
   fi
   uci -q get tgeek-panel.main >/dev/null 2>&1 || uci set tgeek-panel.main=main
   uci set tgeek-panel.main.pve_enabled=0
   uci commit tgeek-panel
   # A legacy marker overrides disabled UCI setting; remove only this known marker.
   rm -f /etc/tgeek-pve-monitor.enabled
   echo 'PVE 监控已关闭（仅 TGEEK 配置变化）'
   ;;
 status)
   echo "pve_enabled=$(uci -q get tgeek-panel.main.pve_enabled || echo 0)"
   echo "pve_url=$(uci -q get tgeek-panel.main.pve_url || echo '')"
   [ ! -e /etc/tgeek-pve-monitor.enabled ] || echo '旧版 PVE 启用标记仍存在'
   ;;
 *) echo '用法: sh configure-pve.sh enable <PVE_IP> [PORT] <TOKEN> | disable | status'; exit 2;;
esac
