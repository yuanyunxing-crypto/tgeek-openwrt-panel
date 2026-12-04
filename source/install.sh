#!/bin/sh
# Install main package first, remove obsolete addon only after successful upgrade.
set -eu
[ "$(id -u)" = 0 ] || { echo '请使用 root 执行'; exit 1; }
HERE=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
if command -v apk >/dev/null 2>&1; then
    PKG=$HERE/luci-app-tgeek-panel-1.6.9-r1.apk
    [ -s "$PKG" ] || { echo '同目录缺少 APK'; exit 1; }
    apk add --allow-untrusted "$PKG"
    if apk info -e luci-app-tgeek-flowmap >/dev/null 2>&1; then apk del luci-app-tgeek-flowmap; fi
elif command -v opkg >/dev/null 2>&1; then
    PKG=$HERE/luci-app-tgeek-panel_1.6.9-1_all.ipk
    [ -s "$PKG" ] || { echo '同目录缺少 IPK'; exit 1; }
    opkg install "$PKG"
    if opkg status luci-app-tgeek-flowmap 2>/dev/null | grep -q '^Status:.* installed'; then opkg remove luci-app-tgeek-flowmap; fi
else
    echo '未找到 apk/opkg'; exit 1
fi
/etc/init.d/rpcd restart
echo '独立监控面板安装完成。请退出登录，从 /cgi-bin/luci/ 重新登录并强制刷新。'
