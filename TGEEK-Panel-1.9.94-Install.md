# TGEEK Panel 1.9.94 正式版安装说明

## 本版修复

- 拓扑读取超过 20 秒时保留底层请求锁，避免请求仍在后台运行时再次点击造成重复请求；原请求结束后再按冷却时间重试。
- 面板整区刷新周期从 5 秒调整为 15 秒；CPU 独立采样仍为 15 秒。
- 保留 1.9.90 对 LuCI zh-cn 翻译控制器的兼容优化。
- PVE 采集仅在显式启用并设置 URL、Token 后运行。物理机 `pve_enabled=0` 且 URL/Token 未设置时不会请求 PVE。

## 关于 19.58 秒的 LuCI 首屏等待

DevTools 中 `GET /cgi-bin/luci/` 的约 19.58 秒等待发生在面板 JavaScript 执行前。1.9.94 同时保留了 1.9.90 的 LuCI 中文翻译接口优化，但不能仅凭该代码保证主文档 TTFB 已解决。升级后如果该请求仍约 20 秒，应继续检查 LuCI/uhttpd 主文档请求处理路径。

## 下载与校验

GitHub Release：[TGEEK Panel 1.9.94](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/tag/v1.9.94)

下载对应包和 `SHA256SUMS` 到路由器 `/tmp` 后，先校验再安装。

## OpenWrt 24.10（IPK）

```sh
cd /tmp
pkg='luci-app-tgeek-panel_1.9.94-1_all.ipk'
base='https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.94'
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
pkg='luci-app-tgeek-panel-1.9.94-r1.apk'
base='https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.94'
curl -fL --retry 3 --connect-timeout 10 --max-time 180 -o "$pkg" "$base/$pkg"
curl -fL --retry 3 --connect-timeout 10 --max-time 60 -o SHA256SUMS "$base/SHA256SUMS"
grep -F "  $pkg" SHA256SUMS | sha256sum -c -
apk add --allow-untrusted "/tmp/$pkg"
/etc/init.d/rpcd restart
cat /usr/share/tgeek-panel/version
```

升级后关闭旧 LuCI 标签页，重新登录并强制刷新浏览器缓存。安装会保留现有面板配置。

## 源码构建

在 `source` 目录内执行：

```sh
sh build-ipk.sh
sh build.sh
```

IPK 面向 OpenWrt 24.10 / opkg；APK 面向 OpenWrt 25.x / apk-tools v3。
