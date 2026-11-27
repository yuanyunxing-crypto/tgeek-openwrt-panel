# TGEEK OpenWrt + PVE Panel V1.3.8-4

**OpenWrt / Proxmox VE 硬件与网络监控面板**  
**发布版本：** `1.3.8-4` ｜ **安装包：** `luci-app-tgeek-panel_1.3.8-4_all.ipk` ｜ **状态：** 候选发行版（尚未完成所有目标设备实机验收）

> 本项目在 OpenWrt LuCI 状态页面中展示 CPU 使用率与温度、内存、磁盘温度、WAN/LAN 接口、局域网设备及部分流量信息。物理 OpenWrt 可独立运行；OpenWrt 虚拟机可选连接 PVE 宿主机 exporter，展示宿主机硬件数据。V1.3.8-4 主要修正四网卡布局及 PVE 物理网口连接状态。

## 1. 功能概览

| 模块 | 能力 | 说明 |
|---|---|---|
| CPU | 总使用率、按核心使用率、温度趋势 | 物理机从本机采集；PVE 模式显示宿主机 CPU |
| 温度 | CPU 封装及可匹配的每核心温度 | 按 `hwmon` 的真实标签匹配，缺失测点不虚构数据 |
| 内存 | OpenWrt 当前实例内存占用 | **PVE 虚拟机也只显示 OpenWrt 虚拟机内部内存**，不使用宿主机内存值 |
| 磁盘 | NVMe、SATA/mSATA 温度 | NVMe 读 `hwmon`；SATA/mSATA 优先通过 `smartctl` 读取 SMART |
| 网络 | WAN/LAN 自动发现、流量速率与累计、PPPoE 本次在线时长 | 多 WAN 按实际接口发现；WAN 统计与 PVE 网卡统计分别展示 |
| PVE 网口 | `nic0`、`nic1` 等端口的连接状态、速率、双工、字节数 | 取决于 PVE exporter 实际返回的端口字段 |
| LAN 终端 | ARP/邻居表/DHCP 租约发现及在线状态 | `STALE` 和 DHCP 租约不等于确认在线；“未确认”不等于离线 |
| 设备流量 | conntrack 可见连接的设备近似统计 | 不等同于精准、全网全流量计费；软件分载、交换机内网互传等会影响结果 |
| 页面刷新 | CPU/PVE 轻量刷新约 15 秒 | 页面关闭或隐藏后不再持续发起浏览器端 CPU 轮询；非后台定时监控服务 |

### V1.3.8-4 主要变化

- 当有四张网卡卡片（如 LAN、WAN、PVE nic0、nic1）时，宽屏显示为**四列同排**，不再出现第四张独占第二行的大空白。
- 宽屏按数量布局：1、2、3、4 张分别为 1、2、3、4 列；5～6 张为 3 列；7 张及以上最多 4 列；较窄屏幕自动切换 2 列或 1 列。
- PVE `carrier` 字段兼容布尔值 `true`、数字 `1` 和字符串 `"1"`，修复真实连接却显示“未连接”的部分场景。
- 延续 V1.3.8-3 的高连接数统计策略和 V1.3.8-2 的多磁盘温度功能。
- 继承 LuCI 主题样式，**不修改 Bootstrap 的 `cascade.css`**，不安装旧 `tgeek-openwrt-ui` 主题或登录页。

## 2. 运行模式和数据来源

| 指标 | 物理 OpenWrt | PVE 中的 OpenWrt 虚拟机 |
|---|---|---|
| CPU 使用率与核心使用率 | OpenWrt 本机 `/proc/stat` | PVE 宿主机 `/proc/stat`（需兼容 exporter） |
| CPU / 核心温度 | OpenWrt 本机 `hwmon` | PVE 宿主机传感器（需 exporter） |
| **内存占用** | **OpenWrt 本机 `/proc/meminfo`** | **OpenWrt 虚拟机内部 `/proc/meminfo`** |
| NVMe 温度 | OpenWrt 本机 | PVE 宿主机（需 exporter） |
| SATA/mSATA 温度 | OpenWrt 能直接访问的磁盘 | 虚拟机一般不能直接读取宿主机物理盘 SMART；本版不会自动穿透读取 |
| WAN、LAN、PPPoE、LAN 终端 | OpenWrt 本机 | OpenWrt 虚拟机 |
| PVE 宿主机物理端口 | 不适用 | exporter 返回的物理端口 |

**注意：** 显示的“PVE CPU 使用率”是**宿主机整体 CPU 使用率**，并非 OpenWrt 虚拟机独占的 CPU 使用率。若硬件没有独立核心温度，显示“未提供”，不会把封装温度复制到每个核心。

## 3. 环境要求与依赖

本发行包面向 **使用 `opkg` 的 OpenWrt 24.10.x（例如 x86/64）**。在采用 `apk` 包管理器的系统上，不能直接安装此 `.ipk`。

IPK 元数据已声明依赖，正常情况下由 `opkg` 从与固件版本、架构匹配的软件源补齐：

```text
luci-base
rpcd-mod-file
jsonfilter
ip-full
coreutils-timeout
smartmontools
```

- `smartmontools` 在该发行包中为**包级依赖**；SATA/mSATA 温度功能实际依赖它。未检出温度不意味着磁盘损坏。
- `ubus`、`uci`、`awk`、`wget` 等为 OpenWrt 运行环境及采集所需工具；具体是否可用以系统实际情况为准。
- 需要能正常访问 OpenWrt 官方或适配固件的软件源；缺包、软件源不可访问时安装会失败，不应使用 `--force-depends` 强装。
- 对于 PVE 模式，**PVE exporter 是独立部署的软件**，不包含在 OpenWrt IPK 中。其服务需配置私网监听、来源 IP 限制和 Bearer Token。

## 4. 下载与包结构

本次发行物：

```text
TGEEK-Panel-V1.3.8-4-Distribution.tar.gz
└── TGEEK-Panel-V1.3.8-4/
    ├── luci-app-tgeek-panel_1.3.8-4_all.ipk
    ├── README.md                    # 发行变更摘要
    └── tgeek-panel-v1.3.8-4-source.tar.gz
```

安装后的主要文件：

```text
/www/luci-static/resources/view/status/include/15_tgeek_temperature.js
/usr/libexec/tgeek-panel-sensors
/usr/libexec/tgeek-panel-cpu
/usr/libexec/tgeek-panel-pve
/usr/libexec/tgeek-panel-disks
/usr/share/rpcd/acl.d/tgeek-panel.json
/usr/share/tgeek-panel/configure-pve.sh
/usr/share/tgeek-panel/verify.sh
/usr/share/tgeek-panel/version
```

IPK 直接部署当前版本文件。源码包内的旧 Shell 安装器仅用于历史维护，**不要用它覆盖本版 IPK 安装**；旧安装器的版本标记可能不是 1.3.8-4。

## 5. 全新安装：物理 OpenWrt

### 5.1 检查设备环境

```sh
cat /etc/openwrt_release
opkg --version
ubus call system board
```

确认使用 OpenWrt 24.10.x / `opkg`，且 `/tmp` 有足够空间。建议先保存现有配置及旧版 IPK，特别是生产环境主路由。

### 5.2 将安装包上传至 `/tmp`

可通过 LuCI「系统 → 软件包」上传 `.ipk`；若系统把上传文件命名为 `/tmp/upload.ipk`，安装命令应使用这个**实际路径**。

通过 SSH 安装的示例：

```sh
opkg update
opkg install /tmp/luci-app-tgeek-panel_1.3.8-4_all.ipk
```

也可以在 LuCI 软件包管理器中直接安装上传的 IPK。**不能把上面的文件名当成设备上已存在的文件**，需先上传。

### 5.3 首次验证

```sh
opkg status luci-app-tgeek-panel | grep -E 'Package:|Version:'
cat /usr/share/tgeek-panel/version
sh /usr/share/tgeek-panel/verify.sh
/usr/libexec/tgeek-panel-cpu | head -30
/usr/libexec/tgeek-panel-disks | head -30
```

正常情况下 `Version` 为 `1.3.8-4`。打开 LuCI **状态 → 概览**，找到「TGEEK · 硬件与网络监控」。首次安装 RPC ACL 后，应退出 LuCI 重新登录，并对浏览器进行强制刷新，以清除旧 JavaScript 缓存。

**不必重启 OpenWrt、重新拨号 WAN 或修改 mwan3 / 防火墙。**

## 6. PVE 虚拟机安装和连接

### 6.1 OpenWrt 虚拟机

在 OpenWrt VM 内按第 5 节安装同一 IPK。没有 PVE exporter 时，不能得到宿主机真实温度；仅依靠虚拟机内的传感器不一定能读取物理 CPU 或 NVMe 温度。

### 6.2 PVE 宿主机 exporter

PVE 需要单独安装**与本版结构化 CPU 数据协议兼容**的 exporter（既有 RC3-5 版本可继续使用）。本 V1.3.8-4 分发包**不包含** PVE exporter 安装程序，不应拿 OpenWrt IPK 在 PVE 上安装。

既有部署范例（仅表示已有系统的配置形式，不应直接照搬 IP）：

```text
PVE 宿主机内网地址：192.168.2.254
允许访问的 OpenWrt 地址：192.168.2.1
端口：18765
认证：与 OpenWrt 一致的 Bearer Token
```

在 PVE 上检查现有服务：

```bash
systemctl is-active tgeek-pve-exporter.service
systemctl status tgeek-pve-exporter.service --no-pager
ss -lntp | grep 18765
```

如需升级 PVE exporter，使用对应版本的**独立 PVE 安装包**及其安装说明。升级前备份 `/etc/default/tgeek-pve-exporter` 和 systemd 单元；注意配置文件可能包含 Token，**不要公开粘贴**。既有服务可工作时不要随意换 Token、改端口或放开来源白名单。

### 6.3 在 OpenWrt 配置 PVE 连接

```sh
sh /usr/share/tgeek-panel/configure-pve.sh status
```

首次配置（把地址、端口、Token 替换为你的实际值）：

```sh
sh /usr/share/tgeek-panel/configure-pve.sh enable PVE_IP 18765 TOKEN
```

该脚本要求 PVE IP 为局域网 IPv4、Token 至少 32 字符，并将配置写入 `/etc/config/tgeek-panel`。直接把 Token 写在命令行会进入 Shell 历史或短时进程参数；建议在受信任的 SSH 环境操作，不要在公开日志中暴露 Token。若已有正确配置，不必重复执行 `enable`。

启用后检查**实际连接而不是仅检查配置文件**：

```sh
sh /usr/share/tgeek-panel/verify.sh
/usr/libexec/tgeek-panel-pve | grep -E '^(TGEEK_MEM|TGEEK_PVE)' | cut -c1-160
```

应看到 `TGEEK_MEM` 为虚拟机内存占用，而 `TGEEK_PVE` 提供 PVE 结构化信息。PVE CPU 核心百分比需要兼容的新 exporter；旧 exporter 可能只提供 `sensors` 温度文本。

关闭 PVE 数据显示而保留本机 OpenWrt 面板：

```sh
sh /usr/share/tgeek-panel/configure-pve.sh disable
```

该操作只修改 TGEEK PVE 监控开关，不修改路由器网络配置。

## 7. 数据刷新和硬盘温度策略

- CPU：浏览器页面可见时轻量请求，约每 15 秒刷新；页面隐藏或离开监控视图后停止对应浏览器轮询。
- NVMe：从 `hwmon` 读取温度，不依赖磁盘 SMART 扫描。
- SATA / mSATA：通过 `smartctl` 读取；刷新间隔至少 240 秒，检查缓存最多显示 900 秒以内的记录，较旧记录会标注“上次检测”。
- SATA HDD：调用 `smartctl -n standby`，尽量不唤醒已经待机的机械盘。磁盘桥接器、驱动和 SMART 支持不同可能导致读不到温度。
- SMART 扫描由页面触发，使用短超时和锁控制；关闭页面后不再产生新轮询，但已启动的一次扫描可能完成。
- 不部署独立 CPU 温度后台定时任务；浏览器关闭后不承诺持续收集温度历史。温度趋势是当前页面会话的有效采样，并非持久化监控数据库。

物理 OpenWrt 若使用 DiskMan，可以用 DiskMan SMART 显示做人工对照；**面板并不抓取 DiskMan 网页**。两者对设备的命名和识别能力可能不同。

## 8. 多 WAN 与局域网设备流量

### WAN / LAN

- WAN 从实际网络接口及防火墙 WAN 区域等信息发现，不假定只有 `wan`、`wan2`。
- IPv4/IPv6 共用同一底层 PPPoE 设备时应避免重复计入 WAN 汇总。
- PPPoE 卡片的“本次拨号在线”从当前接口状态计算，**不是路由器开机时长**。
- PVE 物理网卡是宿主机统计，不纳入 OpenWrt WAN 汇总。
- 图表仅展示接口可观测流量；物理端口速率和 PPPoE 的协商速率是不同概念，缺失时显示“—”。

### LAN 终端发现与在线状态

- 在线：根据邻居表 `REACHABLE`/`PERMANENT` 或近期可见流量判断。
- 未确认：只有 DHCP 租约、`STALE` 或不能证明当前在线的邻居记录。
- 离线：需要明确的失败状态等证据；设备禁用 ICMP 或省电时仍可能出现判断偏差。
- 同网段、交换机内部直接传输，可能根本不经过 OpenWrt 的路由计数。

### 高连接数下的统计限制

V1.3.8-3 起，不再因为超过 2,000 条 conntrack 记录直接放弃整轮统计。当前源码有下列**采集保护限额**：

| 项目 | 限额 |
|---|---:|
| 单轮连接扫描的时间上限 | 约 8 秒 |
| 单轮连接行数安全上限 | 100,000 条 |
| 设备累计记录数 | 256 |
| 连接状态文件 | 8 MiB |
| 设备 RPC 汇总输出 | 48 KiB |
| 未出现设备的累计缓存保留 | 最多约 24 小时 |

此处的累计量是**conntrack 可观测连接字节差分估算**，保存在 `/var/run/tgeek-panel-flows` 的运行期文件中，不是精确计费数据：连接关闭、硬件/软件分载、NAT 路径、快照间隔、LAN 内部交换都可能影响精度；路由器重启后运行期缓存会消失。超过时间、数量或大小限制时返回 `TGEEK_DEVICE_UNAVAILABLE`，不应显示虚假的 `0 B/s`。

**不要为了让面板出现数据而关闭 mwan3、流量分载或修改 `nf_conntrack_max`。**

## 9. 升级与回滚

### 从旧 IPK 升级

```sh
opkg status luci-app-tgeek-panel | grep -E 'Package:|Version:'
opkg update
opkg install /tmp/luci-app-tgeek-panel_1.3.8-4_all.ipk
sh /usr/share/tgeek-panel/verify.sh
```

升级前请**自行保留旧版可安装 IPK 和系统配置备份**。本包的 `preinst` 在执行安装/升级时尝试将若干关键面板文件保存到：

```text
/root/tgeek-panel-backups/pre-ipk-1.3.8-4/
```

这是文件级应急备份，**不是完整事务回滚器**，也不保证所有子程序和状态均可恢复。推荐的版本回退方式是使用已留存的旧版本 IPK，按软件包管理器要求执行版本切换；涉及文件所有权冲突时，先停下核查，不要盲目 `--force-overwrite`。

### 从旧 Shell 手动安装版迁移

先用 `opkg search /path/to/file` 检查面板文件归属。如果文件存在但软件包管理器未登记，先备份旧文件；安装新 IPK 之前确认没有其他脚本持续覆盖 LuCI 文件。**不要在 IPK 安装之后运行旧源码目录的 `install.sh`**，否则可能反向覆盖新版本。

### 卸载本面板

```sh
opkg remove luci-app-tgeek-panel
```

这会卸载**当前 IPK 包管理的文件**，并不代表自动清理所有历史 Shell 安装残留或个人配置。需要保留其他 TGEEK 服务时，不要直接删除 `/usr/share`、`/usr/libexec` 或整个 `/www/luci-static/resources`。

## 10. 常见问题与排查

### Q1：`Malformed package file`

确认上传的是 OpenWrt `.ipk`，没有损坏、没有解压后误改名，且目标设备使用 `opkg`。LuCI 上传后如果重命名为 `/tmp/upload.ipk`，安装时使用它的真实文件路径。

### Q2：提示缺少依赖

确认软件源与当前 OpenWrt 固件版本/架构匹配，尝试 `opkg update`。避免跨固件版本混用依赖、使用 `--force-depends` 或把 `.ipk` 安装到 `apk` 系统。

### Q3：CPU 核心不显示 / 有时消失

```sh
/usr/libexec/tgeek-panel-cpu | grep -E '^TGEEK_CPU(_COUNT|_MISSING|_UNAVAILABLE)?[[:space:]]'
ubus call file exec '{"command":"/usr/libexec/tgeek-panel-cpu","params":[]}'
```

本机采集能返回完整核心、RPC 却失败时，检查 `/usr/share/rpcd/acl.d/tgeek-panel.json` 和 LuCI 登录会话；可尝试退出 LuCI 重新登录。0% 使用率可以是 CPU 真正空闲，不代表采样失败。

### Q4：PVE 有温度但没有 CPU 使用率

通常是 PVE exporter 仍为旧协议，仅返回 `sensors` 文本。需要检查 PVE exporter 的实际数据字段；**只升级 OpenWrt IPK 不一定能补齐 PVE 结构化 CPU 使用率**。

### Q5：PVE 内存为何与宿主机不一样

这是预期行为。面板显示的内存占用只来自 OpenWrt 虚拟机的 `/proc/meminfo`，不使用 PVE 主机内存。可在 OpenWrt 内执行：

```sh
awk '/^MemTotal:/ {t=$2} /^MemAvailable:/ {a=$2} END {if(t>0) printf "%.2f%%\n",100*(t-a)/t}' /proc/meminfo
```

### Q6：SATA/mSATA 温度没有显示

```sh
command -v smartctl
/usr/libexec/tgeek-panel-disks
smartctl -n standby -A /dev/sda
```

`/dev/sda` 仅为示例，必须换成真实设备名。首次触发可能先返回 NVMe，稍后 SATA 缓存才出现。不要对休眠 HDD 使用会强制唤醒的扫描命令。

### Q7：设备列表有很多“未确认”，流量显示 `—`

```sh
cat /proc/sys/net/netfilter/nf_conntrack_count
cat /proc/sys/net/netfilter/nf_conntrack_acct
/usr/libexec/tgeek-panel-sensors | grep -E '^TGEEK_DEVICE_(SAMPLE|STATUS|BYTES|UNAVAILABLE)' | head -25
```

`nf_conntrack_acct=1` 代表开启了连接计数，但还需确认连接可见、设备映射正常且未触发采集保护限额。`—` 表示缺少有效统计，不等于零流量。

### Q8：四张网卡仍然三张一行、一张换行

核对版本：

```sh
opkg status luci-app-tgeek-panel | grep -E 'Package:|Version:'
```

确保版本为 `1.3.8-4`，退出 LuCI 重新登录并强制刷新浏览器。如使用非默认主题、自定义 CSS 或浏览器宽度较窄，页面会根据断点使用两列或一列。

### Q9：页面颜色或登录背景仍被旧 `tgeek-openwrt-ui` 修改

本 IPK 不安装旧 UI 的登录背景，也不修改官方 Bootstrap 样式。旧版脚本如果曾向 `/www/luci-static/bootstrap/cascade.css` 注入 `tgeek-global.css`，需要单独备份并清理旧注入；**不要删除整个 Bootstrap 主题**。

## 11. 安全与运维原则

- 本项目为只读监控面板，不应主动修改 WAN、LAN、mwan3、firewall4、Nikki、MosDNS 或 DDNS 配置。
- PVE exporter 使用内网 IP 监听、来源地址限制与 Bearer Token，不建议暴露到 WAN。配置和日志不要公开 Token。
- 采集失败时优先保留有效数据并标注状态；不允许把未知值伪装成 0 或把旧温度称为“实时”。
- 不通过修改 conntrack、禁用 offloading、重启网络或路由器来规避监控程序的统计问题。
- 生产路由器升级前应留存旧 IPK、配置备份与回滚路径；推荐先在测试设备验证。

## 12. 当前测试范围与版本说明

已确认发行包包含 `1.3.8-4` IPK、源码及发行摘要，IPK 控制信息包含上述依赖；本次整理文档依据该发行包源码及当前版本功能。此前发行说明记载过 JavaScript 语法、IPK 归档、网卡布局等本地检查，**尚不能等同于各型号路由器、PVE、磁盘和浏览器上的完整实机验收**。

建议正式发布前完成：物理 J1900/J4125、PVE 虚拟 OpenWrt、不同尺寸浏览器、四网卡、多 WAN 高连接数、NVMe/SATA SMART、升级与回滚演练。

---

**项目名称：** TGEEK OpenWrt + PVE Panel  
**版本：** V1.3.8-4  
**维护原则：** 稳定优先、按需采集、真实数据、低权限访问、保留原有网络配置。
