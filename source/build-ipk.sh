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
OUT=${1:-$PWD}
mkdir -p "$OUT"
OUT=$(cd "$OUT" && pwd)
STAGE=$(mktemp -d)
trap 'rm -rf "$STAGE"' EXIT INT TERM
cp -a root/. "$STAGE/"
chmod 600 "$STAGE"/etc/tgeek-panel/*.json
mkdir "$STAGE/CONTROL"
cat > "$STAGE/CONTROL/control" <<'CONTROL'
Package: luci-app-tgeek-panel
Version: 1.9.100-1
Architecture: all
Maintainer: TGEEK
Section: luci
Priority: optional
Depends: luci-base, rpcd-mod-file, jsonfilter, ip-full, coreutils-timeout, smartmontools, lua, luci-lib-jsonc, curl
Description: TGEEK dedicated read-only hardware network and application dashboard
CONTROL
printf '/etc/tgeek-panel/switches.json\n/etc/tgeek-panel/access-points.json\n/etc/tgeek-panel/topology.json\n' > "$STAGE/CONTROL/conffiles"
cp scripts/pre-install "$STAGE/CONTROL/preinst"
cp scripts/post-install "$STAGE/CONTROL/postinst"
cp scripts/post-deinstall "$STAGE/CONTROL/postrm"
chmod 755 "$STAGE/CONTROL/preinst" "$STAGE/CONTROL/postinst" "$STAGE/CONTROL/postrm"
sh scripts/ipkg-build "$STAGE" "$OUT"

