# TGEEK Panel 1.9.81 正式版安装说明

## 本版修复

修复自动流量扫描刚好启动时可能拖住 LuCI RPC 的问题：后台扫描启动器现在关闭继承的输出管道，RPC 立即返回最近一次完整快照。流量继续自动采集，不需要手动刷新。采集仍按需单实例运行，最短启动间隔 25 秒，单次最多运行 8 秒；没有新增常驻进程或 conntrack 事件监听器。拓扑采集周期保持不变。

## 下载与校验

Release：[TGEEK Panel 1.9.81](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/tag/v1.9.81)

- OpenWrt 24.10：`luci-app-tgeek-panel_1.9.81-1_all.ipk`
- OpenWrt 25.x：`luci-app-tgeek-panel-1.9.81-r1.apk`

```sh
grep -F '  luci-app-tgeek-panel_1.9.81-1_all.ipk' SHA256SUMS | sha256sum -c -
grep -F '  luci-app-tgeek-panel-1.9.81-r1.apk' SHA256SUMS | sha256sum -c -
```

## OpenWrt 24.10（IPK）

```sh
cd /tmp
pkg='luci-app-tgeek-panel_1.9.81-1_all.ipk'
base='https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.81'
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
pkg='luci-app-tgeek-panel-1.9.81-r1.apk'
base='https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.81'
curl -fL --retry 3 --connect-timeout 10 --max-time 180 -o "$pkg" "$base/$pkg"
curl -fL --retry 3 --connect-timeout 10 --max-time 60 -o SHA256SUMS "$base/SHA256SUMS"
grep -F "  $pkg" SHA256SUMS | sha256sum -c -
apk add --allow-untrusted "/tmp/$pkg"
/etc/init.d/rpcd restart
cat /usr/share/tgeek-panel/version
```

安装后关闭旧 LuCI 标签页，重新登录并强制刷新浏览器缓存。PVE Exporter 与 OpenWrt 面板分开安装；安装 PVE 宿主采集器请参阅 [PVE 安装总览](TGEEK-PVE-Install.md)。
