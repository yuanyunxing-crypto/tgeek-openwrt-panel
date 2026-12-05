# TGEEK OpenWrt Panel

当前面板 **1.9.10**，OpenWrt 24/IPK 与 25/APK 共用源码。

| 环境 | 下载 |
|---|---|
| OpenWrt 24 | [1.9.10 IPK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel_1.9.10-1_all.ipk) |
| OpenWrt 25 | [1.9.10 APK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel-1.9.10-r1.apk) |
| PVE 宿主增强 | [TGEEK PVE 1.4.2](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/TGEEK-PVE-Exporter-1.4.2-InstallKit.tar.gz) |

[面板安装与回滚](TGEEK-Panel-1.9.10-Install.md) · [无线识别与边界](TGEEK-WiFi-Identification-Plan.md) · [PVE 安装与升级](TGEEK-PVE-1.4.2-Install.md) · [校验](TGEEK-Panel-1.9.10-SHA256SUMS) · [面板源码](source) · [PVE 源码](pve-source) · [测试范围](source/tests/TOPOLOGY-RESULTS.md)

**1.9.10 修复 1.9.9-r1 在 OpenWrt 24/25 报 `"tgeek.wireless" factory yields invalid constructor` 的加载错误。无线设置改为合法 LuCI 类并按需加载，异常不再拖住整个监控页。升级后关闭旧标签页、重新登录并强制刷新，无需清空配置。**

保留已实现的无线识别：每台终端显示 Wi-Fi / 有线 / 待辨，详情保留来源、采样时间、AP 待定位和无线回程区别。当前无线关联 MAC 足以确认无线身份，不再要求先找到具体 AP。只有 FDB、ARP、DHCP 或同网段关系时保留待辨，不伪装为无线。

原拓扑卡片新增“无线识别”窗口，无新增二级菜单。一次接入主 Mesh/AC 的本机管理地址和既有授权后，按限时、缓存自动读取 ASUS/Linksys API、H3C 只读无线关联表或锐捷/H3C 固定 SSH 查询；无需填写型号或手工摆层级。各产品/固件接口不统一，首次授权不可省略，未宣称全部品牌实机兼容。转发表继续决定可确认的交换机端口和下游，真实 AP 关联优先。

PVE 沿用宿主采集器 1.4.2：修正 AF_NETLINK 限制并提供 sysfs 降级；面板保留当前配置、UUID/MAC 唯一匹配与过期诊断。PVE 场景需要宿主资料可读，单纯检测到 virtio 网卡不会虚构其他 VM 的链路。

通过本地 DOM/几何、实际 Lua/Python 解析与模拟采集、隔离双包检查。用户路由器/PVE/交换机/AP/真实浏览器及 ARM64 仍需验证。只改 TGEEK 文件，不改原版、主题、网络、VM 或其他插件配置，不重启网络。历史版本继续保留。
