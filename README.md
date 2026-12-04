# TGEEK OpenWrt + PVE 监控面板

当前版本 **TGEEK Panel 1.9.4**，支持 OpenWrt 24/IPK 与 25/APK。

| 系统 | 下载 |
|---|---|
| OpenWrt 24 / opkg | [1.9.4 IPK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel_1.9.4-1_all.ipk) |
| OpenWrt 25 / apk | [1.9.4 APK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel-1.9.4-r1.apk) |

[安装、使用、恢复与回滚](TGEEK-Panel-1.9.4-Install.md) · [校验](TGEEK-Panel-1.9.4-SHA256SUMS) · [源码](source) · [验证范围](source/tests/TOPOLOGY-RESULTS.md)

## 1.9.4 互联网与交换机下游

- 互联网节点自动显示对应 WAN 与 IPv4/IPv6 接口地址；在原工具栏开启“联网检测”后显示指定接口 HTTPS 连通状态、检测公网地址、ASN/地址归属和采样时间。默认不启动外部检测，不增加菜单。
- 区分接口地址、公网检测地址、路由与检测。失败不直接认定断网，过期不冒充当前结果。
- SNMP 超时保留有效行；缺失映射时重读固定列，继续按逻辑桥端口关联动态 MAC/VLAN，不伪造物理口号。没有 VLAN 也可关联交换机下游。
- 多个 MAC 共用已知接口/端口时仅显示“共享下游 · 交换机/AP待辨”的推测；不猜无管理交换机的品牌、型号和级联层数。
- 保留 1.9.3 桌面样式、手机、全屏、设备筛选及刷新滚动位置。不改网络、代理、交换机或 AP 设置。

前端模拟、实际 Lua 配合假网络客户端和隔离双包检查已完成；实机效果仍需确认。升级后重新登录并强制刷新，历史版本不删除。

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

