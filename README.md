# TGEEK OpenWrt Panel

当前发布 **1.9.56**，OpenWrt 24/IPK 与 OpenWrt 25/APK 共用源码。

| 环境 | 下载 |
|---|---|
| OpenWrt 24 | [1.9.56 IPK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.56/luci-app-tgeek-panel_1.9.56-1_all.ipk) |
| OpenWrt 25 | [1.9.56 APK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.56/luci-app-tgeek-panel-1.9.56-r1.apk) |
| 源码包 | [1.9.56 Source](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.56/TGEEK-Panel-1.9.56-Source.tar.gz) |

[安装、上传与在线拉取](TGEEK-Panel-1.9.56-Install.md) · [无线识别与边界](TGEEK-WiFi-Identification-Plan.md) · [PVE 安装与升级](TGEEK-PVE-1.4.2-Install.md) · [1.9.56 校验文件](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.56/SHA256SUMS) · [面板源码](source) · [PVE 源码](pve-source) · [测试范围](source/tests/TOPOLOGY-RESULTS.md)

1.9.56 修复 ASUS AiMesh 在线节点仍显示灰色的问题，增加小米 MiWiFi、锐捷 AC、H3C AC 的当前 AP 状态采集。AP 管理 MAC 能在交换机动态转发表唯一定位时，Mesh 节点按有线回程挂到对应端口；不会把有线回程误判成无线 Mesh。
1.9.52 开始先显示本机拓扑，再补充 AP、交换机和 PVE 资料。1.9.56 延续分阶段采集，终端保留最后一次确认的上级链路，直到新的有效接入证据出现。

1.9.51 新增 TP-Link Omada 只读接入，扩展 H3C 和锐捷无线终端识别，并在交换机详情显示本轮 SNMP 读取结果。

确认无线接入的终端显示「Wi-Fi」。沿用历史无线链路时显示「Wi-Fi · 上次」。

设备详情提供 9 类、79 种图标，可按类型搜索。设备掉线或暂时缺少转发记录时，可以查看上次确认的接入位置。

同级无下游终端优先同排。空间不足时，先把带下游的分支排到下一行。

已配置的交换机可手动指定上联。拓扑会合并管理 IP 相同的交换机和局域网发现节点，也会合并与已手动定位设备同 IP 的自动发现节点。

无线 AP 可在详情中手动选择上联交换机或端口。终端保持当前无线关联关系。

修复 LuCI 可能报 `tgeek.wireless/status` 或 `tgeek.switches/status` 的 ubus 方法未找到。升级后需重新加载 rpcd。

无线识别打开后直接显示已保存连接，可编辑或移除。全屏图中打开设置会先退出全屏，避免弹窗被遮挡。

交换机识别打开后显示已保存的交换机，可修改或移除。确认保存后立即更新设置列表，拓扑单独刷新。

交换机识别新增 Web 管理入口。可在原厂页面登录并导入 MAC 表。VLAN 缺失可省略，缺少 MAC 表时也可先保存管理入口。多个 MAC 归到同一端口下，接入方式和 Mesh 回程根据各自的证据显示。

有线终端缺少交换机端口证据时，归到能唯一确认的软路由 LAN 下，标为「LAN 口待定位」。LAN 数据有歧义时保留待定位。

有线上联的 AP 按已定位的端口展示，Wi‑Fi 终端继续跟随当前关联的 AP。已确认有线、具体端口未知的终端按可确认的交换机或 LAN 归组。

桌面、手机及全屏拓扑共用设备详情弹窗，可编辑终端标注。点开「有线终端 · LAN 口待定位」可选中终端并手动指定上一级设备，选择「自动定位」可恢复自动关系。

终端标注可选交换机与无线 AP，并显示对应图标。已识别的有线终端按 MAC 转发表挂到对应交换机或本机 LAN 端口下。已知接入 Mesh 节点但具体网口待定位的有线终端单独分组。

全屏默认收起工具和说明。1.9.54 的拓扑排列与缩放恢复为 1.9.52 的布局行为，避免 LAN 子树被强制排成单列。终端卡片优先显示 IPv4，标题与地址相同时只显示一次。全屏点击设备可在弹窗查看详情，并按 MAC 保存终端名称、图标和摄像头标记。

读取 OpenWrt 的 DHCP 静态绑定。没有动态租约时仍可按配置显示终端，缺少在线证据时标为「静态绑定 · 在线未确认」。无线状态仍由关联证据决定。补齐独立运行的 OAF 6 回归测试依赖。

修复终端名称与图标在刷新后丢失的问题。设置按 MAC 写入 OpenWrt，保存时从磁盘回读确认，页面刷新后按当前终端 MAC 重新读取。

拓扑新增交换机识别配置和终端名称、图标编辑。自定义终端标记按 MAC 保存。

桌面逻辑拓扑的普通预览和全屏共用同一套节点排列。普通预览按监控面板宽度等比缩放。PVE 保留 OpenWrt 独占一排的布局，物理机有足够空间时将 WAN、Docker 和 Nikki 与 LAN 并排。

保留已实现的无线识别：每台终端显示 Wi-Fi / 有线 / 待辨，详情保留来源、采样时间、AP 待定位和无线回程区别。当前无线关联 MAC 足以确认无线身份，不再要求先找到具体 AP。只有 FDB、ARP、DHCP 或同网段关系时保留待辨，不伪装为无线。

原拓扑卡片新增“无线识别”窗口，无新增二级菜单。一次接入主 Mesh/AC 的本机管理地址和既有授权后，按限时、缓存读取 ASUS/Linksys/Xiaomi 本机 API、Ruijie AC AP 汇总，以及 H3C AC AP 状态/地址表；型号与固件接口仍需实际兼容。无线识别不会猜测 Mesh 回程。各产品/固件接口不统一，首次授权不可省略，未宣称全部品牌实机兼容。转发表继续决定可确认的交换机端口和下游，真实 AP 关联优先。

PVE 沿用宿主采集器 1.4.2：修正 AF_NETLINK 限制并提供 sysfs 降级；面板保留当前配置、UUID/MAC 唯一匹配与过期诊断。PVE 场景需要宿主资料可读，单纯检测到 virtio 网卡不会虚构其他 VM 的链路。

通过本地 DOM/几何、实际 Lua/Python 解析与模拟采集、隔离双包检查。用户路由器/PVE/交换机/AP/真实浏览器及 ARM64 仍需验证。只改 TGEEK 文件，不改原版、主题、网络、VM 或其他插件配置，不重启网络。面板发行文件保留 1.9.20 及之后的版本。
