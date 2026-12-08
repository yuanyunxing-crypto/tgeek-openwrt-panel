# TGEEK OpenWrt Panel

当前正式版 **1.9.87**，支持 OpenWrt 24.10（IPK）和 OpenWrt 25.x（APK）。

| 内容 | 说明 |
|---|---|
| OpenWrt 24.10 | [下载 1.9.87 IPK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.87/luci-app-tgeek-panel_1.9.87-1_all.ipk) |
| OpenWrt 25.x | [下载 1.9.87 APK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.87/luci-app-tgeek-panel-1.9.87-r1.apk) |
| Panel 安装说明 | [下载、校验与在线安装](TGEEK-Panel-1.9.87-Install.md) |
| PVE 安装总览 | [Panel 与 PVE 采集器安装流程](TGEEK-PVE-Install.md) |
| PVE Exporter 详细说明 | [TGEEK PVE Exporter 1.4.2](TGEEK-PVE-1.4.2-Install.md) |

1.9.87 修复 850–900px 布局，并将完整传感器、接口与 LAN 终端快照改为 `/var/run` 原子缓存：页面请求立即返回最近一次完整结果，后台最多每 30 秒启动一次、最长运行 25 秒，失败不覆盖旧快照；重启后缓存自动清空。接口计数器仍每 5 秒仅读 sysfs。终端流量同一份缓存报告重复渲染时保留最近差分，允许最长 90 秒采样间隔；拓扑仍每 60 秒更新。OAF 7 先按现代控制器标识识别，再回退到 OAF 6 本地适配器，避免误把 OAF 7 数据切到旧接口。接口状态 ubus 查询限时 1 秒，不新增常驻采集守护进程。

从 1.9.83–1.9.85 升级到 1.9.87 属正常版本升级。安装前建议备份面板配置。

[无线识别说明](TGEEK-WiFi-Identification-Plan.md) · [源码目录](source)
