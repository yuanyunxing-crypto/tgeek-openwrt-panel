# TGEEK OpenWrt Panel

当前正式版 **1.9.86**，支持 OpenWrt 24.10（IPK）和 OpenWrt 25.x（APK）。

| 内容 | 说明 |
|---|---|
| OpenWrt 24.10 | [下载 1.9.86 IPK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.86/luci-app-tgeek-panel_1.9.86-1_all.ipk) |
| OpenWrt 25.x | [下载 1.9.86 APK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.86/luci-app-tgeek-panel-1.9.86-r1.apk) |
| Panel 安装说明 | [下载、校验与在线安装](TGEEK-Panel-1.9.86-Install.md) |
| PVE 安装总览 | [Panel 与 PVE 采集器安装流程](TGEEK-PVE-Install.md) |
| PVE Exporter 详细说明 | [TGEEK PVE Exporter 1.4.2](TGEEK-PVE-1.4.2-Install.md) |

1.9.86 首屏先渲染再启动传感器、流量和硬件采集；应用监控 RPC 延后 1.5 秒错开启动，避免首轮请求争抢 rpcd。保留原有采集与刷新周期。另修复首次打开应用监控时 OAF 6.1.x 被误按新版 API 请求的问题：先识别本机 OAF 接口，再使用 OAF 6 只读适配器或 OAF 7 API；首次刷新即可读取对应数据，不再等到下一轮。沿用 1.9.83 的 15 秒应用监控刷新周期、采集超时及 /var/run 临时缓存清理策略，不增加常驻进程或高频采集。

从 1.9.83 升级到 1.9.86 属正常版本升级。安装前建议备份面板配置。

[无线识别说明](TGEEK-WiFi-Identification-Plan.md) · [源码目录](source)
