# TGEEK OpenWrt + PVE 监控面板

当前配套版本：**TGEEK Panel 1.7.1 + TGEEK Egress 0.1.1**，支持 OpenWrt 24/IPK 与 25/APK。

本次直接优化原面板：出口接口、图谱末端的出口判断、连接明细的识别依据和采样时间都在原有“访问与应用监控”中展示。独立只读采集器继续保留，只更新 TGEEK 自己的文件，不覆盖 OpenWrt、原生 LuCI、主题或其他插件，不改网络、路由、防火墙、DNS 或代理配置。

## 配套下载安装（两个包均需升级）

| 系统 | 主面板 | 独立出口采集扩展 |
|---|---|---|
| OpenWrt 24 / opkg | [Panel 1.7.1 IPK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel_1.7.1-1_all.ipk) | [Egress 0.1.1 IPK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-egress_0.1.1-1_all.ipk) |
| OpenWrt 25 / apk | [Panel 1.7.1 APK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel-1.7.1-r1.apk) | [Egress 0.1.1 APK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-egress-0.1.1-r1.apk) |

[完整下载、校验、升级及查看步骤](TGEEK-Panel-1.7.1-Install.md) · [扩展说明](TGEEK-Egress-0.1.1-Install.md) · [配套 SHA256](TGEEK-Integrated-1.7.1-SHA256SUMS)

已有 1.7.0/0.1.0 时直接安装对应系统的两个新包，不先卸载。只升级扩展不会更新旧主界面。PVE 采集端无需重装。安装后关闭旧标签页，重新登录并强制刷新。

## 本次具体变化

- 原面板增加自动发现的接口、可选运营商备注、IPv4/IPv6 接口地址、默认路由和下一跳。
- 数据来源新增“系统连接与出口”，图谱显示设备、目标、协议与出口判断。
- Mihomo 连接仅按连接 ID + 建立时间准确关联；不按设备 IP 强行匹配出口。
- OAF 图谱末端显示“出口待确认”，明确缺少连接级信息；设备的其他连接出口不会被当成某条应用记录的 WAN。
- 修复扩展页面包含 null 地址、路由或接口记录时的空值访问；可选备注页从自动发现结果提供接口选项。
- 9090 仅是本机 Mihomo 管理 API 的可选端口，不是 WAN 设置。正常 Nikki 采用自动发现，无需填写。
- 保留 1.7.0 的持续挂载、滚动位置与设备筛选；出口采集异步进行，失败不阻塞原模块。

## 使用与边界

正常使用原主面板即可，不必先进入独立扩展页面。可选设置仅保存本插件自己的备注和读取选项，不重写其他插件配置。

接口地址不等于已验证公网出口，代理节点不等于 WAN。只显示“路由推算／待确认”，没有实际包级出接口观测，不产生“已观测”结果。无法关联、过期、存在多候选或标记上下文不完整时保留未知。

已通过主面板 16 组 Node 测试、扩展 null/滚动回归、模型与采集器模拟、四包载荷/所有权核对，以及隔离 APK 新安装和升级检查。尚未完成 OpenWrt 24/25、ARM64、真实浏览器及实际网络路径验收。

## 源码与历史

[主面板源码](source) · [独立出口采集源码](addons/egress) · [全部当前校验条目](SHA256SUMS)

本次同步不删除历史安装包，也不恢复仓库中其他维护操作已删除的文件。旧版 1.7.0、Egress 0.1.0 的文档及版本可用于对照，最新使用方式以上方配套文档为准。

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
