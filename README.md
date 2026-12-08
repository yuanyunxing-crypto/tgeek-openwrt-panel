# TGEEK OpenWrt Panel

当前正式版 **1.9.90**，支持 OpenWrt 24.10（IPK）和 OpenWrt 25.x（APK）。

| 内容 | 说明 |
|---|---|
| OpenWrt 24.10 | [下载 1.9.90 IPK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.90/luci-app-tgeek-panel_1.9.90-1_all.ipk) |
| OpenWrt 25.x | [下载 1.9.90 APK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.90/luci-app-tgeek-panel-1.9.90-r1.apk) |
| Panel 安装说明 | [下载、校验与在线安装](TGEEK-Panel-1.9.90-Install.md) |
| PVE 安装总览 | [Panel 与 PVE 采集器安装流程](TGEEK-PVE-Install.md) |
| PVE Exporter 详细说明 | [TGEEK PVE Exporter 1.4.2](TGEEK-PVE-1.4.2-Install.md) |

1.9.90 修复 LuCI 中文翻译接口首次加载阻塞：安装时兼容改写 24.10/25.x 的翻译控制器，将逐条输出改为一次组装和序列化；同时保留 1.9.89 的局域网终端流量修复。局域网终端流量：逐终端 conntrack 扫描独立于 30 秒传感器快照，在快速面板请求中读取缓存报告并按连接表规模每 5–30 秒限时后台扫描。首次观测到的连接字节计入累计，已有连接用字节差计算速率；累计是路由器运行期间的 conntrack 估算值，短连接、硬件卸载和重启会影响完整性。接口流量仍每 5 秒读 sysfs，CPU/温度和 OAF 沿用 1.9.88。

从 1.9.83–1.9.89 升级到 1.9.90 属正常版本升级。安装前建议备份面板配置。

[无线识别说明](TGEEK-WiFi-Identification-Plan.md) · [源码目录](source)
