#!/bin/sh
# OpenWrt 24.10 / LuCI. Run as root: sh tgeek-openwrt-panel.sh [install|status|uninstall]
set -eu

pve_host=192.168.2.254
pve_client=192.168.2.1
pve_port=18765
pve_service=/etc/systemd/system/tgeek-pve-monitor.service
pve_program=/usr/local/libexec/tgeek-pve-monitor.py

case "${1:-install}" in
    pve-install|pve-uninstall|pve-status)
        [ "$(id -u)" = 0 ] && command -v pveversion >/dev/null 2>&1 ||
            { echo '此命令需要在 PVE 宿主机以 root 执行。' >&2; exit 1; }
        ;;
esac

case "${1:-install}" in
    pve-status)
        systemctl status --no-pager tgeek-pve-monitor.service
        exit
        ;;
    pve-uninstall)
        if [ -f "$pve_service" ]; then
            grep -Fq '# TGEEK PVE monitor' "$pve_service" || exit 1
            systemctl disable --now tgeek-pve-monitor.service
            rm -f "$pve_service" "$pve_program"
            systemctl daemon-reload
        fi
        exit
        ;;
    pve-install)
        [ -x /usr/bin/python3 ] && command -v sensors >/dev/null 2>&1 ||
            { echo 'PVE 需要 python3 和 sensors。' >&2; exit 1; }
        if [ -e "$pve_service" ] || [ -e "$pve_program" ]; then
            grep -Fq '# TGEEK PVE monitor' "$pve_service" &&
                grep -Fq '# TGEEK PVE monitor' "$pve_program" ||
                { echo '发现同名服务文件，请检查。' >&2; exit 1; }
            systemctl enable --now tgeek-pve-monitor.service
            exit
        fi
        tmp=$(mktemp -d)
        trap 'rm -rf "$tmp"' EXIT
        cat > "$tmp/monitor.py" <<'PYTHON'
# TGEEK PVE monitor
import json
import os
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
import socket
import subprocess
import sys

host, port, client = sys.argv[1:]


def read(path):
    try:
        return path.read_text().strip()
    except OSError:
        return ""


def snapshot():
    try:
        sensors = subprocess.run(
            ["sensors"], capture_output=True, text=True, encoding="utf-8",
            errors="replace", timeout=2, check=True,
            env={**os.environ, "LC_ALL": "C.UTF-8"},
        ).stdout
    except (OSError, subprocess.SubprocessError):
        sensors = ""
    ports = []
    for path in sorted(Path("/sys/class/net").iterdir()):
        if not (path / "device").exists():
            continue
        carrier = read(path / "carrier")
        master = path / "master"
        ports.append({
            "name": path.name,
            "bridge": master.resolve().name if master.is_symlink() else "",
            "carrier": carrier,
            "speed": read(path / "speed") if carrier == "1" else "",
            "duplex": read(path / "duplex") if carrier == "1" else "",
        })
    return {"host": socket.gethostname(), "sensors": sensors, "ports": ports}


class Server(HTTPServer):
    def get_request(self):
        while True:
            conn, address = super().get_request()
            if address[0] == client:
                conn.settimeout(3)
                return conn, address
            conn.close()


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path != "/metrics":
            self.send_error(404)
            return
        body = json.dumps(snapshot(), separators=(",", ":")).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


with Server((host, int(port)), Handler) as server:
    server.serve_forever()
PYTHON
        cat > "$tmp/monitor.service" <<UNIT
# TGEEK PVE monitor
[Unit]
Description=TGEEK read-only PVE hardware monitor
After=network-online.target
Wants=network-online.target

[Service]
ExecStart=/usr/bin/python3 $pve_program $pve_host $pve_port $pve_client
DynamicUser=yes
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
Restart=on-failure
RestartSec=5

[Install]
WantedBy=multi-user.target
UNIT
        install -d -m 755 /usr/local/libexec
        install -m 644 "$tmp/monitor.py" "$pve_program"
        install -m 644 "$tmp/monitor.service" "$pve_service"
        if ! systemctl daemon-reload ||
            ! systemctl enable --now tgeek-pve-monitor.service ||
            ! systemctl is-active --quiet tgeek-pve-monitor.service; then
            systemctl disable --now tgeek-pve-monitor.service || :
            rm -f "$pve_service" "$pve_program"
            systemctl daemon-reload || :
            exit 1
        fi
        echo "PVE 采集已启动：$pve_host:$pve_port，仅接受 $pve_client"
        exit
        ;;
esac


state=/etc/tgeek-luci-panel
lock=/tmp/tgeek-luci-panel.lock
menu=/usr/share/luci/menu.d/tgeek-panel.json
acl=/usr/share/rpcd/acl.d/tgeek-panel.json
old_view=/www/luci-static/resources/view/tgeek/panel.js
include=/www/luci-static/resources/view/status/include
view=$include/15_tgeek_temperature.js
legacy_include=$include/15_cputiji.js
sensor=/usr/libexec/tgeek-panel-sensors
legacy=/usr/lib/lua/luci/controller/custom.lua

fail() { printf '%s\n' "$*" >&2; exit 1; }
reload_panel() {
    rm -f /tmp/luci-indexcache /tmp/luci-indexcache.*
    /etc/init.d/rpcd restart
}
audit_panel_access() {
    # rpcd reserves the all-zero session for unauthenticated requests.
    for scope in ubus file; do
        case "$scope" in
            ubus) object=file ;;
            file) object=$sensor ;;
        esac
        request=$(printf '{"ubus_rpc_session":"00000000000000000000000000000000","scope":"%s","object":"%s","function":"exec"}' "$scope" "$object")
        result=$(ubus call session access "$request") || return 1
        allowed=$(printf '%s' "$result" | jsonfilter -e '@.access') || return 1
        if [ "$allowed" != false ]; then
            echo "安全审计未通过：匿名 $scope/$object/exec 结果为 ${allowed:-未知}。" >&2
            return 1
        fi
    done
    echo '安全审计通过：rpcd 匿名会话没有采集执行权限。'
}

[ "$(id -u)" = 0 ] || fail '请以 root 执行。'
[ -f /etc/openwrt_release ] && [ -d "$include" ] &&
    [ -d /usr/share/rpcd/acl.d ] && [ -x /etc/init.d/rpcd ] ||
    fail '需要已安装状态概况模块的 OpenWrt LuCI。'
mkdir "$lock" 2>/dev/null || fail "已有操作运行，或存在残留锁：$lock"
stage=
rollback=0
new_state=0
pve_flag=/etc/tgeek-pve-monitor.enabled
pve_requested=0
had_legacy=0
had_include=0
cleanup() {
    code=$?
    trap - EXIT
    if [ "$rollback" = 1 ]; then
        for path in $view $sensor $acl $menu $old_view; do
            backup="$stage/original/${path##*/}"
            if [ -f "$backup" ]; then
                cp -p "$backup" "$path" || echo "恢复失败：$path" >&2
            else
                rm -f "$path"
            fi
        done
        if [ "$had_legacy" = 1 ] && [ -f "$state/custom.lua" ]; then
            mv "$state/custom.lua" "$legacy"
        fi
        if [ "$had_include" = 1 ] && [ -f "$state/15_cputiji.js" ]; then
            mv "$state/15_cputiji.js" "$legacy_include"
        fi
        if [ "$new_state" = 1 ]; then
            rmdir "$state"
        fi
        reload_panel || :
    fi
    if [ -n "$stage" ]; then rm -rf "$stage"; fi
    rmdir "$lock"
    exit "$code"
}
trap cleanup EXIT
trap 'exit 1' HUP INT TERM

case "${1:-install}" in
    audit)
        audit_panel_access || fail '未能确认匿名访问已拒绝。'
        exit 0
        ;;
    status)
        if [ -f "$view" ]; then echo '概况温度模块已安装。'; else echo '概况温度模块未安装。'; fi
        echo '===== sensors ====='
        if command -v sensors >/dev/null 2>&1; then sensors || :; else echo 'sensors 未安装'; fi
        echo '===== hwmon 设备 ====='
        for path in /sys/class/hwmon/hwmon*/name; do
            [ -r "$path" ] || continue
            printf '%s: ' "$path"
            cat "$path"
        done
        if [ -x "$sensor" ]; then
            echo '===== 面板读取结果 ====='
            "$sensor" || :
        fi
        exit 0
        ;;
    uninstall)
        [ -d "$state" ] || { echo '模块未安装。'; exit 0; }
        if [ -f "$state/custom.lua" ]; then
            [ ! -e "$legacy" ] && [ ! -L "$legacy" ] || fail "旧 Controller 路径已存在：$legacy"
        fi
        if [ -f "$state/15_cputiji.js" ]; then
            [ ! -e "$legacy_include" ] && [ ! -L "$legacy_include" ] ||
                fail "旧温度模块路径已存在：$legacy_include"
        fi
        rm -f "$pve_flag"
        rm -f "$view" "$acl" "$sensor" "$menu" "$old_view"
        if [ -f "$state/custom.lua" ]; then mv "$state/custom.lua" "$legacy"; fi
        if [ -f "$state/15_cputiji.js" ]; then mv "$state/15_cputiji.js" "$legacy_include"; fi
        rmdir "$state"
        reload_panel
        echo '已卸载。请重新登录 LuCI。'
        exit 0
        ;;
    enable-device-rates)
        audit_panel_access || fail '匿名权限检查失败，未启用连接计数。'
        [ -r /proc/net/nf_conntrack ] || fail '当前内核未提供 /proc/net/nf_conntrack。'
        printf '%s\n' 1 > /proc/sys/net/netfilter/nf_conntrack_acct
        echo '已启用本次开机的连接计数。新连接开始记录字节数。'
        exit 0
        ;;
    install) ;;
    install-pve-client)
        command -v wget >/dev/null 2>&1 && command -v timeout >/dev/null 2>&1 ||
            fail 'OpenWrt 需要 wget 和 timeout。'
        pve_requested=1
        ;;
    disable-pve-client)
        rm -f "$pve_flag"
        echo '已关闭 PVE 数据读取。'
        exit 0
        ;;
    *) fail '用法: sh tgeek-openwrt-panel.sh [install|status|audit|uninstall|pve-install|pve-status|pve-uninstall|install-pve-client|disable-pve-client|enable-device-rates]' ;;
esac

for path in $view $acl $sensor $menu $old_view; do
    [ ! -L "$path" ] || fail "目标路径为符号链接：$path"
    if [ -e "$path" ]; then
        [ -d "$state" ] && [ -f "$path" ] || fail "目标路径冲突：$path"
    fi
done
if [ -e "$legacy" ] || [ -L "$legacy" ]; then
    [ ! -e "$state/custom.lua" ] && [ -f "$legacy" ] && [ ! -L "$legacy" ] &&
        grep -q 'custominfo' "$legacy" && grep -q 'custom/info' "$legacy" ||
        fail "发现无法自动迁移的旧 Controller：$legacy"
fi
if [ -e "$legacy_include" ] || [ -L "$legacy_include" ]; then
    [ ! -e "$state/15_cputiji.js" ] && [ -f "$legacy_include" ] && [ ! -L "$legacy_include" ] &&
        grep -q '/admin/status/cpu_temp' "$legacy_include" ||
        fail "发现无法自动迁移的旧温度模块：$legacy_include"
fi
if ! command -v sensors >/dev/null 2>&1 && command -v opkg >/dev/null 2>&1; then
    if ! opkg update || ! opkg install lm-sensors; then
        echo 'lm-sensors 安装失败，继续使用可识别的 hwmon 测点。' >&2
    fi
fi
stage=$(mktemp -d /tmp/tgeek-panel.XXXXXX)
cat > "$stage/acl" <<'ACL'
{
  "tgeek-panel": {
    "description": "Read TGEEK panel data",
    "read": {
      "ubus": { "file": ["exec"] },
      "file": { "/usr/libexec/tgeek-panel-sensors": ["exec"] }
    }
  }
}
ACL
cat > "$stage/sensor" <<'SENSOR'
#!/bin/sh
[ "$#" -eq 0 ] || exit 2
export LC_ALL=C
export PATH=/usr/sbin:/usr/bin:/sbin:/bin

sensors 2>/dev/null
sensor_status=$?
for hwmon in /sys/class/hwmon/hwmon*; do
    [ -r "$hwmon/name" ] || continue
    read -r name < "$hwmon/name" || continue
    case "$name" in coretemp|k10temp|nvme|acpitz|soc_dts[0-9]*|nct*|it87*) ;; *) continue ;; esac
    printf '\n%s-hwmon-%s\n' "$name" "${hwmon##*/}"
    for input in "$hwmon"/temp*_input; do
        [ -r "$input" ] || continue
        read -r value < "$input" || continue
        label=
        if [ -r "${input%_input}_label" ]; then
            read -r label < "${input%_input}_label"
        fi
        if [ -z "$label" ] && [ "$name" = nvme ] && [ "${input##*/}" = temp1_input ]; then
            label=Composite
        fi
        if [ -z "$label" ] && [ "${input##*/}" = temp1_input ]; then
            case "$name" in acpitz|soc_dts[0-9]*) label=temp1 ;; esac
        fi
        [ -n "$label" ] || continue
        awk -v label="$label" -v value="$value" 'BEGIN {
            if (value ~ /^-?[0-9]+$/) printf "%s: %.3f C\n", label, value / 1000
        }'
    done
done
# Serve cached SMART data immediately and refresh it outside the RPC response.
if command -v smartctl >/dev/null 2>&1; then
    smart_dir=/var/run/tgeek-panel-smart
    smart_cache=$smart_dir/temperatures
    read -r smart_now _ < /proc/uptime
    smart_now=${smart_now%%.*}
    smart_age=180
    if [ -r "$smart_cache" ]; then
        {
            read -r smart_stamp
            case "$smart_stamp" in
                ''|*[!0-9]*) ;;
                *)
                    smart_age=$((smart_now - smart_stamp))
                    if [ "$smart_age" -ge 0 ] && [ "$smart_age" -lt 180 ]; then cat; fi
                    ;;
            esac
        } < "$smart_cache"
    fi
    if [ "$smart_age" -lt 0 ] || [ "$smart_age" -ge 60 ]; then
        (
            umask 077
            mkdir -p "$smart_dir" && mkdir "$smart_dir/lock" || exit 0
            trap 'rm -f "$smart_dir/lock/temperatures"; rmdir "$smart_dir/lock"' EXIT
            trap 'exit 1' HUP INT TERM
            {
                printf '%s\n' "$smart_now"
                for disk in /sys/block/sd*; do
                    [ -b "/dev/${disk##*/}" ] && [ -r "$disk/queue/rotational" ] || continue
                    read -r rotational < "$disk/queue/rotational" || continue
                    [ "$rotational" = 0 ] || continue
                    target=$(readlink -f "$disk/device") || continue
                    case "$target" in */ata[0-9]*/*) ;; *) continue ;; esac
                    data=$(smartctl -n standby -A -j "/dev/${disk##*/}" 2>/dev/null) || :
                    [ -n "$data" ] || continue
                    temp=$(printf '%s' "$data" | jsonfilter -e '@.temperature.current' 2>/dev/null)
                    [ -n "$temp" ] || continue
                    printf '\nsata-smart-%s\nTemperature: %s C\n' "${disk##*/}" "$temp"
                done
            } > "$smart_dir/lock/temperatures" &&
                mv -f "$smart_dir/lock/temperatures" "$smart_cache"
        ) </dev/null >/dev/null 2>&1 &
    fi
fi
printf '\nTGEEK_SENSORS_EXIT=%s\n' "$sensor_status"
# Sample monotonic time and counters from the same request.
read -r sample_time _ < /proc/uptime
printf 'TGEEK_TIME\t%s\n' "$sample_time"
lan_neighbors=
for iface in wan wan2 lan; do
    data=$(ubus call "network.interface.$iface" status 2>/dev/null) || continue
    device=$(printf '%s' "$data" | jsonfilter -e '@.device')
    l3=$(printf '%s' "$data" | jsonfilter -e '@.l3_device')
    up=$(printf '%s' "$data" | jsonfilter -e '@.up')
    age=$(printf '%s' "$data" | jsonfilter -e '@.uptime')
    index= rx= tx= members=
    case "$l3" in
        ''|*[!a-zA-Z0-9_.:-]*) ;;
        *)
            if [ "$iface" = lan ] && [ "$up" = true ]; then
                lan_neighbors=$(
                    { LC_ALL=C ip -4 neigh show dev "$l3"; LC_ALL=C ip -6 neigh show dev "$l3"; } 2>/dev/null |
                        awk '{ for (i=2; i<NF; i++) if ($i=="lladdr") {
                            printf "TGEEK_NEIGH\t%s\t%s\t%s\n", tolower($(i+1)), $1, $NF
                            break
                        } }'
                    if [ -r /proc/net/arp ]; then
                        awk -v dev="$l3" 'NR>1 && $6==dev && $3!="0x0" && $4!="00:00:00:00:00:00" {
                            printf "TGEEK_NEIGH\t%s\t%s\tARP\n", tolower($4), $1
                        }' /proc/net/arp
                    fi
                    leasefile=$(uci -q get 'dhcp.@dnsmasq[0].leasefile') || leasefile=/tmp/dhcp.leases
                    if [ -f "$leasefile" ] && [ -r "$leasefile" ]; then
                        lan_ip=$(printf '%s' "$data" | jsonfilter -e '@["ipv4-address"][0].address')
                        lan_mask=$(printf '%s' "$data" | jsonfilter -e '@["ipv4-address"][0].mask')
                        awk -v ip="$lan_ip" -v mask="$lan_mask" '
                            function ipnum(value, oct, i, number) {
                                if (split(value, oct, /[.]/)!=4) return -1
                                for (i=1;i<=4;i++) {
                                    if (oct[i] !~ /^[0-9]+$/ || oct[i]>255) return -1
                                    number=number*256+oct[i]
                                }
                                return number
                            }
                            BEGIN {
                                base=ipnum(ip)
                                if (base<0 || mask !~ /^[0-9]+$/ || mask<1 || mask>32) exit
                                size=2^(32-mask)
                            }
                            NF>=4 {
                                addr=ipnum($3)
                                if (addr<0 || addr==base || int(addr/size)!=int(base/size)) next
                                printf "TGEEK_NEIGH\t%s\t%s\tDHCP\n", tolower($2), $3
                                if ($4!="*") printf "TGEEK_LEASE\t%s\t%s\n", tolower($2), $4
                            }' "$leasefile"
                    fi
                )
                printf '%s\n' "$lan_neighbors"
            fi
            path=/sys/class/net/$l3
            { read -r index < "$path/ifindex"; } 2>/dev/null
            { read -r rx < "$path/statistics/rx_bytes"; } 2>/dev/null
            { read -r tx < "$path/statistics/tx_bytes"; } 2>/dev/null
            ;;
    esac
    case "$device" in
        ''|*[!a-zA-Z0-9_.:-]*) ;;
        *)
            for port in "/sys/class/net/$device/brif/"*; do
                [ -e "$port" ] || continue
                members="${members:+$members, }${port##*/}"
            done
            ;;
    esac
    printf 'TGEEK_IF\t%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\n' \
        "$iface" "$device" "$l3" "$up" "$age" "$index" "$rx" "$tx" "$members"
done
# Read connection counters only when the kernel already has accounting enabled.
flow_acct=/proc/sys/net/netfilter/nf_conntrack_acct
if [ "$(cat "$flow_acct" 2>/dev/null)" = 1 ] && [ -r /proc/net/nf_conntrack ]; then
    printf 'TGEEK_FLOW_READY\n'
    # Skip router-local sessions and entries without both counters.
    local_addresses=$(ip -o addr show 2>/dev/null | awk '$3 == "inet" || $3 == "inet6" {sub(/\/.*/, "", $4); print $4}')
    awk -v addresses="$local_addresses" -v neighbors="$lan_neighbors" '
        BEGIN {
            n=split(addresses, addr, /[[:space:]]+/)
            for (i=1;i<=n;i++) localip[addr[i]]=1
            n=split(neighbors, lines, /\n/)
            for (i=1;i<=n;i++) {
                split(lines[i], fields, /\t/)
                if (fields[3] != "") lanip[fields[3]]=1
            }
        }
        {
            count=0; original=""; reply=""; key=""; first=""; second=""
            for (i=1;i<=NF;i++) {
                if ($i ~ /^src=/) {
                    count++
                    if (count==1) original=substr($i,5)
                    if (count==2) reply=substr($i,5)
                }
                if ($i ~ /^(src|dst|sport|dport|id|type|code|zone)=/) key=key "|" $i
                if ($i ~ /^bytes=/ && count==1) first=substr($i,7)
                if ($i ~ /^bytes=/ && count==2) second=substr($i,7)
            }
            if (count==2 && ((original in lanip) != (reply in lanip)) && !(original in localip) && !(reply in localip) &&
                first ~ /^[0-9]+$/ && second ~ /^[0-9]+$/)
                printf "TGEEK_FLOW\t%s\t%s\t%s\t%s\t%s\n", $3 key, original, reply, first, second
        }' /proc/net/nf_conntrack
fi
for path in /sys/class/net/*; do
    [ -e "$path/device" ] || continue
    driver=$(readlink "$path/device/driver" 2>/dev/null) || driver=
    [ "${driver##*/}" != virtio_net ] || continue
    carrier= speed= duplex=
    { read -r carrier < "$path/carrier"; } 2>/dev/null
    if [ "$carrier" = 1 ]; then
        { read -r speed < "$path/speed"; } 2>/dev/null
        { read -r duplex < "$path/duplex"; } 2>/dev/null
    fi
    printf 'TGEEK_PORT\t%s\t%s\t%s\t%s\n' "${path##*/}" "$carrier" "$speed" "$duplex"
done
if [ -f /etc/tgeek-pve-monitor.enabled ]; then
    if data=$(unset http_proxy https_proxy HTTP_PROXY HTTPS_PROXY all_proxy ALL_PROXY; timeout 4 wget -q -O - http://192.168.2.254:18765/metrics 2>/dev/null); then
        printf 'TGEEK_PVE\t%s\n' "$data"
    else
        printf 'TGEEK_PVE\tERROR\n'
    fi
fi
SENSOR
cat > "$stage/view" <<'VIEW'
'use strict';
'require baseclass';
'require fs';

const readSensors = '/usr/libexec/tgeek-panel-sensors';

function parseSensors(output) {
    const readings = { packages: [], cores: [], amd: [], boards: [], drives: [], nics: [], soc: [], sata: [] };
    for (const block of output.trim().split(/\n\s*\n/)) {
        const [chip, ...lines] = block.trim().split('\n');
        for (const line of lines) {
            const match = line.match(/^\s*([^:]+):\s*([+-]?\d+(?:\.\d+)?)\s*(?:[°*]\s*)?C\b/);
            if (!match) continue;
            const label = match[1].trim();
            const limit = line.match(/\bcrit\s*=\s*([+-]?\d+(?:\.\d+)?)\s*(?:[°*]\s*)?C\b/);
            const item = { chip, label, value: Number(match[2]), critical: limit ? Number(limit[1]) : null };
            if (/^coretemp-/.test(chip) && /^Package id \d+$/.test(label))
                readings.packages.push(item);
            else if (/^coretemp-/.test(chip) && /^Core \d+$/.test(label))
                readings.cores.push(item);
            else if (/^k10temp-/.test(chip) && /^(Tdie|Tctl)$/.test(label))
                readings.amd.push(item);
            else if (/^nvme-/.test(chip) && label === 'Composite')
                readings.drives.push(item);
            else if (/^soc_dts\d+-/.test(chip) && label === 'temp1')
                readings.soc.push(item);
            else if (/^sata-smart-sd[a-z]+$/.test(chip) && label === 'Temperature')
                readings.sata.push(item);
            else if (/^r8169.*-mdio-/.test(chip) && label === 'temp1')
                readings.nics.push(item);
            else if ((/^acpitz-/.test(chip) && label === 'temp1') || /^(motherboard(?: temp(?:erature)?)?|mainboard|system(?: temp(?:erature)?)?|systin|board temp(?:erature)?)$/i.test(label))
                readings.boards.push(item);
        }
    }
    for (const key of Object.keys(readings)) {
        const preferred = readings[key].filter(item => !item.chip.includes('-hwmon-'));
        if (preferred.length) readings[key] = preferred;
    }
    return readings;
}

const formatTemp = value => value.toFixed(1) + ' °C';

function card(title, readings) {
    return E('section', { class: 'tgeek-card' }, [
        E('h3', {}, title),
        ...(readings.length ? readings.map(item => {
            const critical = item.critical !== null && item.value >= item.critical;
            return E('div', { class: 'tgeek-reading' }, [
                E('strong', {}, formatTemp(item.value)),
                E('small', {}, item.chip + ' · ' + item.label),
                ...(critical ? [E('span', { class: 'tgeek-alert' },
                    '达到临界温度 ' + formatTemp(item.critical))] : [])
            ]);
        }) : [E('p', {}, '未读取到')])
    ]);
}

function chart(samples) {
    if (samples.length < 2) return E('p', {}, '等待更多温度采样…');
    const canvas = E('canvas', {
        width: 720, height: 220, style: 'width:100%;height:auto',
        'aria-label': '最近十次温度采样，横轴为时间，纵轴为摄氏度'
    });
    const ctx = canvas.getContext('2d');
    if (!ctx) return canvas;
    const values = samples.filter(sample => sample.value !== null).map(sample => sample.value);
    if (!values.length) return E('p', {}, '等待有效温度采样…');
    const min = Math.floor(Math.min(...values)) - 2;
    const max = Math.ceil(Math.max(...values)) + 2;
    const start = samples[0].time;
    const duration = Math.max(1, samples[samples.length - 1].time - start);
    const x = time => 66 + 592 * (time - start) / duration;
    const y = value => 166 - 138 * (value - min) / (max - min);

    ctx.font = '14px sans-serif';
    ctx.fillStyle = '#64748b';
    ctx.strokeStyle = '#94a3b8';
    ctx.textAlign = 'right';
    for (let i = 0; i <= 4; i++) {
        const value = min + (max - min) * i / 4;
        const row = y(value);
        ctx.beginPath();
        ctx.moveTo(66, row);
        ctx.lineTo(658, row);
        ctx.stroke();
        ctx.fillText(value.toFixed(1) + '°C', 60, row + 5);
    }
    ctx.strokeStyle = '#1689c5';
    ctx.lineWidth = 2;
    ctx.beginPath();
    let connected = false;
    for (const sample of samples) {
        if (sample.value === null) {
            connected = false;
            continue;
        }
        if (connected) ctx.lineTo(x(sample.time), y(sample.value));
        else ctx.moveTo(x(sample.time), y(sample.value));
        connected = true;
    }
    ctx.stroke();
    ctx.fillStyle = '#1689c5';
    for (const sample of samples) {
        if (sample.value === null) continue;
        ctx.beginPath();
        ctx.arc(x(sample.time), y(sample.value), 3, 0, 2 * Math.PI);
        ctx.fill();
    }
    ctx.fillStyle = '#64748b';
    ctx.textAlign = 'center';
    ctx.fillText(new Date(start).toLocaleTimeString(), 66, 195);
    ctx.fillText(new Date(start + duration).toLocaleTimeString(), 658, 195);
    return canvas;
}

function networkSample(output, previous) {
    const timeLine = output.match(/^TGEEK_TIME\t(\d+(?:\.\d+)?)$/m);
    const time = timeLine ? Number(timeLine[1]) : null;
    const interfaces = [];
    const ports = [];
    const counters = {};
    for (const line of output.split('\n')) {
        const [type, ...fields] = line.split('\t');
        if (type === 'TGEEK_PORT') {
            const [name, carrier, speed, duplex] = fields;
            ports.push([name, carrier === '1' ? '已连接' : carrier === '0' ? '未连接' : '未知',
                Number(speed) > 0 ? speed + ' Mbps' : '—',
                duplex === 'full' ? '全双工' : duplex === 'half' ? '半双工' : '—']);
        } else if (type === 'TGEEK_IF') {
            const [name, device, l3, up, age, index, rx, tx, members] = fields;
            let down = '—';
            let upload = '—';
            if (up === 'true' && time !== null && index && /^\d+$/.test(rx) && /^\d+$/.test(tx)) {
                const current = { time, device, l3, index, age: age ? Number(age) : null, rx: Number(rx), tx: Number(tx) };
                counters[name] = current;
                const old = previous[name];
                if (old && old.device === device && old.l3 === l3 && old.index === index &&
                    (current.age === null || old.age === null || current.age >= old.age) &&
                    current.rx >= old.rx && current.tx >= old.tx && time > old.time) {
                    const factor = 8 / ((time - old.time) * 1e6);
                    down = ((current.rx - old.rx) * factor).toFixed(2);
                    upload = ((current.tx - old.tx) * factor).toFixed(2);
                }
            }
            interfaces.push([name.toUpperCase(), device ? device + (members ? '（' + members + '）' : '') : '—',
                l3 || '—', up === 'true' ? '已启用' : '未启用', down, upload]);
        }
    }
    return { interfaces, ports, counters };
}

function networkTable(headers, rows) {
    return E('div', { style: 'overflow-x:auto' }, E('table', { class: 'table' }, [
        E('tr', { class: 'tr table-titles' }, headers.map(label => E('th', { class: 'th' }, label))),
        ...rows.map(row => E('tr', { class: 'tr' }, row.map(value => E('td', { class: 'td' }, value))))
    ]));
}

function deviceRates(output, owners, state) {
    const timeMatch = output.match(/^TGEEK_TIME\t(\d+(?:\.\d+)?)$/m);
    const time = timeMatch ? Number(timeMatch[1]) : null;
    const ready = time !== null && output.split('\n').includes('TGEEK_FLOW_READY');
    const elapsed = state.time === null || !ready ? 0 : time - state.time;
    const rates = new Map();
    const flows = new Map();
    for (const line of output.split('\n')) {
        if (!line.startsWith('TGEEK_FLOW\t')) continue;
        const [, key, source, reply, sent, received] = line.split('\t');
        const a = owners.get(source);
        const b = owners.get(reply);
        if (Boolean(a) === Boolean(b)) continue;
        const mac = a || b;
        const up = Number(a ? sent : received);
        const down = Number(a ? received : sent);
        flows.set(key, { mac, up, down });
        const old = state.flows.get(key);
        if (elapsed <= 0 || !old || old.mac !== mac || up < old.up || down < old.down) continue;
        const totals = rates.get(mac) || [0, 0];
        totals[0] += down - old.down;
        totals[1] += up - old.up;
        rates.set(mac, totals);
    }
    state.time = ready ? time : null;
    state.flows = flows;
    return { ready, elapsed, rates };
}

function lanDevices(output, flowState) {
    const names = new Map();
    const devices = new Map();
    for (const line of output.split('\n')) {
        const [type, key, value, status] = line.split('\t');
        if (type === 'TGEEK_LEASE') names.set(key, value);
        if (type !== 'TGEEK_NEIGH') continue;
        const device = devices.get(key) || { mac: key, ips: new Set(), reachable: false };
        device.ips.add(value);
        device.reachable ||= status === 'REACHABLE';
        device.neighbor ||= status !== 'DHCP';
        devices.set(key, device);
    }
    const owners = new Map();
    for (const device of devices.values()) {
        for (const ip of device.ips) owners.set(ip, device.mac);
    }
    const { ready, elapsed, rates } = deviceRates(output, owners, flowState);
    const rows = [...devices.values()].sort((a, b) => {
        const total = device => (rates.get(device.mac) || [0, 0]).reduce((sum, bytes) => sum + bytes, 0);
        return total(b) - total(a) || Number(b.reachable) - Number(a.reachable) || a.mac.localeCompare(b.mac);
    }).map(device => [
        names.get(device.mac) || '—', [...device.ips].join(', '), device.mac,
        device.reachable ? '近期可达' : device.neighbor ? '邻居缓存' : 'DHCP 租约',
        ...(elapsed > 0 ? (rates.get(device.mac) || [0, 0]).map(bytes =>
            (bytes * 8 / (elapsed * 1e6)).toFixed(2)) : ['—', '—'])
    ]);
    return { rows, ready, elapsed };
}

function trafficGraph(samples) {
    if (samples.length < 2) return E('p', {}, '等待流量采样…');
    const values = samples.flatMap(sample => sample.rates || []);
    if (!values.length) return E('p', {}, '当前暂无速率数据。');
    const max = Math.max(1, ...values);
    const canvas = E('canvas', { width: 640, height: 120, style: 'width:100%;height:auto',
        'aria-label': '实时接收与发送流量趋势' });
    const ctx = canvas.getContext('2d');
    if (!ctx) return canvas;
    ctx.strokeStyle = '#a1a1aa';
    ctx.fillStyle = '#71717a';
    ctx.font = '12px sans-serif';
    for (const y of [15, 100]) {
        ctx.beginPath();
        ctx.moveTo(54, y);
        ctx.lineTo(628, y);
        ctx.stroke();
    }
    ctx.fillText(max.toFixed(1), 2, 19);
    ctx.fillText('0 Mbps', 2, 104);
    ['#1689c5', '#db772c'].forEach((color, direction) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        let connected = false;
        samples.forEach((sample, index) => {
            if (!sample.rates) {
                connected = false;
                return;
            }
            const x = 54 + 574 * index / (samples.length - 1);
            const y = 100 - 85 * sample.rates[direction] / max;
            if (connected) ctx.lineTo(x, y);
            else ctx.moveTo(x, y);
            connected = true;
        });
        ctx.stroke();
    });
    return canvas;
}

function networkDetails(output, network, history, flowState) {
    const { rows: devices, ready, elapsed } = lanDevices(output, flowState);
    const activeNames = new Set(network.interfaces.map(row => row[0]));
    for (const name of Object.keys(history)) {
        if (!activeNames.has(name)) delete history[name];
    }
    const graphs = network.interfaces.map(([name, , , , rx, tx]) => {
        const samples = history[name] || (history[name] = []);
        samples.push({ rates: rx === '—' || tx === '—' ? null : [Number(rx), Number(tx)] });
        if (samples.length > 12) samples.shift();
        return E('div', { class: 'tgeek-card' }, [
            E('h4', {}, name),
            E('p', {}, '接收 ' + rx + ' · 发送 ' + tx + ' Mbps'),
            trafficGraph(samples)
        ]);
    });
    return [
        ...(graphs.length ? [
            E('h4', {}, '实时流量趋势'),
            E('p', {}, '蓝色为接收，橙色为发送 · 最近 12 次采样'),
            E('div', { class: 'tgeek-cards' }, graphs)
        ] : []),
        E('details', { class: 'tgeek-box', 'data-tgeek-lan': '1',
            ...(document.querySelector('details[data-tgeek-lan][open]') ? { open: '' } : {})
        }, [
            E('summary', {}, '局域网设备 · 已发现 ' + devices.length + ' 台'),
            E('p', {}, '来自 LAN 邻居缓存、IPv4 ARP 和主 IPv4 网段的 DHCP 租约。发现记录可能包含离线设备。'),
            E('p', {}, !ready ? '逐设备速率未启用或当前不可用。' :
                elapsed <= 0 ? '等待下一次速率采样…' : '速率来自两次采样都存在的路由连接。短连接、分载或代理流量可能漏计。'),
            ...(devices.length ? [networkTable(['设备名', 'IP 地址', 'MAC 地址', '发现状态', '下载 Mbps', '上传 Mbps'], devices)] :
                [E('p', {}, '目前没有可用的 LAN 邻居或 DHCP 租约记录。')])
        ])
    ];
}

function pvePanel(output, state, now) {
    const line = (output || '').split('\n').find(row => row.startsWith('TGEEK_PVE\t'));
    if (!line && (output !== null || !state.series)) {
        state.series = '';
        state.samples = [];
        return [];
    }
    let data = null;
    try {
        if (line) data = JSON.parse(line.slice('TGEEK_PVE\t'.length));
    } catch (error) {
        // A failed request leaves a gap in the trend.
    }
    const valid = data && typeof data.host === 'string' &&
        typeof data.sensors === 'string' && Array.isArray(data.ports);
    const { packages, cores, boards, drives } = parseSensors(valid ? data.sensors : '');
    const primary = packages.find(item => item.label === 'Package id 0') || packages[0];
    if (primary) {
        const key = data.host + ' · ' + primary.chip + ' · ' + primary.label;
        if (state.series !== key) state.samples = [];
        state.series = key;
    }
    if (state.series) {
        state.samples.push({ time: now, value: primary ? primary.value : null });
        if (state.samples.length > 10) state.samples.shift();
    }
    const trend = state.series ? [E('section', { class: 'tgeek-box' }, [
        E('h4', {}, 'PVE CPU 封装温度趋势'),
        E('p', {}, state.series + ' · 最近 10 次采样'),
        chart(state.samples)
    ])] : [];
    if (!valid) {
        return [E('section', { class: 'tgeek-box' }, [
            E('h3', {}, 'PVE 宿主机'),
            E('p', {}, '数据暂不可用或已过期。'),
            ...trend
        ])];
    }
    const rows = data.ports.map(port => [
        port.name, port.bridge || '—',
        port.carrier === '1' ? '已连接' : port.carrier === '0' ? '未连接' : '未知',
        Number(port.speed) > 0 ? port.speed + ' Mbps' : '—',
        port.duplex === 'full' ? '全双工' : port.duplex === 'half' ? '半双工' : '—'
    ]);
    return [E('section', { class: 'tgeek-box' }, [
        E('h3', {}, 'PVE 宿主机 · ' + data.host),
        E('div', { class: 'tgeek-cards' }, [
            card('CPU 封装', packages),
            card('主板 / ACPI', boards),
            card('NVMe', drives)
        ]),
        ...(cores.length ? [E('details', { class: 'tgeek-box', 'data-tgeek-pve-cores': '1',
            ...(document.querySelector('details[data-tgeek-pve-cores][open]') ? { open: '' } : {})
        }, [
            E('summary', {}, 'PVE CPU 核心详情 · ' + cores.length + ' 个测点'),
            E('div', { class: 'tgeek-cards' }, cores.map(item => card(item.label, [item])))
        ])] : []),
        ...trend,
        E('h4', {}, 'PVE 物理网口'),
        ...(rows.length ? [networkTable(['网口', '网桥', '链路', '协商速率', '双工'], rows)] :
            [E('p', {}, '未读取到 PVE 物理网口。')])
    ])];
}

return baseclass.extend({
    title: '钛极科技 · 硬件与网络监控',
    samples: [],
    series: '',
    pveTrend: { series: '', samples: [] },
    counters: {},
    trafficHistory: {},
    flowState: { time: null, flows: new Map() },

    load() {
        return fs.exec(readSensors, []).then(result => {
            if (result.code !== 0) return null;
            return result.stdout || '';
        }).catch(() => null);
    },

    render(output) {
        const network = networkSample(output || '', this.counters);
        this.counters = network.counters;
        const { packages, cores, amd, boards, drives, nics, soc, sata } = parseSensors(output || '');
        const cpu = packages.length ? packages : amd;
        const coreAverage = cores.length ? {
            chip: 'CPU', label: '核心平均温度',
            value: cores.reduce((sum, core) => sum + core.value, 0) / cores.length,
            critical: null
        } : null;
        const primary = packages[0] || amd.find(item => item.label === 'Tdie') || amd[0] || coreAverage;
        const now = Date.now();
        if (primary) {
            const key = primary.chip + ' · ' + primary.label;
            if (this.series !== key) this.samples = [];
            this.series = key;
        }
        if (this.series) {
            this.samples.push({ time: now, value: primary ? primary.value : null });
            if (this.samples.length > 10) this.samples.shift();
        }

        let summary = 'CPU 核心详情';
        if (cores.length) {
            const values = cores.map(item => item.value);
            const hottest = cores.reduce((a, b) => a.value >= b.value ? a : b);
            const spread = hottest.value - Math.min(...values);
            const average = values.reduce((sum, value) => sum + value, 0) / values.length;
            summary += ' · ' + cores.length + ' 个测点 · 最高 ' + formatTemp(hottest.value) +
                ' · 平均 ' + formatTemp(average) + ' · 温差 ' + formatTemp(spread) +
                (spread > 0 ? ' · 最热 ' + hottest.chip + ' ' + hottest.label : '');
        }

        const localCards = [
            ...(cpu.length ? [card(packages.length ? 'CPU 封装' : 'AMD CPU 温度', cpu)] : []),
            ...(!cpu.length && coreAverage ? [card('CPU 核心平均', [coreAverage])] : []),
            ...(soc.length ? [card('SoC 温度', soc)] : []),
            ...(sata.length ? [card('SATA 固态 · SMART', sata)] : []),
            ...(boards.length ? [card('主板 / ACPI', boards)] : []),
            ...(drives.length ? [card('NVMe', drives)] : []),
            ...(nics.length ? [card('网卡温度', nics)] : [])
        ];
        return E('div', { class: 'tgeek-panel' }, [
            E('style', {}, [
                '.tgeek-panel .tgeek-meta{display:flex;flex-wrap:wrap;align-items:center;gap:12px;margin-bottom:16px}',
                '.tgeek-panel .tgeek-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,190px),1fr));gap:12px}',
                '.tgeek-panel .tgeek-card,.tgeek-panel .tgeek-box{border:1px solid rgba(128,128,128,.35);border-radius:8px;padding:14px;min-width:0}',
                '.tgeek-panel .tgeek-box{margin-top:14px}',
                '.tgeek-panel .tgeek-card h3{margin:0 0 8px}',
                '.tgeek-panel .tgeek-reading{display:flex;flex-direction:column;gap:3px;overflow-wrap:anywhere}',
                '.tgeek-panel .tgeek-reading strong{font-size:1.65em;font-variant-numeric:tabular-nums}',
                '.tgeek-panel .tgeek-reading + .tgeek-reading{margin-top:10px}',
                '.tgeek-panel .tgeek-alert{color:#d04731;font-weight:bold}',
                '.tgeek-panel summary{cursor:pointer;font-weight:600}',
                '.tgeek-panel details[open] summary{margin-bottom:12px}',
                '.tgeek-panel footer{margin-top:18px}'
            ].join('\n')),
            ...(localCards.length || cores.length ? [
                E('p', { class: 'tgeek-meta' }, '本机温度 · 最近采样 ' + new Date(now).toLocaleTimeString()),
                E('div', { class: 'tgeek-cards' }, localCards)
            ] : []),
            ...(this.series ? [E('section', { class: 'tgeek-box' }, [
                E('h3', {}, 'CPU 温度趋势'),
                E('p', {}, this.series + ' · 最近 10 次采样'),
                chart(this.samples)
            ])] : []),
            ...(cores.length ? [E('details', { class: 'tgeek-box', 'data-tgeek-cores': '1',
                ...(document.querySelector('details[data-tgeek-cores][open]') ? { open: '' } : {})
            }, [
                E('summary', {}, summary),
                E('div', { class: 'tgeek-cards' }, cores.map(item =>
                    card(item.label.replace(/^Core /, '核心 '), [item])))
            ])] : []),
            E('section', { class: 'tgeek-box' }, [
                E('h3', {}, '网络接口 · 实时带宽'),
                ...(network.interfaces.length ? [networkTable(
                    ['接口', '底层设备', '流量设备', '状态', '接收 Mbps', '发送 Mbps'],
                    network.interfaces
                )] : [E('p', {}, '未读取到接口状态。')]),
                E('p', {}, 'WAN 接收为下载、发送为上传。LAN 统计所列设备的收发，速率按相邻两次采样计算。'),
                ...(network.ports.length ? [
                    E('h4', {}, '物理网口 · 链路协商'),
                    networkTable(['网口', '链路', '协商速率', '双工'], network.ports)
                ] : []),
                ...networkDetails(output || '', network, this.trafficHistory, this.flowState)
            ]),
            ...pvePanel(output, this.pveTrend, now)
        ]);
    }
});
VIEW

mkdir "$stage/original"
for path in $view $sensor $acl $menu $old_view; do
    if [ -f "$path" ]; then cp -p "$path" "$stage/original/${path##*/}"; fi
done
mkdir -p /usr/libexec
if [ ! -d "$state" ]; then
    mkdir -m 700 "$state"
    new_state=1
fi
rollback=1
chmod 644 "$stage/acl" "$stage/view"
chmod 755 "$stage/sensor"
mv "$stage/sensor" "$sensor"
mv "$stage/acl" "$acl"
mv "$stage/view" "$view"
rm -f "$menu" "$old_view"
if [ -f "$legacy" ]; then
    had_legacy=1
    mv "$legacy" "$state/custom.lua"
fi
if [ -f "$legacy_include" ]; then
    had_include=1
    mv "$legacy_include" "$state/15_cputiji.js"
fi
reload_panel
# Wait for rpcd to register its session object after restart.
for attempt in 1 2 3 4 5; do
    ubus -t 2 list session 2>/dev/null | grep -qx session && break
    sleep 1
done
audit_panel_access || fail '匿名权限检查失败，正在回滚面板安装。'
rollback=0
if [ "$pve_requested" = 1 ]; then touch "$pve_flag"; fi
echo '安装完成。请重新登录 LuCI，打开 状态 → 概况。'
