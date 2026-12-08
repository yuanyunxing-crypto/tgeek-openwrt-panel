# TGEEK OpenWrt Panel

当前正式版 **1.9.86**，支持 OpenWrt 24.10（IPK）和 OpenWrt 25.x（APK）。

| 内容 | 说明 |
|---|---|
| OpenWrt 24.10 | [下载 1.9.86 IPK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.86/luci-app-tgeek-panel_1.9.86-1_all.ipk) |
| OpenWrt 25.x | [下载 1.9.86 APK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.86/luci-app-tgeek-panel-1.9.86-r1.apk) |
| Panel 安装说明 | [下载、校验与在线安装](TGEEK-Panel-1.9.86-Install.md) |
| PVE 安装总览 | [Panel 与 PVE 采集器安装流程](TGEEK-PVE-Install.md) |
| PVE Exporter 详细说明 | [TGEEK PVE Exporter 1.4.2](TGEEK-PVE-1.4.2-Install.md) |

1.9.86 修复 LuCI 可用宽度 850–900px 时的布局坍缩。接口累计计数器每 5 秒仅读 sysfs 更新，完整传感器和 LAN 邻居采集改为每 30 秒一次，拓扑仍为 60 秒；逐终端流量继续使用有界缓存。修正 OAF 6.1.x 能力检测，避免请求不存在的 OAF 7 API；浏览器标签页先显示 90 秒内上次有效数据，再后台更新。接口状态 ubus 查询限时 1 秒，不增加路由器常驻进程或持久采集缓存。

从 1.9.83–1.9.85 升级到 1.9.86 属正常版本升级。安装前建议备份面板配置。

[无线识别说明](TGEEK-WiFi-Identification-Plan.md) · [源码目录](source)
