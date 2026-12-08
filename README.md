# TGEEK OpenWrt Panel

当前正式版 **1.9.87**，支持 OpenWrt 24.10（IPK）和 OpenWrt 25.x（APK）。

| 内容 | 说明 |
|---|---|
| OpenWrt 24.10 | [下载 1.9.87 IPK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.87/luci-app-tgeek-panel_1.9.87-1_all.ipk) |
| OpenWrt 25.x | [下载 1.9.87 APK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.87/luci-app-tgeek-panel-1.9.87-r1.apk) |
| Panel 安装说明 | [下载、校验与在线安装](TGEEK-Panel-1.9.87-Install.md) |
| PVE 安装总览 | [Panel 与 PVE 采集器安装流程](TGEEK-PVE-Install.md) |
| PVE Exporter 详细说明 | [TGEEK PVE Exporter 1.4.2](TGEEK-PVE-1.4.2-Install.md) |

1.9.87 在保留 1.9.86 采集降载和 850–900px 布局修复的基础上，完整快照改用 /var/run 原子缓存，页面快速重载时先显示最近有效传感器/局域网数据，后台全量采集最多每 30 秒运行一次并设 25 秒总上限。逐终端速率会在相同快照间持续显示，conntrack 差分允许 90 秒采样间隔。OAF 7 改为用新版控制器文件正向识别，避免 25 上被误判成 OAF 6。

从 1.9.83–1.9.86 升级到 1.9.87 属正常版本升级。安装前建议备份面板配置。

[无线识别说明](TGEEK-WiFi-Identification-Plan.md) · [源码目录](source)
