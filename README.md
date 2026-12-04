# TGEEK OpenWrt + PVE 监控面板

当前版本 **TGEEK Panel 1.9.0**，支持 OpenWrt 24/IPK 与 25/APK。

## 下载

| 系统 | 主面板 |
|---|---|
| OpenWrt 24 / opkg | [1.9.0 IPK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel_1.9.0-1_all.ipk) |
| OpenWrt 25 / apk | [1.9.0 APK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel-1.9.0-r1.apk) |

[安装、只读接入、备份恢复与回滚](TGEEK-Panel-1.9.0-Install.md) · [本版校验](TGEEK-Panel-1.9.0-SHA256SUMS) · [源码](source) · [验证范围](source/tests/TOPOLOGY-RESULTS.md)

## 1.9.0 拓扑与浏览器自适应

- 面板根据实际容器宽度调整列数；拓扑高度随视口变化。全屏铺满浏览器，调整窗口时同时适配宽高；Esc 返回。手动缩放、画布位置、设备筛选和内外刷新保持。
- LAN、WAN、Docker、已读到的 Nikki/隧道在软路由下同级，确定的接口归属用实线。Docker 网络与端点在 Docker 下，WAN 下展示互联网/上联网络。物理接口图沿真实 netifd/内核下层对应网卡，不写死 eth0/eth1。
- 读取所有表和 netifd 的默认路由，避免只读 main 表漏掉物理机 WAN。默认路由只表示当前上联依据，不提供每条连接实际出口。
- VLAN 按动态 MAC、FDB-ID→VID、bridgePort→ifIndex 对应终端与端口；不默认 VLAN1。同一交换机保留一个机箱，已知 WAN VLAN 可在逻辑图显示对应切片，保留机箱归属。
- 管理 IP 直接在交换机卡片显示；SVI/管理接口不冒充专用物理口。收起没有终端关联的端口，减少横向铺开。
- 唯一匹配 LAN 网段但未定位端口的终端归总到 LAN；其他未定位节点默认收起，不再放未知侧栏。手机/电脑/NAS 等图标是有来源的名称提示，未知类型保留通用图标。
- 可选华硕/领势本机只读适配，实际固件待测试；只有当前唯一关联时才把终端放在 AP 下。其他 AP 暂使用标准 LLDP/SNMP，不宣称已适配其云控制器。
- 公网地址 ASN/运营商归属参考默认关闭，需主动启用才访问 RIPEstat；不探测公网 IP，不查询私网/CGNAT，不把代理节点归属当实际 WAN。

仅修改 TGEEK 自身文件，不修改 OpenWrt、原生 LuCI、主题、其他插件及网络/VLAN/路由/防火墙/DNS/交换机/AP 配置；不增加二级菜单，不恢复已取消的 Egress。原有硬件、网络、OAF、Nikki/Mihomo、MosDNS、PVE 功能保留。升级后请关闭旧标签页、重新登录并强制刷新。

17 组 Node 回归、Lua 接口/VLAN/设备/AP 模拟、实际归一化器与收集器的假 CLI/API 测试、隔离双包升级/配置保留验证已通过；用户 OpenWrt 24/25、ARM64、交换机/AP/Docker 通信和真实浏览器视觉仍需实测。历史版本保留。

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

