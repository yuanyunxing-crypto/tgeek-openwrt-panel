# TGEEK Panel 1.9.82 正式版安装说明

## 本版修复

修复拓扑自动刷新期间链路短暂消失的问题。已有完整拓扑会继续显示，直到新一轮完整采集完成，再整体切换到新数据。采集期间仍可显示首次本机预览；自动流量采集策略不变。

## 下载与校验

Release：[TGEEK Panel 1.9.82](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/tag/v1.9.82)

- OpenWrt 24.10：`luci-app-tgeek-panel_1.9.82-1_all.ipk`
- OpenWrt 25.x：`luci-app-tgeek-panel-1.9.82-r1.apk`

```sh
grep -F '  luci-app-tgeek-panel_1.9.82-1_all.ipk' SHA256SUMS | sha256sum -c -
grep -F '  luci-app-tgeek-panel-1.9.82-r1.apk' SHA256SUMS | sha256sum -c -
```

## OpenWrt 24.10（IPK）

```sh
cd /tmp
pkg='luci-app-tgeek-panel_1.9.82-1_all.ipk'
base='https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.82'
curl -fL --retry 3 --connect-timeout 10 --max-time 180 -o "$pkg" "$base/$pkg"
curl -fL --retry 3 --connect-timeout 10 --max-time 60 -o SHA256SUMS "$base/SHA256SUMS"
grep -F "  $pkg" SHA256SUMS | sha256sum -c -
opkg install "/tmp/$pkg"
/etc/init.d/rpcd restart
cat /usr/share/tgeek-panel/version
```

## OpenWrt 25.x（APK）

```sh
cd /tmp
pkg='luci-app-tgeek-panel-1.9.82-r1.apk'
base='https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.82'
curl -fL --retry 3 --connect-timeout 10 --max-time 180 -o "$pkg" "$base/$pkg"
curl -fL --retry 3 --connect-timeout 10 --max-time 60 -o SHA256SUMS "$base/SHA256SUMS"
grep -F "  $pkg" SHA256SUMS | sha256sum -c -
apk add --allow-untrusted "/tmp/$pkg"
/etc/init.d/rpcd restart
cat /usr/share/tgeek-panel/version
```

安装后关闭旧 LuCI 标签页，重新登录并强制刷新浏览器缓存。PVE Exporter 与 OpenWrt 面板分开安装；安装 PVE 宿主采集器请参阅 [PVE 安装总览](TGEEK-PVE-Install.md)。
