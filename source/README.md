# TGEEK Panel 1.9.66-r16 修复版源码

本源码以 TGEEK Panel 1.9.66-r10 为基线，修复首屏阻塞和重复全量采集，并统一包内版本标记。

## 本版修复

- 首屏先显示 HTML 与最近一次完整快照；首次采集在后台运行，超时或失败保留旧数据并标注状态。
- 完整快照在 `/var/run/tgeek-panel` 内单实例写入，默认 30 秒缓存；接口和 hostapd 计数由独立快速采样器读取，拓扑继续使用自身低频缓存。
- 页面全量采集轮询间隔调整为 15 秒；接口/无线终端计数间隔为 5 秒；CPU、温度随缓存全量快照更新；PVE 宿主 CPU 单独 60 秒采样。
- 手动刷新按钮强制请求一次全量快照；刷新期间继续显示最近有效数据。
- 本机 CPU 与内存占用由独立轻量采样每 3 秒更新；温度跟随 30 秒快照更新。PVE 宿主 CPU 仍由独立接口采样。
- 网卡快照由路由器端按需后台进程维护：面板只读 `/tmp/tgeek-panel/traffic`，首次读取异步拉起采样进程，之后每 5 秒覆盖最新样本；15 秒没有读取时进程退出。速率超过 12 秒不再返回。接口累计和 hostapd 无线设备累计仅存于 RAM，最多 30 天，重启清零。面板每 15 秒读取一次全量快照；conntrack 可见流量以“估算”标记更新，有线设备没有可靠设备级计数时显示“暂无设备级速率数据”。
- Wi-Fi 接入介质、AP/Mesh 父级和 AP 上联端口分别记录；只有唯一当前关联才绑定 AP，缺少端口证据时显示“AP 已确认，上联端口待定位”。
- OAF 先读取本机方法表再选择接口；遇到控制器 404 后切换到本地只读 `ubus appfilter dev_list`，读取设备名与应用记录，后续不再请求缺失的 `/admin/services/oaf/api/...` 路径。
- 源码、IPK/APK 构建信息、安装后版本文件和拓扑快照均标记 `1.9.66-r16`。面板每 5 秒只更新原有数值与状态文本，终端列表仅在成员变化时调整；已接入的 hostapd MAC 计数标为实际计数，conntrack 始终标为估算。
- IPK 构建输出使用 OpenWrt `opkg` 兼容的 gzip 压缩 tar 外层，包含 `debian-binary`、`data.tar.gz` 与 `control.tar.gz`；Release 工作流会检查容器和内部归档。

## 设备验证范围

源码链路覆盖本机 hostapd、远端 AP 客户端表、Mesh 节点映射和交换机动态 FDB/LLDP。当前工作环境没有 OpenWrt 25 路由器、MX5300 控制器数据或 OAF 6.17 实机，因此这些设备字段和物理路径仍需在目标设备上用当前采集结果核验；源码不会以 DHCP、旧 FDB 或网段关系补猜 AP 父级。

## 构建

- OpenWrt 24.10：`sh build-ipk.sh /tmp`
- OpenWrt 25.x：`sh build.sh`（需要 apk-tools v3）

包名为 `luci-app-tgeek-panel_1.9.66-16_all.ipk` 和 `luci-app-tgeek-panel-1.9.66-r16.apk`。

Release 安装文档：`TGEEK-Panel-1.9.66-r16-Install.md`。PVE 宿主采集器仍单独安装，使用现有 `TGEEK-PVE-1.4.2-Install.md`。
