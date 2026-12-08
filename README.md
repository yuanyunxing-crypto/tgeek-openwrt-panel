# TGEEK OpenWrt Panel

当前正式版 **1.9.84**，支持 OpenWrt 24.10（IPK）和 OpenWrt 25.x（APK）。

| 内容 | 说明 |
|---|---|
| OpenWrt 24.10 | [下载 1.9.84 IPK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.84/luci-app-tgeek-panel_1.9.84-1_all.ipk) |
| OpenWrt 25.x | [下载 1.9.84 APK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.84/luci-app-tgeek-panel-1.9.84-r1.apk) |
| Panel 安装说明 | [下载、校验与在线安装](TGEEK-Panel-1.9.84-Install.md) |
| PVE 安装总览 | [Panel 与 PVE 采集器安装流程](TGEEK-PVE-Install.md) |
| PVE Exporter 详细说明 | [TGEEK PVE Exporter 1.4.2](TGEEK-PVE-1.4.2-Install.md) |

1.9.84 将拓扑与流量采集缓存限定在 /var/run 临时目录，重启后清空；每 10 分钟清理超过 120 秒的无线来源缓存和孤儿采集目录，并清除超过 24 小时的拓扑快照。流量离线终端记录最多保留 24 小时，状态文件上限 8 MiB。终端标注和无线连接认证配置继续持久保存。

从 1.9.83 升级到 1.9.84 属正常版本升级。安装前建议备份面板配置。

[无线识别说明](TGEEK-WiFi-Identification-Plan.md) · [源码目录](source)
