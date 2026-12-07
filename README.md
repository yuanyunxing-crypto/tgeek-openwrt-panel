# TGEEK OpenWrt Panel

当前修复版 **1.9.63**，拓扑采集、节点规整与页面以你确认可正常获取的 **1.9.55** 为基线，兼容 OpenWrt 24.10（IPK）和 OpenWrt 25.x（APK）。

| 系统 | 安装包 |
|---|---|
| OpenWrt 24.10 | [下载 IPK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.63/luci-app-tgeek-panel_1.9.63-1_all.ipk) |
| OpenWrt 25.x | [下载 APK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.63/luci-app-tgeek-panel-1.9.63-r1.apk) |
| 安装文档 | [下载、上传与在线安装](TGEEK-Panel-1.9.63-Install.md) |

1.9.63 补齐此前遗漏的 1.9.55 交换机采集器与 SNMP 解析器，并在构建时执行 Lua 5.1 语法校验；在此基线上修正 ASUS 在线提示与真实接入证据的优先级、AP 待定位分组的历史链路保留、刷新无响应时的页面锁定，以及在线状态颜色。新增 Xiaomi MiWiFi 只读无线设备表采集。Xiaomi 交换机通过现有 SNMP 或 Web MAC 表读取；无管理交换机需手动标注，无法仅从路由器转发表可靠识别具体型号。

ASUS online=1 仅作为待确认提示，不会单独确认终端在线或接入类型。离线设备显示上次已确认的链路和原采集时间；只有新鲜的 DHCP/邻居、无线关联或动态交换机端口证据才替换历史路径。

升级后执行 /etc/init.d/rpcd restart，重新登录 LuCI 并强制刷新浏览器缓存。更换版本前建议备份 /etc/tgeek-panel。

[无线识别说明](TGEEK-WiFi-Identification-Plan.md) · [PVE 安装文档](TGEEK-PVE-1.4.2-Install.md) · [源码](source)
