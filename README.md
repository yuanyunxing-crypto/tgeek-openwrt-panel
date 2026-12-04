# TGEEK OpenWrt + PVE 监控面板

当前版本 **TGEEK Panel 1.9.2**，支持 OpenWrt 24/IPK 与 25/APK。

## 下载

| 系统 | 主面板 |
|---|---|
| OpenWrt 24 / opkg | [1.9.2 IPK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel_1.9.2-1_all.ipk) |
| OpenWrt 25 / apk | [1.9.2 APK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel-1.9.2-r1.apk) |

[安装、备份恢复与回滚](TGEEK-Panel-1.9.2-Install.md) · [校验文件](TGEEK-Panel-1.9.2-SHA256SUMS) · [源码](source) · [测试范围](source/tests/TOPOLOGY-RESULTS.md)

## 1.9.2 只恢复桌面宽度和分栏

- 保留 1.9.1 已正常的拓扑全屏与手机模式。
- 桌面监控页恢复 1440 CSS 像素最大宽度并居中，撤销宽屏四列卡片和图表横向平铺；窄屏仍按可用宽度显示。
- 拓扑渲染、缩放/滚动、全屏/Esc、设备筛选、采集器和配置与 1.9.1 相同。本次只改桌面页面样式，不修改网络、交换机、AP、Docker 或其他插件。

升级后请关闭旧面板标签页、重新登录并强制刷新。自动化与隔离安装包检查通过；用户实际主题/浏览器和路由器显示仍需验证。此前版本的源代码历史与安装包继续保留，本次不删除它们。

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

