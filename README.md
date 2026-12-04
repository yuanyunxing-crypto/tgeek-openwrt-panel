# TGEEK OpenWrt + PVE 监控面板

当前版本 **TGEEK Panel 1.9.5**，支持 OpenWrt 24/IPK 与 25/APK。

| 系统 | 下载 |
|---|---|
| OpenWrt 24 / opkg | [1.9.5 IPK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel_1.9.5-1_all.ipk) |
| OpenWrt 25 / apk | [1.9.5 APK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel-1.9.5-r1.apk) |

[安装、使用、备份与回滚](TGEEK-Panel-1.9.5-Install.md) · [校验](TGEEK-Panel-1.9.5-SHA256SUMS) · [源码](source) · [验证范围](source/tests/TOPOLOGY-RESULTS.md)

## 1.9.5 桌面排布与 WAN 运营商

- 普通桌面拓扑按外框宽度重新排布，增加终端列数；高度不足时框内滚动，像素画布不再参与外层正常排版。监控页原宽度和 dashboard/panel 样式保留，手机与全屏沿用原布局。
- WAN 上联已连接时显示绿色“上联已连接”。外网 HTTPS 是否检测、是否成功单独在详情展示，不把未检测当离线，也不把 WAN 连接当作所有外网服务均可用。
- 默认使用内置电信、联通、移动 IPv4/IPv6 地址库，无需开启外网检测即可显示归属参考。库内置快照包含 6918 条前缀；IP 地址变更后重新匹配，未收录/私网不猜，多归属不强选。地址库来源与 MIT 许可随源码和包保留。
- 保留 1.9.4 的交换机桥端口、动态 MAC/VLAN、共享下游推测，以及设备筛选、采集和刷新滚动。不改网络、主题、其他插件或设备配置，不增加菜单。

已做前端/实际 Lua 模拟与隔离双包检查，实际用户主题、路由器/交换机与线路仍待验证。升级后关闭旧标签页、重新登录并强制刷新，等待一轮约 30 秒的拓扑采样。历史版本不删除。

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

