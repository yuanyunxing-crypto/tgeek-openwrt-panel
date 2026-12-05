#!/bin/sh
# Install the panel, then remove only the cancelled TGEEK Egress extension.
set -eu
[ "$(id -u)" = 0 ] || { echo '请使用 root 执行'; exit 1; }
HERE=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
if command -v apk >/dev/null 2>&1; then
    PKG=$HERE/luci-app-tgeek-panel-1.9.37-r1.apk
    [ -s "$PKG" ] || { echo '同目录缺少 APK'; exit 1; }
    apk add --allow-untrusted "$PKG"
    if apk info -e luci-app-tgeek-egress >/dev/null 2>&1; then apk del luci-app-tgeek-egress; fi
elif command -v opkg >/dev/null 2>&1; then
    PKG=$HERE/luci-app-tgeek-panel_1.9.37-1_all.ipk
    [ -s "$PKG" ] || { echo '同目录缺少 IPK'; exit 1; }
    opkg install "$PKG"
    if opkg status luci-app-tgeek-egress 2>/dev/null | grep -q '^Status:.* installed$'; then opkg remove luci-app-tgeek-egress; fi
else
    echo '未找到 apk/opkg'; exit 1
fi
/etc/init.d/rpcd restart
echo '自动拓扑已加入主面板；原出口匹配扩展保持取消。请关闭旧标签页，重新登录并强制刷新。'
