# TGEEK Panel 1.9.83 正式版安装说明

## 本版运行数据与清理策略

拓扑与流量采集缓存仅存放在 OpenWrt 的 `/var/run` 临时目录，设备重启后清空，不写入长期历史数据库。页面运行时每 10 分钟执行一次低频清理：删除超过 120 秒的无线来源缓存、孤儿采集工作目录和旧预览；删除超过 24 小时的拓扑快照。流量状态只保留最新完整快照，离线终端累计记录最多保留 24 小时，状态文件上限 8 MiB、报告上限 48 KiB。

终端标签、名称、图标、手动上级、无线来源地址和认证设置保存在 `/etc/tgeek-panel`，不会随采集缓存清理或设备重启删除。

## 下载与校验

Release：[TGEEK Panel 1.9.83](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/tag/v1.9.83)

- OpenWrt 24.10：`luci-app-tgeek-panel_1.9.83-1_all.ipk`
- OpenWrt 25.x：`luci-app-tgeek-panel-1.9.83-r1.apk`

```sh
grep -F '  luci-app-tgeek-panel_1.9.83-1_all.ipk' SHA256SUMS | sha256sum -c -
grep -F '  luci-app-tgeek-panel-1.9.83-r1.apk' SHA256SUMS | sha256sum -c -
```

## OpenWrt 24.10（IPK）

```sh
cd /tmp
pkg='luci-app-tgeek-panel_1.9.83-1_all.ipk'
base='https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.83'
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
pkg='luci-app-tgeek-panel-1.9.83-r1.apk'
base='https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.83'
curl -fL --retry 3 --connect-timeout 10 --max-time 180 -o "$pkg" "$base/$pkg"
curl -fL --retry 3 --connect-timeout 10 --max-time 60 -o SHA256SUMS "$base/SHA256SUMS"
grep -F "  $pkg" SHA256SUMS | sha256sum -c -
apk add --allow-untrusted "/tmp/$pkg"
/etc/init.d/rpcd restart
cat /usr/share/tgeek-panel/version
```

升级后关闭旧 LuCI 标签页，重新登录并强制刷新浏览器缓存。
