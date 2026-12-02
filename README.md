# TGEEK OpenWrt + PVE 监控面板

当前版本 **1.5.4**：独立监控页面、响应式布局，支持 OpenWrt 24.10 IPK 和 25.12 APK。已有深层页面书签仍按书签进入；从 LuCI 默认入口登录后优先进入监控面板。

## 安装文件直接下载

| 安装位置 | 文件 |
| --- | --- |
| OpenWrt 24.10 | [IPK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.5.4/luci-app-tgeek-panel_1.5.4-1_all.ipk) |
| OpenWrt 25.12 | [APK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.5.4/luci-app-tgeek-panel-1.5.4-r1.apk) |
| PVE 宿主机 | [独立采集端安装包](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.5.4/TGEEK-PVE-Exporter-1.3.8-6-InstallKit.tar.gz) |
| 源码与双版本安装包 | [完整包](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.5.4/TGEEK-Panel-1.5.4-Dual-OpenWrt24-25.tar.gz) |

也可在本仓库文件列表直接下载 IPK、APK 和 PVE 安装包。

## OpenWrt 24.10（只在 OpenWrt 执行）

```sh
cd /tmp
wget -O luci-app-tgeek-panel_1.5.4-1_all.ipk 'https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.5.4/luci-app-tgeek-panel_1.5.4-1_all.ipk'
opkg install /tmp/luci-app-tgeek-panel_1.5.4-1_all.ipk
/etc/init.d/rpcd restart
```

## OpenWrt 25.12（只在 OpenWrt 执行）

```sh
cd /tmp
wget -O luci-app-tgeek-panel-1.5.4-r1.apk 'https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.5.4/luci-app-tgeek-panel-1.5.4-r1.apk'
apk add --allow-untrusted /tmp/luci-app-tgeek-panel-1.5.4-r1.apk
/etc/init.d/rpcd restart
```

APK 未以此前 DiskMan 的私钥签名，使用上述本地安装参数；不修改系统全局签名策略。安装后退出登录，从 `/cgi-bin/luci/` 重新登录并强制刷新浏览器。

已经安装旧的 `luci-app-tgeek-flowmap` 扩展时，先确认主包安装成功，再用对应包管理器移除旧扩展，避免重复展示。完整步骤见 [面板安装/升级/卸载文档](TGEEK-Panel-1.5.4-Install.md)。

## PVE 首次安装（只在 PVE 宿主机执行）

```bash
cd /tmp
wget -O TGEEK-PVE-Exporter-1.3.8-6-InstallKit.tar.gz 'https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.5.4/TGEEK-PVE-Exporter-1.3.8-6-InstallKit.tar.gz'
tar -xzf TGEEK-PVE-Exporter-1.3.8-6-InstallKit.tar.gz
cd tgeek-pve-exporter-1.3.8-6
bash setup.sh
```

安装器会提示输入 **PVE 实际地址、OpenWrt 访问 PVE 时的源地址、端口**，并生成监控 Token。默认文档示例为 OpenWrt `192.168.2.1`、PVE `192.168.2.254`；必须按实际网络填写。将同一枚 Token 配置到 OpenWrt，具体命令见 [PVE 专用安装、地址修改、验证与卸载文档](TGEEK-PVE-Install.md)。

**PVE 已正常采集的设备无需因为升级面板而重装。** 采集程序沿用 1.3.8-6，安装工具补齐辅助命令及保留 Token 的地址修改方式。

## 本版主要变化

- 顶部标题调整为“系统”，增加 OpenWrt 固件版本及自身系统运行时间；运行时间复用已有采样刷新，无额外轮询。

- 双栏顶部对齐，取消强制等高留白；恢复紧凑 CPU 温度趋势，默认展开；采集说明默认折叠。
- 磁盘温度详情集中到顶部“固态与磁盘硬件”，沿用原采样刷新。
- 单 WAN 不再重复显示总汇总和同一 WAN 卡片的速率/累计量；多 WAN 保留合计，同设备 IPv6 别名去重。
- 地址和在线时长每卡片只出现一次；原采集算法不变。
- CPU 型号、系统报告核心/线程、内存、磁盘型号、容量、接口；虚拟机清单与宿主机信息明确区分。
- 原温度、CPU、网卡、LAN 设备流量、可选 MosDNS/Nikki/OAF 统一显示；缺失模块不伪造数据。
- 图谱与统计卡紧凑显示，默认展开；底部一行品牌签名。
- OAF 有有效记录时优先显示；缺失时自动回退到 Nikki/Mihomo，手动选择在本页刷新时保留。

## 安全与统计边界

保持 LuCI 登录认证与固定采集命令 ACL，不新增匿名权限，不修改原生认证、网络/防火墙配置，不上传监控数据，不附带真实 Token/密码/私钥。PVE exporter 只绑定明确内网地址，校验来源 IP 和 Bearer Token；HTTP 方案适用于可信管理内网，不应映射公网。

经交换机直接转发、未经过路由器的流量不能完整统计，分载及代理也会影响可观测范围。DNS 查询不等于网页访问；应用记录数不等于流量字节。累计值不是运营商账单。

本地已验证打包结构、两包载荷一致性、升级、去重与原采集程序一致性，以及 PVE 请求认证。真实 OpenWrt 24.10/25.12 和主题显示仍需设备验收。

钛极科技 · TGEEK · 智生活 高效率 · www.tgeektech.com · support@tgeektech.com
