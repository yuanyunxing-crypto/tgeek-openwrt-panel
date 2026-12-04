#!/bin/sh
# TGEEK application ranking frontend fix, shared by OpenWrt 24/25.
set -eu
[ "$(id -u)" = 0 ] || { echo '请使用 root 执行'; exit 1; }
version=$(cat /usr/share/tgeek-panel/version 2>/dev/null || true)
case "$version" in
  1.6.8-*|1.6.9-*) ;;
  1.7.0-*) echo '已安装 1.7.0，无需此补丁；请强制刷新浏览器。'; exit 0 ;;
  *) echo "当前面板版本 $version 不在补丁适用范围，请安装完整 1.7.0 包。"; exit 1 ;;
esac
command -v curl >/dev/null || { echo '缺少 curl'; exit 1; }
command -v sha256sum >/dev/null || { echo '缺少 sha256sum'; exit 1; }
work=$(mktemp -d /tmp/tgeek-scroll-fix.XXXXXX)
backup=/root/tgeek-panel-backups/frontend-1.7.0-$(date +%Y%m%d-%H%M%S)-$$
started=0
success=0
paths='www/luci-static/resources/tgeek/overview.js
www/luci-static/resources/tgeek/panel.js
www/luci-static/resources/view/tgeek/dashboard.js'
cleanup() {
  task_status=$?
  if [ "$started" = 1 ] && [ "$success" = 0 ]; then
    for path in $paths; do cp -p "$backup/$path" "/$path" || true; done
    echo '应用失败，已尝试恢复备份。'
  fi
  rm -rf "$work"
  return "$task_status"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
base=https://raw.githubusercontent.com/yuanyunxing-crypto/tgeek-openwrt-panel/cfa12ef45620352bf0ee2b5599cfda05f009e4a2/source/root
for path in $paths; do
  [ -f "/$path" ] || { echo "缺少现有文件 /$path"; exit 1; }
  mkdir -p "$work/$(dirname "$path")"
  curl -4 -fL --connect-timeout 10 --max-time 120 "$base/$path" -o "$work/$path"
done
cat > "$work/SHA256SUMS" <<'SUMS'
f40ff02313d80b606f00c234187376c7396d47ef40df1b1632a1c72b561faa52  www/luci-static/resources/tgeek/overview.js
d4ac2d636ddf0e2d82b850b3eb7e14d1d42b1403ca39bd6a360058e5d61751fa  www/luci-static/resources/tgeek/panel.js
995816a0ca3144dd7cbd8e2ef5b9fd3a38e708c189305e4f2a7b2c0d418573ce  www/luci-static/resources/view/tgeek/dashboard.js
SUMS
(cd "$work" && sha256sum -c SHA256SUMS)
for path in $paths; do
  mkdir -p "$backup/$(dirname "$path")"
  cp -p "/$path" "$backup/$path"
done
cat > "$backup/restore.sh" <<'RESTORE'
#!/bin/sh
set -eu
backup=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
for path in www/luci-static/resources/tgeek/overview.js www/luci-static/resources/tgeek/panel.js www/luci-static/resources/view/tgeek/dashboard.js; do
  cp -p "$backup/$path" "/$path"
done
echo '已恢复前端文件，请强制刷新浏览器。'
RESTORE
chmod 700 "$backup/restore.sh"
started=1
for path in $paths; do cat "$work/$path" > "/$path"; done
success=1
echo '设备应用记录滚动修复已应用。请关闭旧面板标签页，重新打开并强制刷新。'
echo "回滚命令：sh $backup/restore.sh"
echo '补丁仅更新前端文件，包管理器记录的版本保持原值；后续安装 1.7.0 完整包即可统一版本。'

