# TGEEK Panel 1.9.1：窗口铺满、宽度优先与双向滚动

在现有主面板内优化网络拓扑，支持 OpenWrt 24/IPK、25/APK；不增加二级菜单，不恢复已经取消的 Egress 出口匹配。原有硬件、网络、OAF、Nikki/Mihomo、MosDNS、PVE、设备筛选和内外两层滚动保持继续保留。

## 1.9.1 窗口适配修复

- 去掉监控页最外层 1440px 的固定最大宽度，使用 LuCI 内容区的实际可用宽度。浏览器拉宽后，硬件与应用卡片可横向平铺，减少纵向叠加；内容区宽度不足时恢复分列/堆叠。不会覆盖主题文件或遮住原生导航。
- 普通页面与全屏均先适应宽度，再按窗口比例选择排列列数；不再用高度把整张图缩成很小的节点。同层不再固定最多 6 列，宽屏可排更多列。
- 全屏画布使用工具栏、详情之外的剩余窗口高度；普通画布随窗口变化，内容短时缩小高度，减少下方空白。节点保持比例，留白通过重排减少，不拉扁图标或改变连接证据。
- “适应窗口”恢复自动排布；手动放大最高 400%，超出后提供横向、纵向滚动。刷新保留缩放与滚动，Esc 退出全屏。
- 修复 Docker 缺失承载网桥时，显示投影错误移动其他路由器分支的问题。不改变实际网络或 Docker 配置。

## 本次行为

| 内容 | 显示规则 |
|---|---|
| 面板与全屏 | 使用可用内容区宽度；先适应宽度、再自然排布高度。全屏占满剩余窗口；超出可双向滚动。手动缩放/滚动保持，点击“适应窗口”恢复自动排布。 |
| WAN / LAN | 根据 netifd 默认路由、内核各表默认路由和设备下层识别，不假定网口名称、数量或路由表编号；明确的本机接口归属使用实线。 |
| 物理网卡 | 沿内核 VLAN/PPP 下层与桥成员对应设备绑定的网卡，标出 LAN/WAN 和驱动。虚拟机的设备网卡仍不是宿主物理插口；没有依据时不猜映射。 |
| 逻辑图 | LAN、WAN、Docker、已读到的 Nikki/隧道在软路由下同级。WAN 下有互联网/上联网络标识，Docker 网络及容器端点在 Docker 下。 |
| 交换机 / VLAN | 按唯一的动态 MAC、FDB-ID→VID、bridgePort→ifIndex 对应终端、VLAN 与端口；不默认所有设备都在 VLAN1，不把 FDB-ID 当 VID。 |
| 同一交换机承载 LAN/WAN | 物理图保持一个机箱；有唯一 WAN MAC/VLAN 依据时，逻辑图可把该 VLAN 切片放到 WAN，详情标明所属交换机。无法唯一对应则保留已读到的配置，不猜用途。 |
| 未定位终端 | 唯一匹配本机 LAN 前缀的归总到“LAN 同网段终端”，虚线并标注端口未定位；不能匹配的默认收起，来源说明保留数量。不会把同网段等同于直连交换机。 |
| 交换机管理地址 | 显示在交换机卡片，合并单地址的重复终端。可读时显示管理 IP 的绑定接口；SVI/VLAN 管理接口不等于专用物理管理口。 |
| 图标与活动 | 按已知角色和名称特征区分手机、平板、电脑、笔记本、NAS、打印机、服务器等。名称识别只是提示。已测得接口计数差值时加深对应线条，详情显示 B/s；不会按流量大小改变父级或判定实际 WAN。 |

没有 VLAN 数据时，WAN、LAN 直接按已知接口展示，不插入虚构 VLAN；Docker、Nikki 同级。未关联终端的交换机端口默认收起，避免几十个空端口把图横向撑开。手机窄屏或设备很多时仍可缩放、滚动；“适应窗口”优先利用宽度，较高的图可向下滚动。

实线表示已读取的接口归属、LLDP 或动态端口下游；点线表示无线关联；虚线表示网段/管理接入推测。**实线的端口下游仍不等于终端直接插在该端口。** 逻辑图不宣称完整物理布线；本次没有重新开发每条连接实际出口识别。

## 下载与升级

| 系统 | 安装包 |
|---|---|
| OpenWrt 24 / opkg | [luci-app-tgeek-panel_1.9.1-1_all.ipk](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel_1.9.1-1_all.ipk) |
| OpenWrt 25 / apk | [luci-app-tgeek-panel-1.9.1-r1.apk](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel-1.9.1-r1.apk) |

[SHA256SUMS](TGEEK-Panel-1.9.1-SHA256SUMS) · [同一份源码](source) / [本版源码归档](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/TGEEK-Panel-1.9.1-Source.tar.gz) · [验证范围](source/tests/TOPOLOGY-RESULTS.md)

all/noarch 包内只有 shell、Lua、LuCI JS，目标 x86/64 与 ARM64；实际固件依赖与实机仍需核对。可用 LuCI“系统 → 软件包 → 上传软件包”上传对应包，或者 SSH：

```sh
# OpenWrt 24，先下载上述 IPK 与校验文件到 /tmp
cd /tmp
opkg install /tmp/luci-app-tgeek-panel_1.9.1-1_all.ipk
/etc/init.d/rpcd restart
```

使用后面“SSH 完整下载安装命令”中的独立包校验；下载与校验成功后才安装。

```sh
# OpenWrt 25，先下载上述 APK 到 /tmp
cd /tmp
apk add --allow-untrusted /tmp/luci-app-tgeek-panel-1.9.1-r1.apk
/etc/init.d/rpcd restart
```

本次 APK 延续此前发行方式，未签名；仅为这次安装显式使用 `--allow-untrusted`，不修改全局签名策略。依赖缺失则使用与固件匹配的软件源，不强制覆盖或忽略依赖。重启 rpcd 仅用于加载本插件权限，可能需要重新登录，不重启网络。

**完成后关闭旧面板标签页，重新登录 LuCI 并强制刷新。** 用 `cat /usr/share/tgeek-panel/version` 确认应为 `1.9.1-r1`。本版资源有更新，旧浏览器会话可能仍加载缓存。

### SSH 完整下载安装命令

以下两组按系统选择一组，下载、校验成功后才安装：

OpenWrt 24：

```sh
(
    set -eu
    cd /tmp
    curl -4 -fL --connect-timeout 10 --max-time 120 \
      'https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel_1.9.1-1_all.ipk' \
      -o 'luci-app-tgeek-panel_1.9.1-1_all.ipk'
    printf '%s\n' '3d72cff0ece4accec8dfca9505a4fc85a6a18391437f7657fe56a78d5ac7a146  luci-app-tgeek-panel_1.9.1-1_all.ipk' | sha256sum -c -
    opkg install '/tmp/luci-app-tgeek-panel_1.9.1-1_all.ipk'
    /etc/init.d/rpcd restart
)
```

OpenWrt 25：

```sh
(
    set -eu
    cd /tmp
    curl -4 -fL --connect-timeout 10 --max-time 120 \
      'https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel-1.9.1-r1.apk' \
      -o 'luci-app-tgeek-panel-1.9.1-r1.apk'
    printf '%s\n' '2e423392cd89372ec19cb37559926fe11c80d8099c5d0ab19d6297d042077d5a  luci-app-tgeek-panel-1.9.1-r1.apk' | sha256sum -c -
    apk add --allow-untrusted '/tmp/luci-app-tgeek-panel-1.9.1-r1.apk'
    /etc/init.d/rpcd restart
)
```


## 可选交换机接入

<a id="switch"></a>
已配置的 `/etc/tgeek-panel/switches.json` 升级时保留，不需要重新创建。标准只读 SNMPv2c 接入适用于已知兮克 SKS7300-8GPY4XGS、锐捷 RG-NBS3100-48GT4SFP-P-E，实际 MIB 输出需实测。不修改交换机现有 VLAN，不要求 LAN 改成 eth0.1；交换机 PVID1 无标签接入可直接使用原接口。

1. 在交换机管理页自行启用 SNMP，配置只读（ro）community，允许路由器实际管理源地址访问。LLDP 如需使用也由你自行开启；不需要 Traps，不需要端口镜像。
2. 在本机软件源安装提供 `snmpwalk` 或 `snmpbulkwalk` 的客户端包（通常为 `snmp-utils`，也可能为 `snmp-utils-nossl` / `snmp-utils-ssl`），不需要路由器 snmpd。
3. 编辑本插件自己的配置，只填管理地址、备注、认证，层级仍自动判断：

```json
[
  {"address":"192.168.2.253","label":"兮克核心交换机","community":"REPLACE_WITH_READ_ONLY_COMMUNITY"}
]
```

替换 community 占位符为交换机实际 ro 名称，切勿直接保留示例。最多 4 台；`enabled:false` 可停用一台。支持 IPv4、UDP161、SNMPv2c；community 1–128 字符，支持 ASCII 字母数字及 `_ . @ + - / = :`，不支持空格、引号、换行。不支持 SNMPv3/IPv6 管理地址或任意厂商 Web 接口。

```sh
chmod 600 /etc/tgeek-panel/switches.json
/usr/libexec/tgeek-panel-topology > /tmp/tgeek-topology-check.json
jsonfilter -i /tmp/tgeek-topology-check.json -e '@.status' -e '@.capabilities' -e '@.counts' -e '@.warnings[*]'
```

等待缓存 30 秒后刷新。`remote_snmp:false` 或没有动态 FDB 时，不会自动画出交换机下面的物理终端层级；仅有 VLAN 名单也不能证明终端属于哪个 VLAN。读到 LLDP/动态 FDB 后再展开。锐捷该型号官方支持 SNMP/LLDP、不支持 SSH，采集不依赖 SSH。

## 可选 Wi-Fi / Mesh 本机适配（实验性）

默认无需配置，路由器有本机 hostapd 时可读取自身无线关联。远端 AP、华硕 AiMesh、领势 5300 不是路由器本机的 hostapd，需要其本机 API 返回当前关联。**仅凭交换机 MAC 表不能分清其无线终端，也不能穿透 AP 后的 NAT。**

已加入固定只读动作适配：

| 类型 | 仅读取 | 已知边界 |
|---|---|---|
| Linksys / 领势 | 本机 JNAP `GetDevices3`、`GetBackhaulInfo` | 只使用当前 connections 的唯一父节点和接口类型；不把无连接的历史设备画成在线。读取不到或桥接模式未开放则降级。 |
| ASUS / 华硕 | 本机登录会话后读取 `get_cfg_clientlist()`、`get_allclientlist()` | 按在线节点的当前无线站点表对应终端。没有明确 Mesh 父子记录时不画 Mesh 回程；不猜父节点。 |
| 锐捷 / H3C 等其他 AP | 本机已有 LLDP 或标准 SNMP 信息 | 本版未实现其私有 AC/云 API；不声称可还原无线客户端树。 |

领势 5300 的完整型号/固件、华硕主节点完整型号/固件 build 未齐，华硕仅知 `3.0.0.6.102` 分支；这些本机 API 并非通用稳定标准。本版是可供实测的兼容尝试，未在用户 AP 验证；页面没有要求输入云账号，也不抓云控制器。

需要你主动配置时，通过本地 SSH 编辑 `/etc/tgeek-panel/access-points.json`，不要把密码贴到聊天或 GitHub：

```json
[
  {"vendor":"linksys","address":"192.168.2.200","username":"admin","password":"REPLACE_LOCALLY"},
  {"vendor":"asus","address":"192.168.2.201","username":"admin","password":"REPLACE_LOCALLY"}
]
```

示例 IP 必须替换为实际 AP/主节点管理地址；通常每个环境只配实际存在的一个主节点。最多 2 个目标，只支持明确配置的 RFC1918 管理 IPv4 和本机 API。`https:true`、`port:443` 可选；HTTPS 验证证书，不自动忽略证书错误，自签证书未受信时会降级。默认 HTTP 仅适用于可信管理网，认证在该网段内传输；如不能接受，应保持 `[]` 不启用。

```sh
chmod 600 /etc/tgeek-panel/access-points.json
```

不改 AP 配置；登录只是建立读取会话。使用固定只读 API 白名单，不执行扫描、测速、重启、改 SSID 或 apply 动作；一次失败也缓存至少 60 秒，不反复登录。凭据仅存在本地 0600 文件和本轮私有 curl 配置，不放在命令参数、RPC 返回或前端。节点/关联保留原采样时间；超过 90 秒不再用于连接层级。唯一关联优先于交换机 FDB 下游；多个 AP 报告同一 MAC 时不强行选择。

## 可选公网地址归属参考

默认 `/etc/tgeek-panel/topology.json` 为：

```json
{"operator_lookup":false}
```

需要按 WAN 分配的公网地址查看运营商/ASN 归属时，主动把本插件自己的选项改为 `true`：

```json
{"operator_lookup":true}
```

```sh
chmod 600 /etc/tgeek-panel/topology.json
```

启用后向 RIPEstat HTTPS 查询已分配的公网接口 IPv4/IPv6 地址及 ASN holder，成功缓存 24 小时，失败缓存 10 分钟，每轮最多 2 个地址；IPv4/IPv6 的结果分别保留。查询会向该服务发送被查公网地址，不发送内网 MAC、主机名或任何认证。不经代理查询代理节点归属，不执行公网 IP 探测；私网、CGNAT、ULA、链路本地和文档地址不查询。上级 NAT 下读不到公网地址时继续显示“运营商未识别”。

“地址归属参考”不等于宽带合同运营商，也不等于某条应用连接的实际出口；ASN 注册/路由信息可能与销售运营商品牌不同。关闭后不再查询、也不使用缓存结果展示运营商。配置不需要重启网络，下一轮读取生效。

## 采集与升级边界

只增加或修改 TGEEK 自身文件及 ACL/保留清单。**不覆盖 OpenWrt、原生 LuCI、主题或其他插件；不修改 Nikki/Mihomo、mwan3、MosDNS、网络、路由、防火墙、DNS、Docker、AP 或交换机配置。** 不新增常驻服务、菜单或网络扫描。

按需采集，30 秒缓存和防重入；隐藏、折叠或暂停时不开始下一轮。单次总超时 30 秒；4 个 SNMP 目标并行，各 9 个固定子树，每子树最多 2 秒/128KiB，单目标最多 21 秒；AP 可选任务最多 16 秒，运营商可选任务最多 10 秒，与本机/SNMP 读取并行。本机每个命令最多 1 秒，Docker 仅本机 socket 的 network ls/inspect，最多 4 个网络和 32 个端点，不读容器环境或代理密钥。接口最多64、终端96、远端接口96、VLAN32、总采集节点192、响应192KiB。达到限制会提示部分数据，不把截断的 MAC 表当唯一性证据。

普通拓扑采样超过 60 秒标记过期、超过 120 秒停止画旧拓扑。计数器回绕、重启、超出安全整数精度或间隔异常时不计算速率；接口速率不是测速或单条连接吞吐。没有每条连接的 WAN 识别；OAF 应用记录也不会伪装成完整连接。

升级前可备份（含私密认证，妥善保管）：

```sh
umask 077
tar -czf /tmp/tgeek-panel-settings.tar.gz -C /etc tgeek-panel
```

`/lib/upgrade/keep.d/tgeek-panel` 申请标准 sysupgrade 保留 `/etc/tgeek-panel/`，IPK conffiles/APK `/etc` 保护用于包升级保留修改后的 3 个配置文件。APK 可能生成 `.apk-new`，不要盲目替换自己的配置。不同固件/清空配置升级可能不保留，系统升级也可能移除额外包；先给新系统安装对应版本，再恢复自己的备份、确认权限，重启 rpcd 并重新登录，不能承诺永不重装。PVE 已正常采集无需重装。

## 卸载与回滚

停用远端采集：把 `switches.json`、`access-points.json` 恢复 `[]`，`topology.json` 的查询设为 false。整个拓扑板块可折叠或暂停。

```sh
# 按系统选择一个，卸载将移除整个 TGEEK 面板
opkg remove luci-app-tgeek-panel
apk del luci-app-tgeek-panel
```

修改后的配置可能保留，先备份。回滚至 [1.8.3](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/blob/7e0a77bb313dac1d9deddeca364b68467f592790/TGEEK-Panel-1.8.3-Install.md) 或 [无拓扑 1.7.2](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/blob/7e0a77bb313dac1d9deddeca364b68467f592790/TGEEK-Panel-1.7.2-Install.md)，下载对应历史包后执行：

```sh
# 24 示例
opkg install --force-downgrade /tmp/luci-app-tgeek-panel_1.8.3-1_all.ipk
# 25 示例
apk add --allow-untrusted /tmp/luci-app-tgeek-panel-1.8.3-r1.apk
/etc/init.d/rpcd restart
```

历史版本与说明保留。回滚不会恢复 Egress，不会替你关闭交换机 SNMP/LLDP 或改变设备转发。

## 验证范围

已完成自动化（18 组 Node 回归及相关模型/包检查）：原面板刷新/设备筛选/滚动回归；拓扑 null/cycle、同级接口、双视图不改原样本、VLAN/端口对应、共享交换机、多网段/IPv6、AP 关联优先级、隐藏未定位、按宽度换行；模拟 DOM 的全屏/Esc、尺寸改变时宽度优先适配、手动坐标保留；实际 Lua 归一化器、SNMP worker（假 CLI）、可选 API 收集器（假 curl）、认证剔除/注入拒绝/缓存；隔离 APK 升级/配置保留/卸载和 IPK/APK 载荷/权限。

未完成：用户 OpenWrt 24/25、ARM64 实机、实际交换机/AP/Docker 守护进程通信和浏览器视觉验证。本次尝试打开本地测试页时被浏览器安全策略拒绝，未绕过该限制；不能把模拟 DOM 检查当作实际浏览器视觉通过。自动化模拟不代表这些实机已经验证。请先在你环境检查 1.9.1 版本、强刷后的全屏适配，再看本机接口，最后逐一启用交换机/AP；反馈截图与来源提示，**不要提供密码/community**。

技术依据：[Q-BRIDGE RFC4363](https://www.rfc-editor.org/rfc/rfc4363)、[IP-MIB RFC4293](https://www.rfc-editor.org/rfc/rfc4293)、[Docker 网络](https://docs.docker.com/engine/network/drivers/)、[RIPEstat network-info](https://stat.ripe.net/docs/data-api/api-endpoints/network-info/)、[AS overview](https://stat.ripe.net/docs/data-api/api-endpoints/as-overview/)。可选非稳定厂商适配参考原实现：[pyvelop](https://github.com/uvjim/pyvelop)、[ASUS 本机读取研究](https://github.com/rafeco/wifi-monitor/blob/main/docs/router-api.md)。
