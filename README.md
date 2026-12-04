# TGEEK OpenWrt + PVE 监控面板

当前版本 **TGEEK Panel 1.9.3**，支持 OpenWrt 24/IPK 与 25/APK。

## 下载

| 系统 | 主面板 |
|---|---|
| OpenWrt 24 / opkg | [1.9.3 IPK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel_1.9.3-1_all.ipk) |
| OpenWrt 25 / apk | [1.9.3 APK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel-1.9.3-r1.apk) |

[安装、备份恢复与回滚](TGEEK-Panel-1.9.3-Install.md) · [校验](TGEEK-Panel-1.9.3-SHA256SUMS) · [源码](source) · [测试范围](source/tests/TOPOLOGY-RESULTS.md)

## 1.9.3 桌面恢复与拓扑预览

- 桌面监控页恢复已正常的 **1.8.3 完整样式**。新增尺寸隔离不再用于桌面，处理页面挤成竖条的收缩条件；恢复原宽度、居中和分栏。
- 普通桌面拓扑采用最新全屏画法的缩小预览，适配画布宽高；点击全屏查看细节。
- 手机保留原有效样式，全屏保持原布局/缩放分支。保留设备筛选、缩放/滚动及刷新位置，不改采集器、配置或网络，不增加菜单。

样式规则对照、模拟布局与隔离包检查已完成；实际用户主题/浏览器显示仍需验证。安装后请关闭旧标签页、重新登录并强制刷新。历史包和源码历史保留。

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

