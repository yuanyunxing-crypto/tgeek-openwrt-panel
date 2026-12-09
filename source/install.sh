#!/bin/sh
# Install TGEEK Panel 1.9.101.
set -eu
[ "$(id -u)" = 0 ] || { echo '请使用 root 执行'; exit 1; }
HERE=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
if command -v apk >/dev/null 2>&1; then
    PKG=$HERE/luci-app-tgeek-panel-1.9.101-r1.apk
    [ -s "$PKG" ] || { echo '同目录缺少 APK'; exit 1; }
    apk add --allow-untrusted "$PKG"
elif command -v opkg >/dev/null 2>&1; then
    PKG=$HERE/luci-app-tgeek-panel_1.9.101-1_all.ipk
    [ -s "$PKG" ] || { echo '同目录缺少 IPK'; exit 1; }
    opkg install "$PKG"
else
    echo '未找到 apk/opkg'; exit 1
fi
/etc/init.d/rpcd restart
echo '面板安装完成。请关闭旧标签页，重新登录并强制刷新。'

