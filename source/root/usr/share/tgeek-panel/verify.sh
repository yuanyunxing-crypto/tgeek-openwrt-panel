#!/bin/sh
set -eu
BACK=/usr/libexec/tgeek-panel-sensors
FRONT=/www/luci-static/resources/view/tgeek/dashboard.js
ACL=/usr/share/rpcd/acl.d/tgeek-panel.json
[ -f "$BACK" ] && [ -f "$FRONT" ] && [ -f "$ACL" ] || { echo 'FAIL: 安装文件不齐全'; exit 1; }
sh -n "$BACK"
VERSION_FILE=/usr/share/tgeek-panel/version
if [ -r "$VERSION_FILE" ] && IFS= read -r VERSION < "$VERSION_FILE" && [ -n "$VERSION" ]; then
    printf '===== TGEEK V%s 自检 =====\n' "$VERSION"
else
    printf '===== TGEEK 自检（安装版本未知） =====\n'
fi
TMP=$(mktemp /tmp/tgeek-verify.XXXXXX)
trap 'rm -f "$TMP"' EXIT INT TERM
if command -v timeout >/dev/null 2>&1; then
    timeout 20 "$BACK" > "$TMP" 2>&1 || { echo 'FAIL: 后端执行失败或超过20秒'; tail -n 10 "$TMP"; exit 1; }
else
    "$BACK" > "$TMP" 2>&1 || { echo 'FAIL: 后端执行失败'; exit 1; }
fi
awk -F '\t' '
$1=="TGEEK_WAN" {wan[$2]=1; count++}
$1=="TGEEK_IF" {ifs[$2]=1; l3[$2]=$4; printf "接口 %-16s 状态=%s 流量设备=%s\n",$2,$5,$4}
$1=="TGEEK_NEIGH" {neighbors++}
$1=="TGEEK_DEVICE_BYTES" {devices++}
END {
  for (name in wan) {
    if (!(name in ifs)) {print "FAIL: WAN缺少对应接口",name; failed=1}
    else if (l3[name] != "" && l3[name] != "-") distinct[l3[name]]=1
  }
  for (dev in distinct) unique++
  printf "WAN 逻辑接口: %d; 去重后流量设备: %d; 邻居记录: %d; 逐设备统计记录: %d\n", count+0,unique+0,neighbors+0,devices+0
  if (!count) print "注意: 未发现WAN，检查防火墙区域配置"
  if (failed) exit 1
}' "$TMP"
grep -q '^TGEEK_TIME' "$TMP" || { echo 'FAIL: 没有时间戳'; exit 1; }
grep -q '^TGEEK_IF' "$TMP" || { echo 'FAIL: 没有任何网络接口'; exit 1; }
echo "采集输出大小: $(wc -c < "$TMP") 字节"
echo '===== 内核温度原始测点（单位：毫摄氏度） ====='
if ! grep '^TGEEK_TEMP' "$TMP"; then
  echo '未读取到 hwmon/CPU thermal 原始测点；将尝试 sensors 文本或已配置的 PVE。'
fi
echo 'PASS: 后端结构自检通过。还需在 LuCI 浏览器中确认前端 RPC 权限及显示。'

PVE_ENABLED=$(uci -q get tgeek-panel.main.pve_enabled 2>/dev/null || echo 0)
if [ "$PVE_ENABLED" = 1 ]; then
  PVE_URL=$(uci -q get tgeek-panel.main.pve_url 2>/dev/null || :)
  echo "PVE 读取配置: $PVE_URL"
  if [ -z "$PVE_URL" ]; then
    echo 'WARNING: PVE 已启用但缺少地址'
  elif sed -n 's/^TGEEK_PVE[[:space:]]//p' "$TMP" | jsonfilter -e '@.host' 2>/dev/null | grep -q .; then
    echo 'PASS: 已通过配置的 Token 获取 PVE 数据'
  else
    echo 'WARNING: PVE 接口无法访问，检查 IP/端口/访问源 IP'
  fi
fi
