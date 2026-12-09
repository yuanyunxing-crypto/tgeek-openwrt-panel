# TGEEK OpenWrt Panel

当前正式版 **1.9.93**，支持 OpenWrt 24.10（IPK）和 OpenWrt 25.x（APK）。

| 内容 | 说明 |
|---|---|
| OpenWrt 24.10 | [下载 1.9.93 IPK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.93/luci-app-tgeek-panel_1.9.93-1_all.ipk) |
| OpenWrt 25.x | [下载 1.9.93 APK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.93/luci-app-tgeek-panel-1.9.93-r1.apk) |
| Panel 安装说明 | [下载、校验与在线安装](TGEEK-Panel-1.9.93-Install.md) |
| PVE 安装总览 | [Panel 与 PVE 采集器安装流程](TGEEK-PVE-Install.md) |
| PVE Exporter 详细说明 | [TGEEK PVE Exporter 1.4.2](TGEEK-PVE-1.4.2-Install.md) |

1.9.93 在 1.9.92 的缓存优先与传感器/流量/拓扑后台锁基础上，为 CPU 温度与使用率采样入口加入跨页面刷新共享缓存和单实例门闩，并补齐采集锁缺少时间戳时的过期回收。高频刷新时页面优先拿上次可用采样；后台同类采集仅保留一份。OAF、LuCI 系统菜单及全局翻译接口均不修改。面板数据缓存位于 `/var/run`，重启后自动清空。

用户若观察到 LuCI 主文档或 `/admin/translations/zh-cn` 本身持续等待约 30 秒，该延迟属于 LuCI 页面启动/翻译响应链路；本版本只压低 TGEEK Panel 自己后台采集在刷新风暴时造成的负载，不改系统 LuCI 翻译接口，也不承诺修复其独立延迟。

从 1.9.89–1.9.92 升级到 1.9.93 属正常版本升级。安装前建议备份面板配置。

[无线识别说明](TGEEK-WiFi-Identification-Plan.md) · [源码目录](source)
