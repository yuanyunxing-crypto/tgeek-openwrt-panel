#!/bin/sh
set -eu
# Package metadata must name root, never the workstation's account.
if [ "$(id -u)" != 0 ]; then
    if command -v unshare >/dev/null 2>&1 && unshare -Ur true 2>/dev/null; then exec unshare -Ur sh "$0" "$@"; fi
    if command -v fakeroot >/dev/null 2>&1; then exec fakeroot sh "$0" "$@"; fi
    echo 'Build as root, under fakeroot, or with unprivileged user namespaces enabled.' >&2
    exit 1
fi
cd "$(dirname "$0")"
# Own apk conffile metadata follows OpenWrt's package-pack.mk format.
mkdir -p root/lib/apk/packages
printf '%s\n' '/etc/config/tgeek_egress' > root/lib/apk/packages/luci-app-tgeek-egress.conffiles
printf '/etc/config/tgeek_egress %s\n' "$(sha256sum root/etc/config/tgeek_egress | cut -d ' ' -f 1)" > root/lib/apk/packages/luci-app-tgeek-egress.conffiles_static
apk mkpkg --info 'name:luci-app-tgeek-egress' --info 'version:0.1.0-r1' \
 --info 'arch:noarch' --info 'maintainer:TGEEK' \
 --info 'description:Read-only automatic egress discovery and evidence-based routing inference for TGEEK Panel' \
 --info 'depends:luci-app-tgeek-panel luci-base rpcd-mod-file lua luci-lib-jsonc coreutils-timeout ip-full curl' \
 --script post-install:scripts/post-install --script post-upgrade:scripts/post-install \
 --script post-deinstall:scripts/post-deinstall \
 --files root --output luci-app-tgeek-egress-0.1.0-r1.apk
