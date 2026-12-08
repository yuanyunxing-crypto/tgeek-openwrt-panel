# TGEEK OpenWrt Panel

当前正式版 **1.9.81**，支持 OpenWrt 24.10（IPK）和 OpenWrt 25.x（APK）。

| 内容 | 说明 |
|---|---|
| OpenWrt 24.10 | [下载 1.9.81 IPK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.81/luci-app-tgeek-panel_1.9.81-1_all.ipk) |
| OpenWrt 25.x | [下载 1.9.81 APK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.81/luci-app-tgeek-panel-1.9.81-r1.apk) |
| Panel 安装说明 | [下载、校验与在线安装](TGEEK-Panel-1.9.81-Install.md) |
| PVE 安装总览 | [Panel 与 PVE 采集器安装流程](TGEEK-PVE-Install.md) |
| PVE Exporter 详细说明 | [TGEEK PVE Exporter 1.4.2](TGEEK-PVE-1.4.2-Install.md) |

1.9.81 修复流量扫描启动器可能继承 RPC 输出管道、导致扫描边界上 RPC 等待的问题。界面立即读取上次完整快照，流量仍自动按需单实例采集，扫描启动间隔至少 25 秒，目标约 30 秒更新。单次扫描最多运行 8 秒、读取 100,000 条连接、状态文件最多 8 MiB、报告最多 48 KiB；只有完整采样才更新，失败时保留旧快照。没有常驻事件监听器，也没有新增常驻进程。事件监听需先验证目标路由器的内核支持、内存上限和事件丢失后的校准能力，当前版本不启用。

从 1.9.80 升级到 1.9.81 属正常版本升级。安装前建议备份面板配置。

[无线识别说明](TGEEK-WiFi-Identification-Plan.md) · [源码目录](source)
