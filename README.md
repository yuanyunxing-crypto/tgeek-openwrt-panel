# TGEEK OpenWrt Panel

当前修复版 **1.9.66-r10**，支持 OpenWrt 24.10（IPK）和 OpenWrt 25.x（APK）。

| 内容 | 说明 |
|---|---|
| OpenWrt 24.10 | [下载 1.9.66-r10 IPK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.66-r10/luci-app-tgeek-panel_1.9.66-10_all.ipk) |
| OpenWrt 25.x | [下载 1.9.66-r10 APK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.66-r10/luci-app-tgeek-panel-1.9.66-r10.apk) |
| Panel 安装说明 | [下载、校验、在线安装与源码构建](TGEEK-Panel-1.9.66-Install.md) |
| PVE 安装总览 | [Panel 与 PVE 采集器安装流程](TGEEK-PVE-Install.md) |
| PVE Exporter 详细说明 | [TGEEK PVE Exporter 1.4.2](TGEEK-PVE-1.4.2-Install.md) |

1.9.66-r10 在保留终端在线判定修复的同时，让手动刷新跳过 60 秒缓存并启动一次新采集；本机预览先更新，标签同步读取，AP / 交换机来源随后补齐。采集仍使用单实例锁和 30 秒总超时。终端在线证据与 DHCP 租约、FDB 历史记录分开处理：近期 AP/hostapd 关联或本机邻居应答用于确认在线；租约用于识别设备，旧 FDB/链路不能单独证明在线。没有当前在线证据且租约过期、无静态绑定的终端会从活动拓扑移除；静态绑定沿用原方式。同一端口多台终端只有在都具备当前在线证据时，才保留共享下游判断。版本修复内容与安装步骤见 [1.9.66-r10 安装说明](TGEEK-Panel-1.9.66-Install.md)。

升级后执行 `/etc/init.d/rpcd restart`，重新登录 LuCI 并强制刷新浏览器缓存。更换版本前建议备份 `/etc/tgeek-panel`。

[无线识别说明](TGEEK-WiFi-Identification-Plan.md) · [源码目录](source)
