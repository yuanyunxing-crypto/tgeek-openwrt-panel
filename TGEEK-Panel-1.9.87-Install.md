# TGEEK Panel 1.9.87 正式版安装说明


## 本版采集稳定性补丁

- 完整传感器、接口和局域网设备快照存放在 OpenWrt 的 /var/run 原子缓存中；页面每 5 秒读取缓存并刷新接口 sysfs 计数器。完整采集后台启动，最多每 30 秒一次，并由 25 秒超时保护。快速刷新或页面跳转不会再把唯一一份完整数据留在浏览器请求中。
- 局域网终端累计流量基于有界 conntrack 扫描；速率差分窗口允许 90 秒，重复读取同一快照时保留最近一次有效速率，避免每 5 秒刷新后速率闪成“—”。
- OAF 7 优先通过 oaf_dashboard / oaf_app_record / oaf_app_filter 控制器文件正向识别；只有旧版 appfilter 控制器且不存在新版标记时才使用 OAF 6 本机适配器。

## 本版响应式与采集优化

- 修复 LuCI 可用宽度为 850–900px 时列布局坍缩、文字逐字换行的问题；900px 以下明确使用单列布局。
- 接口收发累计计数器每 5 秒仅读取 /sys/class/net/*/statistics，供实时速率计算。
- 完整传感器、接口状态和局域网邻居快照最多每 30 秒采集一次；拓扑发现沿用 60 秒周期；逐终端流量沿用有界缓存扫描。
- network.interface ubus 状态查询增加 1 秒超时，避免个别 RPC 卡住整轮采集。
- 修正 OAF 6 控制器识别，避免把 OAF 6 请求发到 OAF 7 专用 API。页面重载后，当前浏览器标签页会先显示 90 秒内的上次有效 OAF 结果，再在后台更新；该缓存不写入路由器磁盘。

浏览器网络面板里 luci/ 或 ubus/ 显示“已取消”，若发生在重新加载/跳转时，通常表示浏览器取消了旧页面请求，不等同于服务端返回错误。本版全量采集不再跟随页面请求同步执行；若不重载页面仍有超过 1 秒的接口查询失败，请保留失败请求的 URL、状态码和耗时用于进一步定位。

## 本版首屏优化

LuCI 先显示面板，再在后台启动传感器、流量和硬件信息读取；访问与应用监控的首轮 RPC 延后 1.5 秒，减少 OpenWrt 24 首次加载时 rpcd 请求拥堵。接口速率继续每 5 秒轻量刷新；传感器与局域网邻居完整采集周期见下文。

首屏仍优先渲染；本版通过拆分计数器采样和完整设备采集降低重复工作。

## OAF 兼容修复

首次打开「访问与应用监控」时，先识别设备上的 OAF 控制器版本：OAF 6.1.x 使用本机只读适配器，OAF 7 使用 dashboard API。避免旧版 OAF 接口收到新版 API 请求并返回 404，也不再等到下一轮刷新才取得 OAF6 数据。原有 15 秒监控刷新周期与采集超时保持不变。

应用监控仍每 15 秒刷新；接口速率每 5 秒采样，设备快照每 30 秒更新，拓扑每 60 秒更新。

## 本版运行数据与清理策略

拓扑与流量采集缓存仅存放在 OpenWrt 的 `/var/run` 临时目录，设备重启后清空，不写入长期历史数据库。页面运行时每 10 分钟执行一次低频清理：删除超过 120 秒的无线来源缓存、孤儿采集工作目录和旧预览；删除超过 24 小时的拓扑快照。流量状态只保留最新完整快照，离线终端累计记录最多保留 24 小时，状态文件上限 8 MiB、报告上限 48 KiB。

终端标签、名称、图标、手动上级、无线来源地址和认证设置保存在 `/etc/tgeek-panel`，不会随采集缓存清理或设备重启删除。

## 下载与校验

Release：[TGEEK Panel 1.9.87](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/tag/v1.9.87)

- OpenWrt 24.10：`luci-app-tgeek-panel_1.9.87-1_all.ipk`
- OpenWrt 25.x：`luci-app-tgeek-panel-1.9.87-r1.apk`

```sh
grep -F '  luci-app-tgeek-panel_1.9.87-1_all.ipk' SHA256SUMS | sha256sum -c -
grep -F '  luci-app-tgeek-panel-1.9.87-r1.apk' SHA256SUMS | sha256sum -c -
```

## OpenWrt 24.10（IPK）

```sh
cd /tmp
pkg='luci-app-tgeek-panel_1.9.87-1_all.ipk'
base='https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.87'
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
pkg='luci-app-tgeek-panel-1.9.87-r1.apk'
base='https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.87'
curl -fL --retry 3 --connect-timeout 10 --max-time 180 -o "$pkg" "$base/$pkg"
curl -fL --retry 3 --connect-timeout 10 --max-time 60 -o SHA256SUMS "$base/SHA256SUMS"
grep -F "  $pkg" SHA256SUMS | sha256sum -c -
apk add --allow-untrusted "/tmp/$pkg"
/etc/init.d/rpcd restart
cat /usr/share/tgeek-panel/version
```

升级后关闭旧 LuCI 标签页，重新登录并强制刷新浏览器缓存。
