# TGEEK OpenWrt Panel

当前正式版 **1.9.83**，支持 OpenWrt 24.10（IPK）和 OpenWrt 25.x（APK）。

| 内容 | 说明 |
|---|---|
| OpenWrt 24.10 | [下载 1.9.83 IPK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.83/luci-app-tgeek-panel_1.9.83-1_all.ipk) |
| OpenWrt 25.x | [下载 1.9.83 APK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.83/luci-app-tgeek-panel-1.9.83-r1.apk) |
| Panel 安装说明 | [下载、校验与在线安装](TGEEK-Panel-1.9.83-Install.md) |
| PVE 安装总览 | [Panel 与 PVE 采集器安装流程](TGEEK-PVE-Install.md) |
| PVE Exporter 详细说明 | [TGEEK PVE Exporter 1.4.2](TGEEK-PVE-1.4.2-Install.md) |

1.9.83 修复拓扑自动刷新时完整链路短暂消失：已有完整拓扑保留至新一轮完整采集结束，不再被缺少华硕/AP 等可选来源的本机预览覆盖。流量仍自动按需采集，更新周期与 1.9.81 相同。

从 1.9.82 升级到 1.9.83 属正常版本升级。安装前建议备份面板配置。

[无线识别说明](TGEEK-WiFi-Identification-Plan.md) · [源码目录](source)
