# TGEEK Panel 1.6.9 安装与升级

## 安装包选择

| 系统 | 安装包 | 包内版本 |
| --- | --- | --- |
| OpenWrt 24.10 / opkg | luci-app-tgeek-panel_1.6.9-1_all.ipk | 1.6.9-1 |
| OpenWrt 25.12 / apk | luci-app-tgeek-panel-1.6.9-r1.apk | 1.6.9-r1 |
| PVE 宿主机 | TGEEK-PVE-Exporter-1.3.8-6-InstallKit.tar.gz | 采集程序沿用 1.3.8-6 |

IPK 和 APK 共用同一面板源码；版本格式遵循各包管理器习惯。内部 version 文件统一显示 1.6.9-r1。PVE 安装包在宿主机运行，不能用 opkg/apk 安装。

## 1.6.9 滚动修复

自动刷新时保留设备应用记录列表与卡片的滚动位置，包括采集期间用户继续滚动的位置。切换设备、来源或前 8 台/全部时重置。模拟回归检查通过，真实浏览器和路由器待验证。

## 本版修复与界面

- 24/25 共用同一套紧凑 UI，面板最大宽度 1440px 居中，窄屏自适应。
- 按内容计算高度，左右自动等高，长列表内部滚动；硬件来源说明与 LAN 统计说明贴在各自框底部。CPU 曲线使用独立绘图区并限制边界，修复横向溢出。
- 设备筛选增加“返回全部设备”，再次点击相同设备可取消筛选。
- LAN 只有一份设备列表，同列显示实时收发和累计接收/发送。
- 新增设备网卡驱动、MAC、PCI 标识与当前链路协商速率；虚拟网卡单独标注，协商速率不是测速结果。
- OAF6 使用已确认的 appfilter dev_list → devlist/applist，一次读取；OAF7 沿用其 LuCI 记录接口。旧版识别记录不冒充连接、字节数或实时速率。
- Nikki/OAF/MosDNS 各自独立处理失败；短暂失败最多保留 90 秒本页快照，旧速率暂停。
- 未添加外部监听、遥测或写入接口，保留 LuCI 登录认证。PVE 采集端不需要随面板升级。

## 沿用的系统信息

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
- 原 CPU/温度、网卡、LAN/PVE 采集与计算口径不变；本次仅修复软件模块发现/刷新和调整展示。
- 独立页面 `/cgi-bin/luci/admin/tgeek`，从 `/cgi-bin/luci/` 登录后优先进入；原生概况保持可访问。旧书签直接指向概况时不会强行跳走。
- CPU/磁盘硬件清单、响应式双栏、缩小的应用图谱、底部一行签名继续保留。

## OpenWrt 24.10：IPK

在路由器 SSH 中下载（需要已安装 curl），或手动上传到 `/tmp`：

```sh
cd /tmp
curl -4 -fL --connect-timeout 10 --max-time 120 \
  -o luci-app-tgeek-panel_1.6.9-1_all.ipk \
  'https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel_1.6.9-1_all.ipk'
ls -lh luci-app-tgeek-panel_1.6.9-1_all.ipk
```

确认下载成功且文件不是空文件，再安装：

```sh
opkg install /tmp/luci-app-tgeek-panel_1.6.9-1_all.ipk
/etc/init.d/rpcd restart
```

依赖缺失时，先 `opkg update`，确认软件源与当前固件版本一致，再执行安装。不要使用 `--force-depends` 掩盖依赖错误。

## OpenWrt 25.12：APK

在路由器 SSH 中下载（需要已安装 curl），或手动上传到 `/tmp`：

```sh
cd /tmp
curl -4 -fL --connect-timeout 10 --max-time 120 \
  -o luci-app-tgeek-panel-1.6.9-r1.apk \
  'https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel-1.6.9-r1.apk'
ls -lh luci-app-tgeek-panel-1.6.9-r1.apk
```

确认下载成功且文件不是空文件，再安装：

```sh
apk add --allow-untrusted /tmp/luci-app-tgeek-panel-1.6.9-r1.apk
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

## 1.6.9 验收说明

用户已确认本版页面显示正常。24/25 共用同一源码与排版；保留 OAF6 dev_list 兼容、返回全部设备、网卡信息和原采集逻辑。PVE 采集程序仍为 1.3.8-6，无需因面板升级重装。

## 1.6.9 滚动更新

刷新时恢复 LAN 列表 scrollTop 和页面位置；现有设备保留顺序，新设备追加末尾。原有流量、累计值、在线状态和展开状态继续更新。仍沿用周期采样和界面重绘，不是暂停采集。需在设备上验证滚动效果。
