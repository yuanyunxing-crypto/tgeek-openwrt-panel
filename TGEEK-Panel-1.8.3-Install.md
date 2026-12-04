# TGEEK Panel 1.8.3：逻辑接入、VLAN、Docker 与管理 IP

在 1.7.2 主面板中加入“网络拓扑 · 自动发现”，不新增二级菜单。保留原有硬件、网络、OAF、Nikki/Mihomo、MosDNS、设备筛选与内外两层滚动保持。已取消的出口匹配保持取消，拓扑不提供每条连接的实际 WAN 归属。

## 1.8.3 当前行为

默认是“逻辑接入图”，不是物理布线图。软路由下方 LAN、WAN、Docker 与本机隧道（例如 Nikki）作为同级逻辑分支。可切换“查看采集关系”检查原始关系；投影不修改采集结果。

- WAN 依据当前 main 表默认路由识别，不按 eth0/eth1 或 wan/wan2 名称写死，WAN 分支连接“上联网络（运营商未识别）”。没有默认路由或只有隧道默认路由时，不虚构运营商。多 WAN 可并列；不代表某条连接实际走该出口。
- LAN 管理邻居接口唯一可对应的交换机目标可在逻辑接入视图中放在该接口下，使用虚线并标明管理可达，不冒充物理直连。终端不会仅凭在同一网段就强制挂到交换机下。采集关系视图保留 LLDP/FDB 或未知上联。
- 同一台交换机的 VLAN1、VLAN2 仍属于同一个机箱。尝试读取 Q-BRIDGE 当前/静态 VLAN、成员/无标签端口、端口 PVID。VLAN 数字本身不表示 LAN 或 WAN；没有端口/路由对应依据时，不自动声明 VLAN1=LAN、VLAN2=WAN。
- 交换机卡片直接显示管理 IP，合并同地址的单地址终端图标。尝试通过 IPv4 IP-MIB 的 ipAdEntIfIndex 对应 IF-MIB，显示管理地址绑定的接口与 ifIndex；例如 VLAN/SVI 逻辑接口不等于专用物理管理口。读不到时显示未提供，不猜端口号。
- 本机有 Docker CLI 和 `/var/run/docker.sock` 时，只读执行 network ls/inspect，最多 4 个网络、32 个网络端点。Docker 网络和容器端点挂在同级 Docker 组件下；详情保留 bridge/host/macvlan/ipvlan 的实际接入位置。不读取容器 inspect、环境变量或订阅凭据，不回传 Docker Labels/Options 原文。
- Docker 的 bridge/host 通过宿主路由按目标选择内网或公网，macvlan/ipvlan 可识别明确 parent 接口。默认路由只显示为候选，不能据此把一个容器固定判成 LAN/WAN 或已观测的真实 WAN 出口。未提供实际连接信息时不做该判断。
- Nikki 等已读到的本机隧道在逻辑图中默认显示，其他虚拟接口仍可展开。若未创建可见隧道，仅有代理进程，不据此编造一个网络接口。

全屏/Esc、设备筛选、缩放、画布滚动保持、多行排列继续保留。没有 SNMP 数据的交换机明确标注未读通。

## 保留的紧凑排列与全屏查看

同层节点超过 6 个时，按画布宽度分成多行排列，利用纵向空间，避免所有终端挤在一条横线上。连接线通过侧边预留通道连接，减少穿过前排节点；换行不会新增分组或改变父子关系。


在拓扑工具栏点击“全屏查看”，板块铺满浏览器窗口，画布使用剩余高度。可继续搜索、缩放、滚动画布、暂停刷新和查看节点依据。点击“退出全屏”或按 Esc 返回，保留当前缩放和画布滚动位置，不触发额外采集。支持浏览器原生 modal dialog，不支持时使用窗口铺满回退。

只读 SNMP 接入方式不变，逻辑视图与新增数据按上方说明展示。已通过自动化全屏状态/退出/滚动回归和隔离包检查，尚未在用户实际浏览器与设备验证。

## 下载

| 系统 | 安装包 |
|---|---|
| OpenWrt 24 / opkg | [luci-app-tgeek-panel_1.8.3-1_all.ipk](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel_1.8.3-1_all.ipk) |
| OpenWrt 25 / apk | [luci-app-tgeek-panel-1.8.3-r1.apk](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel-1.8.3-r1.apk) |

[校验文件](TGEEK-Panel-1.8.3-SHA256SUMS) · [同一份源码](source) · [测试范围](source/tests/TOPOLOGY-RESULTS.md)

两包为 all/noarch，使用 shell、Lua 5.1 与 LuCI JavaScript，无架构专用二进制。目标为 x86/64、ARM64 的 OpenWrt 24/25；尚未在这些实机上验证。依赖按当前软件源提供的实际能力安装，不能保证所有第三方固件兼容。

## 安装或升级

支持 LuCI“系统 → 软件包 → 上传软件包”上传对应包。也可 SSH 以 root 执行以下对应命令。不要把 25 的 APK 安装到 24 的 opkg 系统。

### OpenWrt 24

```sh
(
    set -eu
    cd /tmp
    curl -4 -fL --connect-timeout 10 --max-time 120 \
      'https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel_1.8.3-1_all.ipk' \
      -o luci-app-tgeek-panel_1.8.3-1_all.ipk
    printf '%s\n' 'f4c50445cbf06b215edf97e988cb41a222a864a0d86a3379895971737d5d002c  luci-app-tgeek-panel_1.8.3-1_all.ipk' | sha256sum -c -
    opkg install /tmp/luci-app-tgeek-panel_1.8.3-1_all.ipk
    if opkg status luci-app-tgeek-egress 2>/dev/null | grep -q '^Status:.* installed$'; then
        opkg remove luci-app-tgeek-egress
    fi
    /etc/init.d/rpcd restart
)
```

### OpenWrt 25

```sh
(
    set -eu
    cd /tmp
    curl -4 -fL --connect-timeout 10 --max-time 120 \
      'https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel-1.8.3-r1.apk' \
      -o luci-app-tgeek-panel-1.8.3-r1.apk
    printf '%s\n' '628c9301865b4e0031ddae0d9295afd6a4cbbac4b236674db9bbf00bb4ff9a0f  luci-app-tgeek-panel-1.8.3-r1.apk' | sha256sum -c -
    apk add --allow-untrusted /tmp/luci-app-tgeek-panel-1.8.3-r1.apk
    if apk info -e luci-app-tgeek-egress >/dev/null 2>&1; then
        apk del luci-app-tgeek-egress
    fi
    /etc/init.d/rpcd restart
)
```

本次 APK 未签名，以上显式使用 `--allow-untrusted`；没有修改系统全局签名校验设置。依赖缺失时从匹配固件的软件源安装，不强行覆盖文件或忽略依赖。重启 rpcd 用于加载本插件 ACL，LuCI 会话可能需要重新登录；不重启网络。

安装后关闭旧面板标签页，重新登录 LuCI，并强制刷新。打开现有 TGEEK 面板，在硬件区下方可见拓扑板块。支持搜索、缩放、画布滚动、适应画布、收起终端、暂停刷新及点击查看识别依据。

## 默认可见关系

无需配置交换机即可读取本机 netifd、内核接口、桥成员、VLAN 下层设备、邻居、有效 DHCP 租约；若本机有 hostapd 或已经运行的 lldpd，则补充本机无线关联和 LLDP 邻居。

- 实线分别表示接口成员关系、明确的无线关联或 LLDP 邻居，不代表所有线条均为物理网线。
- MAC 学习、邻居可达关系用虚线，终端可能位于另一台交换机或 AP 后面。
- DHCP 租约不是在线证明；未确定位置的终端单独分组。
- 上联缺少证据时显示未知。不会根据代理节点、默认路由或 OAF 应用记录生成物理布线。
- 原有应用流向图继续展示应用/策略逻辑，与网络拓扑分开。

<a id="switch"></a>
## 可选：接入兮克与锐捷交换机

本版按 SKS7300-8GPY4XGS（上传固件版本标识 NOSRTM_1.0.1.5-B5_20240728）和 RG-NBS3100-48GT4SFP-P-E 的已知信息开发标准适配，不硬编码端口数量、管理地址、厂商私有 API 或系统版本。没有刷入或修改上传的固件。

**需要一次性提供交换机管理 IPv4 地址和只读 SNMPv2c community；这不是手动配置拓扑层级。** 本版不支持 IPv6 管理地址、非 161 端口、SNMPv3、厂商 Web 登录抓取或云账号接口。实际标准 MIB 支持范围仍需这两台交换机实测。

### 1. 交换机侧准备（由你操作）

在交换机自己的管理页确认 SNMP 和 LLDP 状态。如未开启，需要你主动开启相应功能，并创建仅有读取权限的 SNMPv2c community，允许 OpenWrt 实际管理源地址访问。只向管理网络开放，不开放公网。插件不会替你修改交换机设置。

锐捷该型号官方规格支持 SNMP、LLDP、Web 管理，不支持 SSH，因此采集不依赖 SSH。兮克当前固件是否提供所需标准 LLDP/BRIDGE/Q-BRIDGE 表仍需读测；菜单里有 LLDP 不等于相应 MIB 一定可读。不需要配置交换机端口镜像或改现有 VLAN。

### 2. OpenWrt 侧准备客户端工具

在“系统 → 软件包”搜索本机软件源的 `snmp-utils`（有些源具体名为 `snmp-utils-nossl` 或 `snmp-utils-ssl`）。也可按软件源实际包名安装：

```sh
# 24，若源中包名不同，请使用实际提供 snmpwalk 的客户端包名
opkg update
opkg install snmp-utils

# 25，对应执行这一组
apk update
apk add snmp-utils
```

检查：

```sh
command -v snmpbulkwalk || command -v snmpwalk
```

优先使用 `snmpbulkwalk`，缺少时回退到 OpenWrt 通常提供的 `snmpwalk`。不需要在路由器上安装、开启 snmpd。客户端工具是可选依赖，缺少时本机拓扑与其他监控继续工作。

### 3. 只填写管理地址和认证

本版没有新增设置菜单。通过 SSH 编辑本插件自己的 `/etc/tgeek-panel/switches.json`。示例地址必须替换为你的真实地址，community 必须与交换机的只读配置一致：

```json
[
  {
    "address": "192.168.5.10",
    "label": "兮克核心交换机",
    "community": "REPLACE_WITH_READ_ONLY_COMMUNITY"
  },
  {
    "address": "192.168.5.11",
    "label": "锐捷 PoE 交换机",
    "community": "REPLACE_WITH_READ_ONLY_COMMUNITY"
  }
]
```

最多 4 台；`label` 可省略，`enabled: false` 可停用一台。首版 community 支持 1–128 个 ASCII 字母、数字及 `_ . @ + - / = :`，不支持空格、引号、换行等字符；不兼容的配置会跳过并给出原因，不自动修改现有认证。不要把真实凭据提交 GitHub 或贴入排障反馈。

编辑后执行：

```sh
chmod 600 /etc/tgeek-panel/switches.json
/usr/libexec/tgeek-panel-topology
```

若仍命中旧缓存，等待最多 30 秒后刷新面板即可，不需要重启网络或交换机。恢复为 `[]` 即停用全部远端采集。

### 如何生成层级

读取 system/IF-MIB/ifXTable、BRIDGE-MIB、Q-BRIDGE-MIB、LLDP-MIB 及 IPv4 IP-MIB 地址表的固定只读子树。数值 OID 不依赖额外安装 MIB 文本包。

- LLDP chassis MAC 与本机或已采集交换机标识唯一对应时，沿已定位的关系展开交换机层级。
- LLDP 本地端口号通过明确端口标识或 bridge-port → ifIndex 映射解析，不把端口编号直接当作 ifIndex。
- FDB 的端口通过桥端口映射解析；Q-BRIDGE FDB ID 不冒充 VLAN ID。
- 终端 MAC 只在单一、相互一致的交换机分支下显示“端口下游”；多端口、多分支或上联端口候选不强行匹配。
- 缺少 LLDP 且不满足 MAC/邻居交叉条件时，交换机列在“上联位置未确认”。管理地址可访问本身不意味着直接连接路由器；交叉判断也只标为虚线推断。
- 未提供 LLDP 的 AP，不能仅凭多个 MAC 学习结果还原其无线终端层级。
- 接口速率、累计收发字节为采样值，不是测速；累计计数器可能来自 32 位回绕或设备重启，64 位超大值的数值展示可能有精度限制。不计算交换机端口实时速率。

## 采集限制与只读边界

仅增加/修改 TGEEK 自身文件及自身 ACL、sysupgrade 保留清单。不覆盖 OpenWrt、原生 LuCI、主题或其他插件文件；不修改 Nikki/Mihomo、mwan3、MosDNS 配置，不改网络、路由、防火墙、DNS，不启动 lldpd，不扫描子网，不查询第三方运营商或公网 IP。

主板块独立按需采集，30 秒缓存、防重入；页面隐藏、板块折叠或暂停时不启动新一轮。已经开始的请求会在超时上限内结束。最多 4 个远端任务并行，每台 9 个固定子树，各 2 秒且不重试、任务最多 21 秒；外层总超时 25 秒。Docker 只读命令各 1 秒，与远端采集并行等待。每子树最多 128 KiB，本机接口最多 64、终端最多 96、远端接口最多 96、VLAN 节点最多 32、Docker 网络最多 4、容器网络端点最多 32、总采集节点最多 192。逻辑视图可额外生成少量组件/上联示意节点。达到上限会提示部分结果；完整读取失败的表不会作为端口唯一性的依据。

SNMP community 只存本地 0600 文件和本轮私有临时配置，不放进命令行参数、RPC 返回或前端。SNMPv2c 本身不加密，应只在可信管理网络使用。没有前端任意命令执行或读取凭据权限。没有新增常驻服务。采集后清除临时目录；缓存只含处理后的展示数据。

采样时间超过 60 秒或本轮失败标记过期，超过 120 秒不再画旧拓扑。刷新会保持拓扑缩放和画布位置，原应用模块内外两层刷新不重建该板块。

## 验证与反馈

已通过：15 组原有 Node 回归脚本及新增拓扑 UI 模拟、Lua 5.1 模型/语法、实际归一化器与采集 worker 的模拟输入、隔离 APK 升级/配置保留/卸载、IPK/APK 载荷及权限检查。

未完成：真实交换机的 SNMP 通信/MIB 输出、OpenWrt 24/25 与 ARM64 实机、浏览器视觉验证。它是供你落地验证的版本，不能保证画出完整 UniFi 式物理布线。

首次验证建议依次检查本机图、只配置兮克、再加入锐捷；点击节点看依据和采样时间。反馈时提供型号、当前固件版本、板块截图、“来源与识别范围”的降级提示即可，不提供 community。命令输出可能包含内网地址、MAC 和主机名，分享前按需脱敏。

## 配置备份、系统升级与恢复

备份自己的配置（内含凭据，妥善保存）：

```sh
tar -czf /tmp/tgeek-panel-settings.tar.gz -C /etc tgeek-panel
```

已提供 `/lib/upgrade/keep.d/tgeek-panel`，在系统使用标准 sysupgrade 保留机制且选择保留配置时申请保留 `/etc/tgeek-panel/`。IPK conffiles 和 APK 的 `/etc` 保护机制用于包升级保留修改后的配置；不同固件、清空配置升级或包管理器参数可能改变行为。APK 可能另存 `.apk-new`，不要盲目覆盖已有配置。

系统升级可能移除额外包：先为新系统重新安装对应 IPK/APK 和可选 SNMP 客户端，再恢复自己的配置、确认 0600 权限，重启 rpcd 并重新登录。不能承诺任何固件升级后都免重装。PVE 原已正常采集的部分不需要重装。

## 卸载与回滚

卸载主包会移除整个 TGEEK 面板，包括拓扑；修改后的设置可能保留。先备份配置：

```sh
# 按实际包管理器选择一个
opkg remove luci-app-tgeek-panel
apk del luci-app-tgeek-panel
```

如仅希望停用交换机采集，把 `switches.json` 改为 `[]` 即可；无需卸载。

回到无拓扑的稳定面板，使用仓库保留的 [1.7.2 安装说明](TGEEK-Panel-1.7.2-Install.md) 下载原包，然后按实际系统执行：

```sh
# 24
opkg install --force-downgrade /tmp/luci-app-tgeek-panel_1.7.2-1_all.ipk
# 25
apk add --allow-untrusted /tmp/luci-app-tgeek-panel-1.7.2-r1.apk
# 完成后
/etc/init.d/rpcd restart
```

回滚后关闭旧标签页并重新登录。不要恢复 Egress 扩展。卸载/回滚不会替你关闭交换机 SNMP/LLDP，也不会改变交换机转发配置。

## 技术资料

- [锐捷该型号官方规格](https://cp.ruijiery.com/uploadfile/article/202505131014818-rg-nbs3100-48gt4sfp-p-e%E4%BA%A7%E5%93%81%E5%BD%A9%E9%A1%B5.pdf)：支持 SNMP/LLDP/Web，不支持 SSH。
- [兮克型号官方页面](https://seekswan.com/user/custom-pages/SKS7300-8GPY4XGS.html)：二层管理型、8 个 2.5G 电口和 4 个 10G 光口；具体 MIB 待实机核对。
- [OpenWrt Net-SNMP 包定义](https://github.com/openwrt/packages/blob/master/net/net-snmp/Makefile)、[Net-SNMP 客户端选项](https://www.net-snmp.org/docs/man/snmpcmd.html)。
- [BRIDGE-MIB RFC 4188](https://www.rfc-editor.org/rfc/rfc4188)、[Q-BRIDGE-MIB RFC 4363](https://www.rfc-editor.org/rfc/rfc4363)。

新增验证：同机箱两 VLAN、FDB-ID 与 VLAN-ID 映射、端口位图/PVID、逻辑管理接口、LAN/WAN/Docker/Nikki 同级、Docker 驱动及敏感字段剔除均通过模拟；Docker 实际运行和交换机 MIB 仍待实机验证。技术依据：[IP-MIB RFC4293](https://www.rfc-editor.org/rfc/rfc4293)、[Docker 网络驱动](https://docs.docker.com/engine/network/drivers/)。
