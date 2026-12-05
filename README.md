# TGEEK OpenWrt Panel

当前版本 **1.9.8**，OpenWrt 24/IPK 与 25/APK 共用源码。

| 环境 | 下载 |
|---|---|
| OpenWrt 24 | [1.9.8 IPK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel_1.9.8-1_all.ipk) |
| OpenWrt 25 | [1.9.8 APK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel-1.9.8-r1.apk) |
| PVE 宿主增强 | [TGEEK PVE 1.4.2](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/TGEEK-PVE-Exporter-1.4.2-InstallKit.tar.gz) |

[面板安装与回滚](TGEEK-Panel-1.9.8-Install.md) · [PVE 安装与升级](TGEEK-PVE-1.4.2-Install.md) · [校验](TGEEK-Panel-1.9.8-SHA256SUMS) · [面板源码](source) · [PVE 源码](pve-source) · [测试范围](source/tests/TOPOLOGY-RESULTS.md)

**PVE 采集异常修复：宿主采集器 1.4.2 修正服务遗漏 AF_NETLINK 的问题，并在受限环境按 sysfs 降级。OpenWrt 面板 1.9.8 无需重装。** [修复安装说明](TGEEK-PVE-1.4.2-Install.md) · [宿主校验](TGEEK-PVE-1.4.2-SHA256SUMS) · [四品牌 Wi-Fi 识别资料与边界](TGEEK-WiFi-Identification-Plan.md)

本版按标准 LLDP 已启用能力与唯一 FDB 端口，把终端展开到已识别的转发设备/AP 下；管理端点按唯一 MAC 和一致端口合并。AP 身份与无线关联分开判断，缺少证据仍显示共享下游，不固定 IP、型号、VLAN 或层级。尚未新增锐捷/H3C 私有 AC 关联表适配，不承诺各品牌全部可读。

PVE 修正当前配置/PENDING/快照混读及网卡格式遗漏，按本地接收时间与宿主相对年龄判断新鲜度，并显示未匹配原因。**PVE 场景须同时更新面板 1.9.8 与宿主采集器 1.4.2**；只识别到虚拟驱动不代表已取得宿主桥与 VM 资料。

已通过本地前端、实际 Lua/Python 回归及隔离双包检查，用户路由器/PVE/交换机/AP/真实浏览器仍待验证。只改 TGEEK 文件，不改原版、主题、网络或其他插件配置，不重启网络/虚拟机。历史版本继续保留。
