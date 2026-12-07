# TGEEK OpenWrt Panel

当前回退发行版 **1.9.60**，兼容 OpenWrt 24.10（IPK）和 OpenWrt 25.x（APK）。

| 系统 | 安装包 |
|---|---|
| OpenWrt 24.10 | [下载 IPK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.60/luci-app-tgeek-panel_1.9.60-1_all.ipk) |
| OpenWrt 25.x | [下载 APK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.60/luci-app-tgeek-panel-1.9.60-r1.apk) |
| 安装文档 | [下载/上传/在线安装与回退](TGEEK-Panel-1.9.60-Install.md) |

1.9.60 将拓扑采集、节点规整和页面布局相关文件恢复为已验证的 **v1.9.54** 版本内容；安装包版本号更新为 1.9.60，避免覆盖历史发布标签。IPK 保留已修正的 OpenWrt 24.10 兼容打包格式。

安装或升级后执行 `/etc/init.d/rpcd restart`，重新登录 LuCI 并强制刷新浏览器缓存。卸载面板不会改动网络配置；更换版本前建议备份 `/etc/tgeek-panel`。

[无线识别说明](TGEEK-WiFi-Identification-Plan.md) · [PVE 安装文档](TGEEK-PVE-1.4.2-Install.md) · [源码](source) · [回归测试说明](source/tests/TOPOLOGY-RESULTS.md)
