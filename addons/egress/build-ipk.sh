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
OUT=${1:-$PWD}
mkdir -p "$OUT"
OUT=$(cd "$OUT" && pwd)
STAGE=$(mktemp -d)
trap 'rm -rf "$STAGE"' EXIT INT TERM
cp -a root/. "$STAGE/"
# apk metadata is not needed by opkg; it belongs only to this package.
rm -f "$STAGE/lib/apk/packages/luci-app-tgeek-egress.conffiles" "$STAGE/lib/apk/packages/luci-app-tgeek-egress.conffiles_static"
mkdir "$STAGE/CONTROL"
cat > "$STAGE/CONTROL/control" <<'CONTROL'
Package: luci-app-tgeek-egress
Version: 0.1.0-1
Architecture: all
Maintainer: TGEEK
Section: luci
Priority: optional
Depends: luci-app-tgeek-panel, luci-base, rpcd-mod-file, lua, luci-lib-jsonc, coreutils-timeout, ip-full, curl
Description: TGEEK read-only automatic egress discovery and evidence-based routing inference
CONTROL
printf '%s\n' '/etc/config/tgeek_egress' > "$STAGE/CONTROL/conffiles"
cp scripts/post-install "$STAGE/CONTROL/postinst"
cp scripts/post-deinstall "$STAGE/CONTROL/postrm"
chmod 755 "$STAGE/CONTROL/postinst" "$STAGE/CONTROL/postrm"
sh scripts/ipkg-build "$STAGE" "$OUT"
