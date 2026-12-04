# TGEEK OpenWrt Panel

当前版本 **1.9.7**，OpenWrt 24/IPK 与 25/APK 共用源码。

| 环境 | 下载 |
|---|---|
| OpenWrt 24 | [1.9.7 IPK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel_1.9.7-1_all.ipk) |
| OpenWrt 25 | [1.9.7 APK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel-1.9.7-r1.apk) |
| PVE 宿主增强 | [TGEEK PVE 1.4.0](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/TGEEK-PVE-Exporter-1.4.0-InstallKit.tar.gz) |

[面板安装与回滚](TGEEK-Panel-1.9.7-Install.md) · [PVE 安装与升级](TGEEK-PVE-1.4.0-Install.md) · [校验](TGEEK-Panel-1.9.7-SHA256SUMS) · [面板源码](source) · [PVE 源码](pve-source) · [测试范围](source/tests/TOPOLOGY-RESULTS.md)

本版增加页面大输出直读及 RPC 回退；保留单物理口多 VLAN/WAN 的独立线路；接入 PVE 同机虚拟网桥、VM/LXC 网卡和 VLAN；同 LAN 无实际归属时优先在唯一匹配的已发现交换机下临时归集，真实数据优先。裸机只需更新面板，PVE 场景还需更新 TGEEK 宿主采集器。

已通过本地前端/实际 Lua/Python 回归及隔离双包检查，实际路由器/PVE/交换机/浏览器仍待验证。只改 TGEEK 文件，不改原版、主题、网络或其他插件配置，不重启网络/虚拟机。历史版本和原 PVE 文档继续保留。
