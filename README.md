# TGEEK OpenWrt + PVE 监控面板

当前版本 **TGEEK Panel 1.9.1**，支持 OpenWrt 24/IPK 与 25/APK。

## 下载

| 系统 | 主面板 |
|---|---|
| OpenWrt 24 / opkg | [1.9.1 IPK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel_1.9.1-1_all.ipk) |
| OpenWrt 25 / apk | [1.9.1 APK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel-1.9.1-r1.apk) |

[安装、只读接入、备份恢复与回滚](TGEEK-Panel-1.9.1-Install.md) · [本版校验](TGEEK-Panel-1.9.1-SHA256SUMS) · [源码](source) · [验证范围](source/tests/TOPOLOGY-RESULTS.md)

## 1.9.1 宽度铺满与双向滚动

- 移除监控页最外层 1440px 宽度上限，按 LuCI 实际内容区展开。宽屏硬件卡片与应用图表横向平铺，减少纵向叠加，窄屏自动换行。
- 普通与全屏拓扑先适应宽度，再根据窗口比例排高度；不为塞进高度而缩小整图。同层列数随可用空间变化，不再固定 6 列。
- 全屏画布占满工具栏之外的剩余高度。普通画布随窗口变化，短图减少空白；手动放大后超出内容可横向、纵向滚动。
- 保留缩放、设备筛选、全屏/Esc 和刷新滚动保持。只改 TGEEK 前端，不改网络、交换机、AP、Docker 或其他插件配置；不增加菜单，不恢复 Egress。
- 原有网卡/VLAN/FDB 管理 IP、可选 AP 适配及默认关闭的公网地址归属参考沿用 1.9.0，具体固件/实机兼容不作新增承诺。

18 组 Node 回归、模型和收集器模拟、双包载荷/权限与隔离升级保留检查通过。本地浏览器测试页被安全策略拒绝，实际主题/浏览器显示和用户设备仍需验证。升级后请关闭旧标签页、重新登录并强制刷新。

## PVE 首次安装（只在 PVE 宿主机执行）

```bash
cd /tmp
curl -4 -fL --connect-timeout 10 --max-time 120 \
  -o TGEEK-PVE-Exporter-1.3.8-6-InstallKit.tar.gz \
  'https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.6.8/TGEEK-PVE-Exporter-1.3.8-6-InstallKit.tar.gz'
ls -lh TGEEK-PVE-Exporter-1.3.8-6-InstallKit.tar.gz
tar -xzf TGEEK-PVE-Exporter-1.3.8-6-InstallKit.tar.gz
cd tgeek-pve-exporter-1.3.8-6
bash setup.sh
```

安装器会提示输入 **PVE 实际地址、OpenWrt 访问 PVE 时的源地址、端口**，并生成监控 Token。默认文档示例为 OpenWrt `192.168.2.1`、PVE `192.168.2.254`；必须按实际网络填写。将同一枚 Token 配置到 OpenWrt，具体命令见 [PVE 专用安装、地址修改、验证与卸载文档](TGEEK-PVE-Install.md)。

**PVE 已正常采集的设备无需因为升级面板而重装。** 采集程序沿用 1.3.8-6，安装工具补齐辅助命令及保留 Token 的地址修改方式。


钛极科技 · TGEEK · 智生活 高效率 · www.tgeektech.com · support@tgeektech.com

