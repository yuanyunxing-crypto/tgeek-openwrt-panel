# TGEEK Panel 1.5.4 安装与升级

## 安装包选择

| 系统 | 安装包 | 包内版本 |
| --- | --- | --- |
| OpenWrt 24.10 / opkg | luci-app-tgeek-panel_1.5.4-1_all.ipk | 1.5.4-1 |
| OpenWrt 25.12 / apk | luci-app-tgeek-panel-1.5.4-r1.apk | 1.5.4-r1 |
| PVE 宿主机 | TGEEK-PVE-Exporter-1.3.8-6-InstallKit.tar.gz | 采集程序沿用 1.3.8-6 |

IPK 和 APK 共用同一面板源码；版本格式遵循各包管理器习惯。内部 version 文件统一显示 1.5.4-r1。PVE 安装包在宿主机运行，不能用 opkg/apk 安装。

## 本版新增

- 顶部“CPU 与系统硬件”更名为“系统”。
- 新增固件版本：只读解析本机 `/etc/openwrt_release`，缺失时回退到 `/etc/os-release`，不执行文件内容。
- 新增 OpenWrt 系统运行时间：读取 `/proc/uptime`，沿用已有总帧每 5 秒刷新，不增加后台采集或轮询。
- PVE 模式此处也显示 OpenWrt 来宾自身的固件和运行时间，和宿主机运行时间明确区分。

## 沿用的界面调整

- 硬件与网络/LAN 保持双栏顶部对齐，取消强制等高撑出的留白；宽屏核心两列，小屏自动排列。
- 恢复本机与 PVE CPU 温度趋势，默认展开；绘图区约 110px 高，蓝色细线与浅色虚线网格，坐标文字固定 10px，不随图形缩放。最近最多 24 次有效采样，无数据不伪造。
- 磁盘温度明细移入顶部“固态与磁盘硬件”，并移除硬件状态中的重复磁盘温度卡片。温度沿用原采样刷新，区分本机与 PVE 来源，不把宿主机温度绑定到来宾磁盘名称。
- 采集/来源/统计说明默认折叠，点击后可查看；采集失败等必要告警仍显示。

- 访问与应用模块优先展示有有效记录的 OAF；没有有效 OAF 数据时回退到 Nikki/Mihomo。用户手动选定模块后保留本页选择，刷新不强制切换。

## 沿用的网络去重

- 一条 WAN：不再重复显示大号 WAN 总速率和总累计量，只保留 WAN 卡片中的实时收发与累计值。
- 多条独立 WAN：仍显示合计速率和累计量；同一流量设备上的 WAN/IPv6 别名不重复相加或生成卡片。
- 地址和在线时长每张卡片只显示一遍；累计量与链路信息保留。
- 原 CPU/温度、网卡、LAN/PVE 数据采集程序及计算口径不变。
- 独立页面 `/cgi-bin/luci/admin/tgeek`，从 `/cgi-bin/luci/` 登录后优先进入；原生概况保持可访问。旧书签直接指向概况时不会强行跳走。
- CPU/磁盘硬件清单、响应式双栏、缩小的应用图谱、底部一行签名继续保留。

## OpenWrt 24.10：IPK

将 IPK 上传到 `/tmp`：

```sh
opkg install /tmp/luci-app-tgeek-panel_1.5.4-1_all.ipk
/etc/init.d/rpcd restart
```

依赖缺失时，先 `opkg update`，确认软件源与当前固件版本一致，再执行安装。不要使用 `--force-depends` 掩盖依赖错误。

## OpenWrt 25.12：APK

将 APK 上传到 `/tmp`：

```sh
apk add --allow-untrusted /tmp/luci-app-tgeek-panel-1.5.4-r1.apk
/etc/init.d/rpcd restart
```

APK 未以你之前 DiskMan 的私钥签名；现有公钥不能为它提供信任。上述命令只为这次本地包安装允许未受信任签名，不修改系统全局签名策略。

## 已安装旧独立 Flowmap 扩展

先确认新主包安装成功，再按系统执行其中一条：

```sh
# 24.10
opkg remove luci-app-tgeek-flowmap

# 25.12
apk del luci-app-tgeek-flowmap
```

随后 `/etc/init.d/rpcd restart`。如果没安装旧扩展，无需执行。不要预先卸载主面板。

退出登录，从路由器 `/cgi-bin/luci/` 重新登录，Ctrl/Cmd + Shift + R 强制刷新。完整源码包中的 `install.sh` 会自动选择 opkg 或 apk，并处理旧扩展。

## PVE 使用

面板已有 PVE 配置会保留，不需要因为更换 IPK/APK 重装宿主机。首次安装请使用独立 PVE 包里的 `PVE-Install.md`：其中单独列出 PVE 命令和 OpenWrt 命令，不要混用。

默认示例地址：OpenWrt `192.168.2.1`，PVE `192.168.2.254`，端口 `18765`。地址只是安装示例，不影响 LAN 设备/逻辑接口自动发现。

## 性能与安全

- 新硬件清单每次进入读取一次 `/proc`、`/sys`，不额外扫描 SMART，不采集磁盘序列号。
- 总帧浏览器轮询 5 秒；CPU/PVE/可选软件模块约 15 秒。隐藏标签页暂停新请求，没有新增后台常驻采集进程。
- 登录会话 ACL 只授权固定采集命令。未增加匿名权限、外部上传或网页配置写入功能。
- 本地可选模块有有效数据才显示，不自动安装 MosDNS/Nikki/OAF。OAF 不同版本接口可能不同，缺失时隐藏，不模拟数据。
- 不修改原生 LuCI 源码、网络、防火墙或分载配置。授权用户是否能从外部访问仍由原 LuCI 暴露策略决定。
- 同网段经交换机直接转发、未经过路由器的流量无法完整统计；分载、代理也可能影响可观测范围。
- 累计量沿用原接口/连接计数口径，不代表永久保存的运营商账单数据。

## 验证

```sh
cat /usr/share/tgeek-panel/version
/usr/libexec/tgeek-panel-hardware
sh /usr/share/tgeek-panel/verify.sh
```

本地已检查官方 IPK 打包格式、APK 升级、两包载荷一致性、原采集程序一致性，以及单/多 WAN 展示、数据模型、权限和 PVE 请求认证。尚未在你的真实 24.10/25.12 路由器和主题上执行安装验收。

## 卸载

```sh
# 24.10
opkg remove luci-app-tgeek-panel

# 25.12
apk del luci-app-tgeek-panel
```

选对应命令，随后重启 rpcd、退出重新登录。不会卸载 MosDNS/Nikki/OAF 或停止 PVE exporter。备份代码位于 `/root/tgeek-panel-backups/`，不自动回装旧版。

钛极科技 · TGEEK · 智生活 高效率 · www.tgeektech.com · support@tgeektech.com
