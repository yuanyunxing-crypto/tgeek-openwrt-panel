# TGEEK Panel 1.9.8：自动下游层级与 PVE 匹配修正

本版修正转发设备下游在两种视图中被重新拉平、PVE 配置与时钟匹配导致同机系统未展开的问题。保留页面读取回退、物理网口多 VLAN/WAN 和临时 LAN 归集。只修改 TGEEK 自己的文件；不改 OpenWrt/PVE 原版、LuCI、主题、网络、路由、防火墙、DNS、VM、交换机或 AP 配置，不重启网络/虚拟机，不增加菜单。

## 下载

| 环境 | 下载 |
|---|---|
| OpenWrt 24 / opkg | [1.9.8 IPK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel_1.9.8-1_all.ipk) |
| OpenWrt 25 / apk | [1.9.8 APK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel-1.9.8-r1.apk) |
| PVE 宿主增强采集 | [TGEEK PVE 1.4.1 安装包](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/TGEEK-PVE-Exporter-1.4.1-InstallKit.tar.gz) |

[校验文件](TGEEK-Panel-1.9.8-SHA256SUMS) · [面板源码](source) · [PVE 源码](pve-source) · [源码归档](TGEEK-Panel-1.9.8-Source.tar.gz) · [PVE 安装说明](TGEEK-PVE-1.4.1-Install.md)

共用 all/noarch 源码，目标 OpenWrt 24/25、x86/64 与 ARM64，实际固件依赖与主题需实测。裸机多网口/多 WAN 只更新面板；PVE 场景还需在宿主机更新 TGEEK 采集器。原有 PVE/交换机/AP 访问配置通过包管理器保留。

## 安装与升级面板

可在 LuCI 软件包页面上传对应包。升级前备份本插件设置，备份包含本机认证信息，留在自己设备上保管：

```sh
umask 077
tar -czf /tmp/tgeek-panel-settings.tar.gz -C /etc tgeek-panel
```

OpenWrt 24：

```sh
cd /tmp
curl -4 -fL --connect-timeout 10 --max-time 120 \
  -o luci-app-tgeek-panel_1.9.8-1_all.ipk \
  'https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel_1.9.8-1_all.ipk'
echo '2d04a1f99d36587e5fbe3021416ec4ed31b0844c0f5239314519cda9b7d9be7f  luci-app-tgeek-panel_1.9.8-1_all.ipk' | sha256sum -c -
opkg install /tmp/luci-app-tgeek-panel_1.9.8-1_all.ipk
/etc/init.d/rpcd restart
```

OpenWrt 25：

```sh
cd /tmp
curl -4 -fL --connect-timeout 10 --max-time 120 \
  -o luci-app-tgeek-panel-1.9.8-r1.apk \
  'https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel-1.9.8-r1.apk'
echo '8d4b7d487416b926c480df06461855357aeae13616176c6653969a3ff2ee3aa3  luci-app-tgeek-panel-1.9.8-r1.apk' | sha256sum -c -
apk add --allow-untrusted /tmp/luci-app-tgeek-panel-1.9.8-r1.apk
/etc/init.d/rpcd restart
```

APK 沿用本项目的未签名发行方式，命令显式允许此本地包，不改变系统全局策略，不忽略依赖。rpcd 重启加载插件访问权限，可能需要重新登录，不重启网络。关闭旧标签页、重新登录并强制刷新，等待一轮约 30 秒采样；PVE 元数据初次刷新可再等约 60 秒。

## 页面空白与可选依赖

优先使用 LuCI 提供、执行相同权限检查的 cgi-io 大输出读取接口；旧环境或该接口失败时退回 RPC。错误说明区分采集状态和页面收到的不完整 JSON。终端输出已在本地回放成功，但未证明用户固件上的确切 RPC 失败原因，升级后需要实机核对。

缺少 bridge 命令会使本机 FDB 读取失败，基础接口/邻居/DHCP 拓扑仍应显示；需要更精确桥端口定位时安装固件源中提供 bridge 的可选软件包。缺少 SNMP/AP/PVE 可选来源时分别降级，不通过修改网络弥补。主动联网检测默认关闭，本地运营商库与原版保持一致。

## 多网口、单口多 VLAN 与多 WAN

按内核/netifd 的实际下层接口、VLAN ID、逻辑 WAN 和地址族关联。一个物理口有多个逻辑所有者时，保留“物理口 → 各 VLAN → 对应 PPP/DHCP WAN → 各自互联网节点”，不把所有线路合成一条。独立物理网口保持各自归属，名称、数量、VLAN、路由表都不固定。WAN 接口地址、运营商库参考与可选外网检测仍区分显示。

## 交换机、AP 和下游终端的自动层级

按本轮实际能力读取，不要求填写交换机/AP 型号，不固定 IP、端口、VLAN 或品牌。已有配置目标的只读权限仍需有效；自动识别不能绕过认证。本版不扫描网段或猜团体名，LLDP 提供的邻居不需要逐台手工安排层级。

| 当前可读依据 | 展示方式 |
|---|---|
| 只有同端口动态 FDB MAC | 端口下共享下游；不能选其中一个 IP 充当中间设备 |
| 该端口唯一 LLDP 邻居，且自报已启用 Bridge/Wlan 能力；终端 FDB 也唯一对应此端口 | 端口 → 已识别转发设备/AP → FDB 下游终端；仍不表示物理直连或无线关联 |
| 管理端点 MAC 与上述转发设备 MAC 唯一相同，端口也一致 | 合并管理 IP 到转发设备；避免把它画成普通终端 |
| Mesh/AP 当前客户端表，MAC 与父节点唯一关联 | 无线终端挂到服务它的 AP；有线记录保持有线下游依据 |
| 同端口多个转发设备或 MAC/端口冲突 | 保留共享下游，避免按名称/IP 强选父节点 |
| 没有端口数据、只有同 LAN | 沿用唯一已发现交换机的临时虚线归集，真实证据优先 |

AP 身份与终端接入方式分别判断。LLDP 的“支持能力”不足以确认角色，只使用“已启用能力”。FDB 下游即使位于 AP 下，也保留“接入介质待辨”；只在当前关联记录存在时画无线线型。两种视图保留已识别的转发设备父级，避免又按端口/VLAN 把终端拉回同一级。有效深层 PVE/交换机/AP 链路不再在第八层被前端误判并拉到根节点。

此标准层级处理可用于提供相同 LLDP/FDB 的不同品牌。ASUS/Linksys 的已有本机 API 仍属实验性，具体固件需测试。本版**没有新增锐捷/H3C 的私有 AC 关联表适配**，不能宣称已自动兼容所有 Mesh、AC/AP。锐捷公开文档提供当前站点到 AP、VLAN、SSID 的查询能力，但不同产品接口需要实际能力适配。普通无管理交换机若不提供这些数据，只能显示共享转发分组，无法可靠识别品牌、层数或端口。

## PVE 同机网络

**PVE 场景须分别更新 OpenWrt 面板 1.9.8 和 PVE 宿主采集器 1.4.1。仅更新 OpenWrt 面板不会获得宿主内的网桥/VM 配置。**

复用既有 TGEEK PVE 设置，升级宿主采集器 1.4.1 后自动读取当前虚拟网桥、物理口、QEMU/LXC 网卡、VLAN 和运行成员。唯一网卡 MAC 或 VM UUID 用于对应本机 OpenWrt；有冲突或过期时保留基础拓扑。UUID 只在后端用于身份判断，不出现在 LuCI 图节点。

图中 PVE 为同机主机，OpenWrt 和其他虚拟系统属于该主机；网桥成员附加连线依据当前宿主接口。只读配置存在但没有运行成员时不画成已活动连接。同机 VM 的 DHCP/邻居重复项合并，不能按 IP 段或名称识别成外部设备。PCI 直通保留客体实际可见网口，不凭空添加宿主 vmbr；对复杂 OVS/SDN/SR-IOV 不承诺完整还原。

本版只解析 VM/LXC 当前配置，排除 PENDING 与历史快照，网卡 MAC 支持 `<model>=<MAC>` 与 `macaddr=<MAC>`，不限定网卡型号。两台 Ubuntu 或其他 VM 不需要按名称判断。默认依据宿主当前桥成员确认 tap/fwpr/veth 接入；仅有配置、成员缺失或链路禁用会分别说明。

PVE 与 OpenWrt 时钟有偏差时，用 OpenWrt 私有读取器的本地接收时间及宿主快照相对年龄判断新鲜度，不更改两台机器时间，也不接纳过期配置。空/全零 VM 身份不能冒充同机归属。PVE 读取仍使用现有配置中的私网 IP、显式端口和 `/metrics`，认证留在本机。

宿主 HTTP 服务继续以 nobody 运行；TGEEK 自有 root oneshot/60 秒 timer 只提取必要配置到自己的脱敏缓存。它不修改 PVE 网络或 VM 配置。没有 PVE 的裸机不需要部署。详见 [PVE 安装、升级和回滚](TGEEK-PVE-1.4.1-Install.md)。

## 同 LAN 临时归集及后续迁移

无 FDB/AP/PVE 归属的终端，在相同 LAN 能唯一对应一台已发现交换机时，可直接暂挂该交换机，显示虚线及“临时归集／端口待定位”。不指定物理端口、不判断有线/Wi-Fi、不默认 VLAN 1。多个候选相同则保留 LAN 归集。后续采样中的实际 FDB、AP 或同机 PVE 关系优先并自动迁移，已定位分支继续依据数据保持。

## 检查结果

```sh
cat /usr/share/tgeek-panel/version
/usr/libexec/tgeek-panel-topology > /tmp/tgeek-topology-check.json
jsonfilter -i /tmp/tgeek-topology-check.json \
  -e '@.status' -e '@.counts' -e '@.capabilities' -e '@.pve'
```

版本应为 `1.9.8-r1`。页面上方显示 PVE 未接入、请求失败、配置过期、身份未唯一匹配或已匹配，区分“检测到虚拟驱动”和“已读取宿主网络”。在 PVE 宿主运行 `bash /usr/local/share/tgeek-pve-exporter/diagnose-network.sh` 可查看 VMID、网卡、桥/VLAN 和成员状态，不输出 Token、VM UUID 或完整配置。若终端返回 ok 而页面仍失败，记录新页面显示的具体读取原因；不要改 WAN/mwan3 以绕过页面问题。PVE 需要当前 metadata 和宿主快照任务正常，旧采集器只有 CPU/温度时不会冒充已有内部拓扑。

## 系统升级、卸载和回滚

固件升级可能移除额外软件包。升级前备份本插件设置；升级后重新安装匹配新系统的面板及可选依赖，恢复可信设置并核对 0600 权限。不要盲目用 .apk-new 覆盖自己的配置。PVE 宿主采集器另行保留其 TGEEK 配置/备份，不承诺任意系统升级后免重装。

卸载使用本机对应的包管理器：`opkg remove luci-app-tgeek-panel` 或 `apk del luci-app-tgeek-panel`。这会移除整个 TGEEK 面板，修改过的配置可能保留。回滚先下载 [1.9.7 对应包](TGEEK-Panel-1.9.7-Install.md)，再使用 opkg 的 --force-downgrade 或 apk 安装该旧包，之后重新登录。PVE 使用其安装器 rollback/uninstall，仅恢复 TGEEK 自己的文件和服务。

## 验证范围

已通过全部 24 个前端模拟回归、7 个实际 Lua 模型/角色/归集测试，以及实际 Python 宿主解析器和私有读取器模拟测试。新增场景包括标准 LLDP 已启用角色、同 MAC 管理端点合并、端口与转发设备多级下游、候选冲突、真实无线/PVE 关系优先、深层图不拉平，以及两种网卡格式的两个合成 Ubuntu VM、PENDING/快照排除、不同系统时间、失效快照和禁用网卡。原有采集、可选依赖、离线地址库与隔离 IPK/APK 载荷、权限、升级保留和卸载检查均通过。

这些是本地合成数据与 DOM/几何回放；未在用户 PVE/systemd、交换机/AP、路由器、真实浏览器及 ARM64 上验证。无法据此宣称用户两台 Ubuntu 或各品牌 Mesh/AC/AP 已现场准确还原。详见 [测试记录](source/tests/TOPOLOGY-RESULTS.md)。

## 公开接口参考

- [Proxmox 官方网卡配置字段](https://github.com/proxmox/pve-docs/blob/master/generated/qm.conf.5-opts.adoc)
- [lldpd 官方能力输出](https://github.com/lldpd/lldpd/blob/master/src/client/display.c)
- [锐捷 LLDP 说明](https://www.ruijie.com.cn/fw/wt/18543/)
- [锐捷 AC/AP 当前关联查询说明](https://www.ruijie.com.cn/fw/wt/40791/)
