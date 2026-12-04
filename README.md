# TGEEK OpenWrt + PVE 监控面板

当前版本 **TGEEK Panel 1.8.2**，支持 OpenWrt 24/IPK 与 25/APK。

## 下载

| 系统 | 主面板 |
|---|---|
| OpenWrt 24 / opkg | [1.8.2 IPK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel_1.8.2-1_all.ipk) |
| OpenWrt 25 / apk | [1.8.2 APK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel-1.8.2-r1.apk) |

[安装、SNMP 接入、备份恢复与回滚](TGEEK-Panel-1.8.2-Install.md) · [本版校验](TGEEK-Panel-1.8.2-SHA256SUMS) · [源码](source) · [验证范围](source/tests/TOPOLOGY-RESULTS.md)

## 1.8.2 线路图优化

- 有终端关联的 LAN 分支作为主干居中展开；其他本机接口、待定位目标独立分区，不画成同一条物理布线。
- 虚拟/隧道接口默认收起，可一键显示，搜索可揭示匹配项。终端多行排列，全屏/Esc、搜索、缩放、暂停、滚动保持继续保留。
- LLDP 依据优先。缺少 LLDP 时，仅在管理邻居接口与本机 MAC 的唯一动态 FDB 端口一致、且同一接入网络只有一个此类交换机候选时，显示虚线“接入网络推断”。这不证明物理直连，多交换机不猜先后。
- 合并交换机管理地址的单地址重复图标；没有读到 SNMP 的目标明确显示“SNMP 未读通”，不会因为有名称就标成功。
- 移除部分 Net-SNMP 客户端不认识的可选配置项，认证仍仅保留在本地私有文件。

交换机适配采用标准只读 SNMPv2c，明确填写管理 IPv4 地址和只读认证后自动判断关系；不扫描子网、不猜凭据、不硬编码网卡/端口号。兮克 SKS7300-8GPY4XGS、锐捷 RG-NBS3100-48GT4SFP-P-E 的实际数据范围仍需实机验证，独立 AP/Mesh 的无线关联还需要其自身数据。

只修改 TGEEK 自己的文件，保留 OAF、Nikki/Mihomo、MosDNS、硬件网络监控及原设备筛选、滚动修复。不修改 OpenWrt、原生 LuCI、主题、其他插件、网络/VLAN/路由/防火墙/DNS。**已取消的 Egress 出口匹配不恢复，不新增二级菜单。**

16 组 Node 脚本、Lua 5.1 模型、实际归一化器/worker 模拟、隔离 IPK/APK 载荷与升级/配置保留检查通过；未完成真实交换机、路由器/ARM64 和浏览器视觉验证。系统升级可能需要重装插件，详见恢复步骤。保留历史版本与文档，不强制覆盖他人提交。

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
