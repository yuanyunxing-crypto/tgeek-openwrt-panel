# TGEEK OpenWrt Panel

当前版本 **1.9.6**，同一源码提供 OpenWrt 24/IPK 和 25/APK。

| 系统 | 安装包 |
|---|---|
| OpenWrt 24 / opkg | [1.9.6 IPK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel_1.9.6-1_all.ipk) |
| OpenWrt 25 / apk | [1.9.6 APK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel-1.9.6-r1.apk) |

[安装、升级、备份与回滚](TGEEK-Panel-1.9.6-Install.md) · [校验](TGEEK-Panel-1.9.6-SHA256SUMS) · [源码](source) · [源码归档](TGEEK-Panel-1.9.6-Source.tar.gz) · [验证记录](source/tests/TOPOLOGY-RESULTS.md)

## 1.9.6 修复内容

修复合法高位桥端口编号被过滤的问题。旧版即使收到动态 MAC 与学习状态，也可能显示零条记录。本版按标准桥端口范围处理，保留已有采集和图节点数量上限。

有明确端口映射时使用对应接口；缺少映射保留桥端口，不猜测机箱口号。动态转发表用于定位端口下游，静态 VLAN 配置不直接证明终端归属；Wi-Fi 与 Mesh 关系仍需关联记录。

保留 1.9.5 的桌面预览、手机/全屏、本地运营商识别、设备筛选和刷新滚动。前端及其余采集不变，不增加菜单，不修改网络、主题、原生 LuCI 或其他插件配置。

已通过实际 Lua 回放、模型回归、模拟采集和隔离双包检查。用户设备实测仍待进行。安装文档提供未生成有效采集目标时的只读检查方法。历史版本和原有独立文档继续保留。

## 其他文档

[PVE 安装与使用](TGEEK-PVE-Install.md) · [上一版说明](TGEEK-Panel-1.9.5-Install.md)
