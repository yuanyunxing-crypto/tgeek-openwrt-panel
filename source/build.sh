#!/bin/sh
set -eu
cd "$(dirname "$0")"
# Build using apk-tools v3 with root/fakeroot ownership.
apk mkpkg --info 'name:luci-app-tgeek-panel' --info 'version:1.6.9-r1' \
 --info 'arch:noarch' --info 'maintainer:TGEEK' \
 --info 'description:TGEEK unified hardware network DNS and application overview' \
 --info 'depends:luci-base rpcd-mod-file jsonfilter ip-full coreutils-timeout smartmontools lua luci-lib-jsonc curl' \
 --script pre-install:scripts/pre-install --script pre-upgrade:scripts/pre-install \
 --script post-install:scripts/post-install --script post-upgrade:scripts/post-install \
 --script post-deinstall:scripts/post-deinstall \
 --files root --output luci-app-tgeek-panel-1.6.9-r1.apk
