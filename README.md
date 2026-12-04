# TGEEK OpenWrt + PVE 监控面板

当前版本 **TGEEK Panel 1.7.2**，支持 OpenWrt 24/IPK 和 25/APK。

**出口匹配功能已按用户要求取消。现在只安装主面板，不再安装 TGEEK Egress 扩展。**

## 下载与取消步骤

| 系统 | 主面板安装包 | 已安装出口扩展时需卸载 |
|---|---|---|
| OpenWrt 24 / opkg | [Panel 1.7.2 IPK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel_1.7.2-1_all.ipk) | `opkg remove luci-app-tgeek-egress` |
| OpenWrt 25 / apk | [Panel 1.7.2 APK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel-1.7.2-r1.apk) | `apk del luci-app-tgeek-egress` |

[完整安装、取消菜单与验证命令](TGEEK-Panel-1.7.2-Install.md) · [SHA256 校验](TGEEK-Panel-1.7.2-SHA256SUMS)

先成功升级面板，再卸载扩展，最后重启 rpcd、关闭旧标签页并重新登录强制刷新。只升级主面板不会自动卸载另一个软件包，不能省略卸载扩展这一步。

## 1.7.2 变化

- 取消出口接口区块、匹配汇总、“系统连接与出口”数据来源、图谱出口末端和连接明细出口依据。
- 主面板停止出口采集调用，并移除相关执行权限。
- 卸载扩展会去掉“出口与连接”“出口显示设置”两个二级菜单及独立采集器。
- 保留原有 OAF、Nikki/Mihomo、MosDNS、硬件、网络和设备监控。
- 保留 1.7.0 的持续挂载、滚动位置修复和设备筛选，保留空数组项过滤。

仅更新 TGEEK 自己的文件，不修改 OpenWrt、原生 LuCI、主题、网络、路由、防火墙、DNS 或其他插件配置。PVE 采集端不需要重装。

## 验证与源码

15 组 Node 回归测试通过；双包载荷与所有权已检查。隔离 apk-tools v3 测试确认升级加卸载后菜单和采集器移除，原面板保留。尚未完成 OpenWrt 24/25、ARM64 实机验证。

[当前主面板源码](source) · [校验文件](SHA256SUMS)

Egress 实现已从活动源码撤下，历史源码保留在 Git 提交记录，历史安装包不再推荐安装。旧文档顶部已标注取消状态；本次不会恢复仓库其他维护操作已删除的历史文件。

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
