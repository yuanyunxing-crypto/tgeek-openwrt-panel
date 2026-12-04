# TGEEK OpenWrt + PVE 监控面板

当前版本 **TGEEK Panel 1.8.1**：在现有主面板加入自动网络拓扑，支持 OpenWrt 24/IPK 和 25/APK。首版已做模拟与隔离包测试，交换机及路由器实机待用户验证。

## 下载与安装

| 系统 | 安装包 |
|---|---|
| OpenWrt 24 / opkg | [Panel 1.8.1 IPK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel_1.8.1-1_all.ipk) |
| OpenWrt 25 / apk | [Panel 1.8.1 APK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel-1.8.1-r1.apk) |

[完整安装、交换机接入、配置恢复与回滚说明](TGEEK-Panel-1.8.1-Install.md) · [本版 SHA256](TGEEK-Panel-1.8.1-SHA256SUMS) · [源码](source) · [测试范围](source/tests/TOPOLOGY-RESULTS.md)

## 1.8.1 紧凑排列与全屏查看

同层节点过多时按画布宽度分成多行，减少横向跨度，利用纵向空间。侧边通道连接换行节点，保留真实父子关系。

拓扑工具栏新增“全屏查看 / 退出全屏”，铺满浏览器窗口，支持 Esc 返回，保留当前缩放与画布位置。全屏下仍可搜索、缩放和查看节点，自动刷新不退出全屏。采集逻辑沿用 1.8.0。

## 网络拓扑

- 直接放在现有主面板，不新增二级菜单。搜索、缩放、画布滚动、终端收起、暂停刷新、节点依据详情。
- 默认使用本机接口、桥/VLAN、邻居、有效 DHCP 租约；本机 hostapd 或已运行 lldpd 可增强无线/LLDP 关系。
- 可选接入兮克 SKS7300-8GPY4XGS 与锐捷 RG-NBS3100-48GT4SFP-P-E：通过标准只读 SNMPv2c 采集接口、LLDP 和 MAC 表，不依赖 SSH 或厂商 Web 私有接口。
- 只需一次性提供管理 IPv4 地址和只读认证，无需手动配置层级。标准 MIB 实际开放范围待实测；不保证所有同品牌固件一致。
- LLDP 定位邻居；FDB 只显示端口下游，不能证明终端直连。上联、分支或端口不明确时保留未知，不生成假布线。
- 页面隐藏、折叠或暂停时不启动新采集；有缓存、超时、节点与数据量上限，刷新保持缩放与滚动位置。

保留原 OAF、Nikki/Mihomo、MosDNS、硬件、网络、设备筛选与 1.7.0 的持续挂载/滚动修复。**原出口匹配继续取消，不安装 TGEEK Egress 扩展**；若仍有旧扩展菜单，见安装说明卸载它。

只修改 TGEEK 自身文件，不覆盖 OpenWrt、原生 LuCI、主题及其他插件文件，不修改网络、路由、防火墙、DNS 或交换机配置。不把逻辑路由或代理链当物理布线。系统升级可能需重装插件，配置备份/恢复流程已写明。

15 组原有 Node 回归脚本与新增拓扑测试、Lua 5.1 模型/实际归一化器及模拟 worker、隔离 APK 升级/配置保留/卸载、双包权限检查通过。未完成实际交换机、OpenWrt 24/25、ARM64 或浏览器视觉验证；不宣称完整物理拓扑或真实 WAN 归属。

历史版本继续保留，可按说明回到 [1.7.2](TGEEK-Panel-1.7.2-Install.md)。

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
