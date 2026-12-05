#!/bin/bash
# Install read-only PVE exporter; NEVER changes PVE networking/firewall/VMs.
set -euo pipefail
MODE=${1:-status}
shift || :
SCRIPT_DIR=$(cd -- "$(dirname -- "$0")" && pwd)
TARGET=/usr/local/libexec/tgeek-pve-exporter.py
CONFIG=/etc/default/tgeek-pve-exporter
UNIT=/etc/systemd/system/tgeek-pve-exporter.service
MODULE=/usr/local/libexec/tgeek-pve-network.py
MAPUNIT=/etc/systemd/system/tgeek-pve-network-snapshot.service
MAPTIMER=/etc/systemd/system/tgeek-pve-network-snapshot.timer
STATE=/var/lib/tgeek-pve-exporter-install
ORIGINAL=$STATE/original
PREVIOUS=$STATE/previous
VERSION=1.4.2
log(){ printf '%s\n' "$*"; }
needroot(){ [[ $(id -u) -eq 0 ]] || { log '请使用 root'; exit 1; }; }
checkenv(){ command -v systemctl >/dev/null && command -v python3 >/dev/null || { log '需要 systemd 和 Python3'; exit 1; }; }
snapshot(){
 local dest=$1 key src
 mkdir -p "$dest"
 for key in exporter config unit module mapunit maptimer; do
  case "$key" in exporter) src=$TARGET;; config) src=$CONFIG;; unit) src=$UNIT;; module) src=$MODULE;; mapunit) src=$MAPUNIT;; maptimer) src=$MAPTIMER;; esac
  if [[ -f $src ]]; then cp -p "$src" "$dest/$key"; echo present > "$dest/$key.state"; else echo absent > "$dest/$key.state"; fi
 done
}
restore(){
 local from=$1 key dest
 for key in exporter config unit; do [[ -f $from/$key.state ]] || { log "备份不完整：$key"; return 1; }; done
 systemctl stop tgeek-pve-exporter.service >/dev/null 2>&1 || :
 systemctl disable --now tgeek-pve-network-snapshot.timer >/dev/null 2>&1 || :
 for key in exporter config unit module mapunit maptimer; do
  case "$key" in exporter) dest=$TARGET;; config) dest=$CONFIG;; unit) dest=$UNIT;; module) dest=$MODULE;; mapunit) dest=$MAPUNIT;; maptimer) dest=$MAPTIMER;; esac
  if [[ $(cat "$from/$key.state" 2>/dev/null || echo absent) == present ]]; then mkdir -p "$(dirname "$dest")"; cp -p "$from/$key" "$dest"; else rm -f "$dest"; fi
 done
 systemctl daemon-reload
 if [[ -f $MAPTIMER ]]; then systemctl enable --now tgeek-pve-network-snapshot.timer >/dev/null 2>&1 || :; fi
 if [[ -f $UNIT ]]; then systemctl start tgeek-pve-exporter.service >/dev/null 2>&1 || :; fi
}
case "$MODE" in
 install|upgrade|reinstall)
  needroot; checkenv
  [[ $# -eq 0 || $# -eq 8 ]] || { log '用法: bash install.sh install --bind PVE内网IP --allow OpenWrt源IP --port 18765 --token TOKEN'; exit 2; }
  # Use known prior configuration for reinstalls if not specified.
  BIND= ALLOW= PORT=18765 TOKEN=
  if [[ $# -eq 0 && -r $CONFIG ]]; then
   BIND=$(sed -n 's/^BIND=//p' "$CONFIG")
   ALLOW=$(sed -n 's/^ALLOW=//p' "$CONFIG")
   PORT=$(sed -n 's/^PORT=//p' "$CONFIG")
   TOKEN=$(sed -n 's/^TOKEN=//p' "$CONFIG")
  else
   while [[ $# -gt 0 ]]; do
    case "$1" in --bind) BIND=$2;; --allow) ALLOW=$2;; --port) PORT=$2;; --token) TOKEN=$2;; *) log "未知参数: $1"; exit 2;; esac
    shift 2
   done
  fi
  [[ -n "$TOKEN" ]] || { log 'ERROR: 必须提供 --token（至少 32 字符）'; exit 2; }
  python3 - "$BIND" "$ALLOW" "$PORT" "$TOKEN" <<'PYVALID'
import ipaddress,sys
try:
 ipaddress.ip_address(sys.argv[1]); ipaddress.ip_address(sys.argv[2]); b=ipaddress.ip_address(sys.argv[1]); ipaddress.ip_address(sys.argv[2]); p=int(sys.argv[3]); assert 1<=p<=65535; assert len(sys.argv[4])>=32; assert not b.is_unspecified and (b.is_private or b.is_link_local)
except (ValueError,AssertionError):
 raise SystemExit('ERROR: bind 必须为内网 IP；allow 必须为 IP；端口有效且 Token 至少 32 字符')
PYVALID
  python3 -m py_compile "$SCRIPT_DIR/tgeek-pve-exporter.py"
  mkdir -p "$STATE"
  if [[ ! -f $ORIGINAL/complete ]]; then
   mkdir -p "$STATE/original.tmp"; snapshot "$STATE/original.tmp"; touch "$STATE/original.tmp/complete"
   mv "$STATE/original.tmp" "$ORIGINAL"
  fi
  mkdir -p "$STATE/previous.tmp"; snapshot "$STATE/previous.tmp"; rm -rf "$PREVIOUS"; mv "$STATE/previous.tmp" "$PREVIOUS"
  systemctl stop tgeek-pve-exporter.service >/dev/null 2>&1 || :
 systemctl disable --now tgeek-pve-network-snapshot.timer >/dev/null 2>&1 || :
  mkdir -p "$(dirname "$TARGET")"
  cp "$SCRIPT_DIR/tgeek-pve-exporter.py" "$TARGET"; chmod 755 "$TARGET"
  cp "$SCRIPT_DIR/tgeek-pve-network.py" "$MODULE"; chmod 644 "$MODULE"
  cat > "$MAPUNIT" <<'MAPSERVICE'
[Unit]
Description=TGEEK read-only PVE network metadata snapshot
After=pve-cluster.service
[Service]
Type=oneshot
User=root
ExecStart=/usr/bin/python3 /usr/local/libexec/tgeek-pve-exporter.py --snapshot-vm-links
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
ReadWritePaths=/var/cache/tgeek-pve-exporter
MAPSERVICE
  cat > "$MAPTIMER" <<'MAPTIMER'
[Unit]
Description=Refresh TGEEK private network metadata
[Timer]
OnBootSec=30
OnUnitActiveSec=60
AccuracySec=5
Unit=tgeek-pve-network-snapshot.service
[Install]
WantedBy=timers.target
MAPTIMER
  printf 'BIND=%s\nALLOW=%s\nPORT=%s\nTOKEN=%s\n' "$BIND" "$ALLOW" "$PORT" "$TOKEN" > "$CONFIG"
  chmod 600 "$CONFIG"
  cat > "$UNIT" <<'EOF'
[Unit]
Description=TGEEK PVE read-only host metrics exporter
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
EnvironmentFile=/etc/default/tgeek-pve-exporter
ExecStart=/usr/bin/python3 /usr/local/libexec/tgeek-pve-exporter.py --bind ${BIND} --allow ${ALLOW} --port ${PORT}
User=nobody
Group=nogroup
Restart=on-failure
RestartSec=5
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
CapabilityBoundingSet=
RestrictAddressFamilies=AF_INET AF_INET6 AF_UNIX AF_NETLINK

[Install]
WantedBy=multi-user.target
EOF
  # Snapshot only public VM NIC metadata as root; nobody stays unprivileged.
  python3 "$TARGET" --snapshot-vm-links || { log 'VM map generation failed; previous service configuration remains available'; restore "$PREVIOUS"; exit 1; }
  systemctl daemon-reload
  if ! systemctl enable --now tgeek-pve-network-snapshot.timer || ! systemctl enable --now tgeek-pve-exporter.service; then
   log 'ERROR: 服务启动失败，自动恢复之前的 exporter / unit / config'
   restore "$PREVIOUS" || :
   exit 1
  fi
  if ! systemctl is-active --quiet tgeek-pve-exporter.service; then
   log 'ERROR: 服务未运行，自动恢复上一个版本'
   restore "$PREVIOUS" || :
   exit 1
  fi
  echo "$VERSION" > "$STATE/version"
  log "已安装 PVE exporter: http://$BIND:$PORT/metrics (仅允许 $ALLOW)"
  log '验证: bash /usr/local/share/tgeek-pve-exporter/verify.sh'
  mkdir -p /usr/local/share/tgeek-pve-exporter
  cp "$SCRIPT_DIR/install.sh" "$SCRIPT_DIR/verify.sh" "$SCRIPT_DIR/setup.sh" "$SCRIPT_DIR/refresh-vm-links.sh" "$SCRIPT_DIR/check-cpu-data.sh" "$SCRIPT_DIR/change-address.sh" "$SCRIPT_DIR/diagnose-network.sh" /usr/local/share/tgeek-pve-exporter/
  ;;
 status)
  [[ -f $CONFIG ]] && sed -n -e '/^TOKEN=/s/=.*/=[REDACTED]/p' -e '/^\(BIND\|ALLOW\|PORT\)=/p' "$CONFIG" || echo '未配置'
  systemctl --no-pager status tgeek-pve-exporter.service || :
  ;;
 rollback|uninstall)
  needroot; checkenv
  if [[ $MODE == rollback ]]; then from=$PREVIOUS; else from=$ORIGINAL; fi
  [[ -f $from/exporter.state ]] || { log '无可恢复快照'; exit 1; }
  restore "$from"
  if [[ ! -f $UNIT ]]; then systemctl disable tgeek-pve-exporter.service >/dev/null 2>&1 || :; fi
  log '已恢复快照。'
  ;;
 *) log '用法: bash install.sh install --bind <PVE_IP> --allow <OpenWrt_IP> [--port 18765] | status | rollback | uninstall'; exit 2;;
esac
