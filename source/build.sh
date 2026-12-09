#!/bin/sh
set -eu
if [ "$(id -u)" != 0 ]; then
    if command -v unshare >/dev/null 2>&1 && unshare -Ur true 2>/dev/null; then exec unshare -Ur sh "$0" "$@"; fi
    if command -v fakeroot >/dev/null 2>&1; then exec fakeroot sh "$0" "$@"; fi
    echo 'Build under root, fakeroot or an unprivileged user namespace.' >&2
    exit 1
fi
cd "$(dirname "$0")"
chmod 755 root/usr/libexec/tgeek-overview-oaf
chmod 600 root/etc/tgeek-panel/*.json
# Build using apk-tools v3 with root/fakeroot ownership.
apk mkpkg --info 'name:luci-app-tgeek-panel' --info 'version:1.9.100-r1' \
 --info 'arch:noarch' --info 'maintainer:TGEEK' \
 --info 'description:TGEEK unified hardware network DNS and application overview' \
 --info 'depends:luci-base rpcd-mod-file jsonfilter ip-full coreutils-timeout smartmontools lua luci-lib-jsonc curl' \
 --script pre-install:scripts/pre-install --script pre-upgrade:scripts/pre-install \
 --script post-install:scripts/post-install --script post-upgrade:scripts/post-install \
 --script post-deinstall:scripts/post-deinstall \
 --files root --output luci-app-tgeek-panel-1.9.100-r1.apk

