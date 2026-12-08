# TGEEK OpenWrt Panel

当前正式版 **1.9.88**，支持 OpenWrt 24.10（IPK）和 OpenWrt 25.x（APK）。

| 内容 | 说明 |
|---|---|
| OpenWrt 24.10 | [下载 1.9.88 IPK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.88/luci-app-tgeek-panel_1.9.88-1_all.ipk) |
| OpenWrt 25.x | [下载 1.9.88 APK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.88/luci-app-tgeek-panel-1.9.88-r1.apk) |
| Panel 安装说明 | [下载、校验与在线安装](TGEEK-Panel-1.9.88-Install.md) |
| PVE 安装总览 | [Panel 与 PVE 采集器安装流程](TGEEK-PVE-Install.md) |
| PVE Exporter 详细说明 | [TGEEK PVE Exporter 1.4.2](TGEEK-PVE-1.4.2-Install.md) |

1.9.88 优化实体 OpenWrt 采集：完整快照存在 `/var/run`，页面刷新立即返回旧快照；首次采集失败时也按 30 秒退避，避免空快照造成重试风暴。快照完整性与是否发现 WAN/LAN 接口分开判断，接口缺失不再丢弃 CPU/温度数据。接口计数每 5 秒读 sysfs 并用独立单调时间计算速率。逐终端速率差分写入有界临时流量报告，整页刷新后仍可显示最近一次采样，最长差分窗口 90 秒。CPU 使用率和 hwmon 温度走独立轻量采样路径；拓扑仍每 60 秒更新。OAF 区块沿用 1.9.87，不作改动。

从 1.9.83–1.9.87 升级到 1.9.88 属正常版本升级。安装前建议备份面板配置。

[无线识别说明](TGEEK-WiFi-Identification-Plan.md) · [源码目录](source)
