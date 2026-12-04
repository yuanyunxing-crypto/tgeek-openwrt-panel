# TGEEK OpenWrt + PVE 监控面板

当前版本 **TGEEK Panel 1.8.3**，支持 OpenWrt 24/IPK 与 25/APK。

## 下载

| 系统 | 主面板 |
|---|---|
| OpenWrt 24 / opkg | [1.8.3 IPK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel_1.8.3-1_all.ipk) |
| OpenWrt 25 / apk | [1.8.3 APK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel-1.8.3-r1.apk) |

[安装、只读接入、备份恢复与回滚](TGEEK-Panel-1.8.3-Install.md) · [本版校验](TGEEK-Panel-1.8.3-SHA256SUMS) · [源码](source) · [测试范围](source/tests/TOPOLOGY-RESULTS.md)

## 1.8.3 逻辑接入与交换机管理

- 默认逻辑图中，LAN、WAN、Docker、Nikki/已读到的本机隧道位于软路由下方同级。Docker 网络和容器端点挂在 Docker 下；WAN 分支连接“上联网络（运营商未识别）”。
- 可切换“采集关系”。同一台交换机承载多个 VLAN 时，逻辑接入位置不代表整台机箱的物理上下级。管理地址可达与物理直连分开标识。
- 读取 Q-BRIDGE VLAN、成员/无标签端口、PVID 和 FDB-ID 映射；不根据 VLAN1/VLAN2 的数字猜 LAN/WAN 用途，不把 FDB-ID 当 VLAN-ID。
- 交换机卡片直接显示管理 IP；可读时通过 IPv4 IP-MIB/IF-MIB 显示管理地址绑定接口。VLAN/SVI 不等于专用物理管理口，缺失时不猜。
- 本机 Docker CLI 通过明确的本地 socket 只读采集网络驱动和端点。bridge/host/macvlan/ipvlan 接入可区分，未有连接证据时不把容器固定判成 LAN/WAN；当前默认路由只显示为候选。
- 保留全屏/Esc、多行排列、搜索、设备筛选、缩放/滚动保持，不增加二级菜单。

默认路由来自当前 main 表，非连接实际出口；隧道默认路由不冒充运营商，不访问第三方查询运营商或公网 IP。SNMP 仅使用明确配置的 IPv4 管理地址和只读认证，不扫描或猜凭据。

只改 TGEEK 自身文件，不修改 OpenWrt、原生 LuCI、主题、交换机、其他插件及网络/VLAN/路由/防火墙/DNS。保留原有硬件、网络、OAF、Nikki/Mihomo、MosDNS 功能，已取消的 Egress 出口匹配不恢复。

16 组 Node 回归脚本、Lua 5.1 VLAN/管理接口/Docker/路由模型、归一化器和九子树 worker 模拟、隔离双包升级/配置保留验证通过；实际交换机/Docker/路由器/ARM64 与浏览器视觉尚未验证。历史版本保留，系统升级恢复说明见安装文档。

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
