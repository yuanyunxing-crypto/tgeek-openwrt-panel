# TGEEK OpenWrt Panel

当前正式版 **1.9.94**，支持 OpenWrt 24.10（IPK）和 OpenWrt 25.x（APK）。

| 内容 | 说明 |
|---|---|
| OpenWrt 24.10 | [下载 1.9.94 IPK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.94/luci-app-tgeek-panel_1.9.94-1_all.ipk) |
| OpenWrt 25.x | [下载 1.9.94 APK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.94/luci-app-tgeek-panel-1.9.94-r1.apk) |
| Panel 安装说明 | [下载、校验与在线安装](TGEEK-Panel-1.9.94-Install.md) |
| PVE 安装总览 | [Panel 与 PVE 采集器安装流程](TGEEK-PVE-Install.md) |
| PVE Exporter 详细说明 | [TGEEK PVE Exporter 1.4.2](TGEEK-PVE-1.4.2-Install.md) |

1.9.94 为 1.9.90 后续版本：拓扑请求超过 20 秒后保留请求锁，待底层请求结束再按冷却时间重试，避免连续刷新产生重叠采集；面板整区刷新周期由 5 秒改为 15 秒，CPU 独立采样仍为 15 秒。保留 1.9.90 的 LuCI zh-cn 翻译输出优化。此版本不会单独消除 `GET /cgi-bin/luci/` 主文档在 JavaScript 执行前发生的长 TTFB；若仍慢，需要继续定位 LuCI/uhttpd 请求路径。PVE 采集仅在显式启用并配置 URL/Token 后运行。

此前版本的局域网终端流量采集方式保持不变：逐终端 conntrack 扫描独立于 30 秒传感器快照，在快速面板请求中读取缓存报告并按连接表规模每 5–30 秒限时后台扫描。该数据是路由运行期间可观测估算值，短连接、硬件卸载和重启会影响完整性。接口流量仍每 5 秒读取 sysfs，CPU/温度和 OAF 采集逻辑沿用既有基线。

从 1.9.90 升级到 1.9.94 属正常版本升级。安装前建议备份面板配置。

[无线识别说明](TGEEK-WiFi-Identification-Plan.md) · [源码目录](source)
