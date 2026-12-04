#!/bin/sh
set -eu
cd "$(dirname "$0")"
OUT=${1:-$PWD}
mkdir -p "$OUT"
OUT=$(cd "$OUT" && pwd)
STAGE=$(mktemp -d)
trap 'rm -rf "$STAGE"' EXIT INT TERM
cp -a root/. "$STAGE/"
mkdir "$STAGE/CONTROL"
cat > "$STAGE/CONTROL/control" <<'CONTROL'
Package: luci-app-tgeek-panel
Version: 1.7.0-1
Architecture: all
Maintainer: TGEEK
Section: luci
Priority: optional
Depends: luci-base, rpcd-mod-file, jsonfilter, ip-full, coreutils-timeout, smartmontools, lua, luci-lib-jsonc, curl
Description: TGEEK dedicated read-only hardware network and application dashboard
CONTROL
cp scripts/pre-install "$STAGE/CONTROL/preinst"
cp scripts/post-install "$STAGE/CONTROL/postinst"
cp scripts/post-deinstall "$STAGE/CONTROL/postrm"
chmod 755 "$STAGE/CONTROL/preinst" "$STAGE/CONTROL/postinst" "$STAGE/CONTROL/postrm"
sh scripts/ipkg-build "$STAGE" "$OUT"
