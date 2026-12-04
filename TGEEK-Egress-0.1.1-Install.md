> **此方案已取消。** 请升级到 [TGEEK Panel 1.7.2](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/blob/main/TGEEK-Panel-1.7.2-Install.md) 并卸载 `luci-app-tgeek-egress`。新版移除出口匹配区块和两个扩展菜单；以下只保留历史说明，不再推荐安装。

# TGEEK 主面板出口信息集成版 · Panel 1.7.1 + Egress 0.1.1

## 这次改在哪里

本次优化直接进入 **TGEEK 主面板原有界面**，不是要求用户去另一个页面才有新功能。

- 主面板“访问与应用监控”内增加“出口接口与连接判断 · 自动发现”：展示接口名、可选线路备注、实际设备、IPv4/IPv6 接口地址、默认路由表和下一跳。
- 数据来源下拉框新增 **系统连接与出口**；同一设备可有多条推算路径，图谱和连接明细同时展示出口判断、依据和采样时间。
- **Nikki / Mihomo 连接**：仅在连接 ID 与建立时间都相符且候选唯一时关联独立采集结果。按设备 IP、重用 ID 或旧快照猜测出口均不允许。
- **OAF 应用记录**：图谱末端明确显示“出口待确认”；明细说明缺少连接五元组，不能将设备的其他连接出口当成该条应用的出口。点击“查看系统连接与出口”，或切换数据来源查看有连接证据的记录。
- 设备出口汇总与 OAF 记录之间明确注明“另行采样，不代表某条 OAF 应用记录的归属”。
- 修复扩展页面读取空地址、空路由、空接口等记录时可能出现的 `Cannot read properties of null (reading 'family')` 路径；添加空记录回归测试。
- 可选备注页优先展示线路备注，并从自动发现结果提供接口选项。管理 API 选项移到高级区域，正常 Nikki 使用自动发现，不需要填写 9090。

只更新 TGEEK 自己的面板文件，采集器仍独立、只读。没有覆盖 OpenWrt、原生 LuCI、主题或 Nikki/Mihomo/mwan3 的文件，没有修改路由、防火墙、DNS 或代理配置。原面板持续挂载和滚动位置保持机制保留，独立出口采集异步进行，不阻塞原有 OAF、Mihomo 或 DNS 采集。

## 9090 是什么

9090 是某些 Mihomo 部署使用的**本机管理 API 端口**，用于读取 `/connections` 中的代理连接。它不是 WAN 网口、不是宽带端口，也不负责设置 WAN。

默认自动读取 Nikki 的本机端口与认证信息。API 密钥仅在采集器内部使用，不返回浏览器。其他部署才可能需要高级设置；如果之前为了排查选择了“指定本机 API 端口”，正常 Nikki 环境可在可选设置里改回“自动发现”并保存。配置不会被升级程序擅自重置。

## 两个包都需要升级

| 组件 | 新版本 | 作用 |
|---|---|---|
| `luci-app-tgeek-panel` | 1.7.1 | 把出口信息接入原面板、图谱和连接明细 |
| `luci-app-tgeek-egress` | 0.1.1 | 独立只读采集、修复空值页面、可选备注设置 |

已有 1.7.0 + 0.1.0 时，直接安装新包，不先卸载。只升级扩展不会改变旧面板布局；只升级面板而没有采集扩展时，会提示采集不可用，原功能继续运行。

本页安装命令在 **OpenWrt 路由器 SSH 终端以 root 执行**，不是在 Mac、PVE 或 Ubuntu 构建机执行。按实际包管理器选择 24/IPK 或 25/APK，不混装。

## 安装包下载

| 系统 | 主面板 | 独立采集扩展 |
|---|---|---|
| OpenWrt 24 / opkg | [Panel 1.7.1 IPK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel_1.7.1-1_all.ipk) | [Egress 0.1.1 IPK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-egress_0.1.1-1_all.ipk) |
| OpenWrt 25 / apk | [Panel 1.7.1 APK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel-1.7.1-r1.apk) | [Egress 0.1.1 APK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-egress-0.1.1-r1.apk) |

[配套 SHA256 校验](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/blob/main/TGEEK-Integrated-1.7.1-SHA256SUMS) · [主面板源码](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/tree/main/source) · [独立采集源码](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/tree/main/addons/egress)

升级前请私有备份已有的 `/etc/config/tgeek_egress` 和可选 `/etc/tgeek-egress/api.secret`。不要把密钥发到聊天或公开仓库。PVE 采集端无需重装。

### OpenWrt 24：下载、校验、安装两个 IPK

```sh
(
    set -eu
    cd /tmp
    curl -4 -fL --connect-timeout 10 --max-time 120 \
        'https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel_1.7.1-1_all.ipk' \
        -o luci-app-tgeek-panel_1.7.1-1_all.ipk
    curl -4 -fL --connect-timeout 10 --max-time 120 \
        'https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-egress_0.1.1-1_all.ipk' \
        -o luci-app-tgeek-egress_0.1.1-1_all.ipk
    printf '%s\n' \
        '68909e3d9cc925a8cf22ad92f4f5a3955ceeb6c341cc6caf668116fe0004daf0  luci-app-tgeek-panel_1.7.1-1_all.ipk' \
        '1022a444d5035be044ff5a7b876d7dfe7dc710f46e35be8dd879487273da02ee  luci-app-tgeek-egress_0.1.1-1_all.ipk' | sha256sum -c -
    opkg install /tmp/luci-app-tgeek-panel_1.7.1-1_all.ipk /tmp/luci-app-tgeek-egress_0.1.1-1_all.ipk
    /etc/init.d/rpcd restart
)
```

### OpenWrt 25：下载、校验、安装两个 APK

```sh
(
    set -eu
    cd /tmp
    curl -4 -fL --connect-timeout 10 --max-time 120 \
        'https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel-1.7.1-r1.apk' \
        -o luci-app-tgeek-panel-1.7.1-r1.apk
    curl -4 -fL --connect-timeout 10 --max-time 120 \
        'https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-egress-0.1.1-r1.apk' \
        -o luci-app-tgeek-egress-0.1.1-r1.apk
    printf '%s\n' \
        'f45efd6cac85409fdfdce0945e30188a7b8b7af0f21367f7d4b68647d1e45115  luci-app-tgeek-panel-1.7.1-r1.apk' \
        'f828729f4e2204845aad629d150fd1dcb4cb84a3feb245d056905ad80e39b3a9  luci-app-tgeek-egress-0.1.1-r1.apk' | sha256sum -c -
    apk add --allow-untrusted /tmp/luci-app-tgeek-panel-1.7.1-r1.apk /tmp/luci-app-tgeek-egress-0.1.1-r1.apk
    /etc/init.d/rpcd restart
)
```

下载、校验或安装失败时，括号块停止；不会在失败后继续执行 rpcd 重启。APK 使用单次本地 `--allow-untrusted` 安装，不要求创建新公钥，不修改全局签名策略。

`rpcd` 是管理服务，不是网络服务。安装后管理页面可能需要重新登录，不需要重启网络或整台路由器。两个包安装通常在同一条命令提交，但不能据此承诺依赖失败或断电时具备跨包事务回滚；失败后先检查实际已安装版本。

### 无法从路由器下载

在电脑上下载同一系统的两个文件，用 SCP/SFTP 上传到路由器 `/tmp`。再执行对应安装块中的 SHA256 校验、安装和 rpcd 重启部分。不要把 GitHub HTML 页面另存为安装包；哈希不匹配就停止安装。

## 安装后怎么看

1. **关闭旧面板标签页，退出并重新登录 LuCI，再强制刷新**（Mac：Command + Shift + R；Windows：Ctrl + F5）。旧页面可能仍运行缓存里的 JavaScript。
2. 打开原来的 TGEEK 主面板，不必先去独立扩展页。
3. 在“访问与应用监控”中找到新增的 **出口接口与连接判断 · 自动发现**。
4. 选择 **系统连接与出口**：查看“设备 → 连接目标 → 协议 → 出口判断”；展开连接明细看依据和采样时间。
5. 选择 **Nikki / Mihomo 连接**：图谱在节点之后增加出口判断；关联条件不足时保持待确认。
6. 选择 **OAF 应用记录**：末端为“出口待确认”。可以参考单独的设备连接出口汇总，但不能把它当作这条应用记录的 WAN。
7. 只有想显示“电信／联通／企业专线”等备注时，才需要进入“可选线路备注”。正常自动发现不需要填写 API 端口。

主面板原有采集周期和初次补采样保留；独立出口采集缓存/请求间隔至少 15 秒，总超时 22 秒，异步执行。隐藏、收起或暂停时不继续发起后续采集。出口失败不应阻塞原模块。

## 只读检查

查看实际安装版本，不能只看文件名：

OpenWrt 24：

```sh
opkg status luci-app-tgeek-panel
opkg status luci-app-tgeek-egress
```

OpenWrt 25：

```sh
apk info -a luci-app-tgeek-panel
apk info -a luci-app-tgeek-egress
```

检查面板版本和集成代码标记：

```sh
cat /usr/share/tgeek-panel/version
grep -F 'tgfm-egress-overview' /www/luci-static/resources/tgeek/overview.js
/usr/libexec/tgeek-egress-snapshot
```

面板版本应为 `1.7.1-r1`（IPK 包版本写作 1.7.1-1）。快照通常含 `status: ok`；快照可能含内网地址及连接目标，分享输出前打码，不要发送 API 密钥。快照有数据但界面仍是旧布局时，先重新登录并强制刷新；不要反复改 WAN 或代理配置。

## 准确性与兼容边界

- 仍然只显示“路由推算／待确认”，**没有实际包级出接口观测器，不产生“已观测”结果**。
- 当前路由计算不等于连接建立时或实际逐包出接口；代理外层候选唯一也不等于证明 socket 归属。
- 不猜测运营商，不把接口地址当作已验证公网出口，不把逻辑图谱当作交换机/AP 物理布线。
- 每轮最多 512 条 conntrack 样本、128 条连接展示、8 个路由查询；未采到或无法关联的连接不能虚构出口。
- IPK/APK 使用同一 Lua/JS/Shell 源码，all/noarch 交付内容无架构二进制；目标为 OpenWrt 24/25、x86/64、ARM64，但仍需匹配系统依赖。
- 确认已有 `lua`、`luci-lib-jsonc`、`coreutils-timeout`、`ip-full`、`curl` 等依赖。`conntrack`、nft/iptables 只读规则工具为可选能力；缺失时降级，不要求修改或切换防火墙后端。

## 固件升级、配置与卸载回滚

- 扩展备注仍在 `/etc/config/tgeek_egress`；可选 API 密钥单独在 `/etc/tgeek-egress/api.secret`。本次升级保留这些设置，不擅自改回默认值。
- 扩展自己的 keep.d、IPK conffiles 和 APK 配置元数据保留。标准系统升级选择保留设置时使用系统备份机制，不修改 `/etc/sysupgrade.conf`。
- 刷固件前另做私有备份并复制到电脑；只放在路由器 `/root` 中不能保证刷写后还存在。
- 配置保留不等于软件包保留。系统升级后通常需重新安装匹配固件的面板与扩展；未知未来系统可能需要适配。
- 卸载扩展：24 用 `opkg remove luci-app-tgeek-egress`；25 用 `apk del luci-app-tgeek-egress`。主面板其他模块继续运行，出口区提示采集不可用。卸载前先备份设置。
- 需要回滚主面板时，可使用仓库保留的 Panel 1.7.0 安装包，并按包管理器的本地降级方式操作；不自动强制降级、不卸载其他插件。更简单的停用方式是暂时不使用出口视图，保留已有安装。
- 详细的私有备份/恢复命令仍可参考[原扩展安装文档的备份章节](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/blob/main/TGEEK-Egress-0.1.0-Install.md#固件升级配置备份与恢复)。这部分配置路径未改变，旧版文档顶部会指向本集成版。

## 验证记录

- 主面板 16 组 Node 测试通过，包括原模块、内外刷新滚动位置、设备筛选、新增集成、空记录、过期数据和严格关联测试。
- 独立扩展页面的 null 地址／路由／接口记录、滚动、筛选与过期门控测试通过；Lua 模型 54 条断言及 normalizer 模拟测试通过。
- 四个包已解包核对源文件和 root 所有权；两包仅 APK 多自身配置元数据（扩展）。没有原生系统或其他插件文件覆盖。
- apk-tools v3 隔离根目录的新包安装通过；旧版本状态到新版本升级命令返回成功，保留修改过的备注配置。测试使用模拟依赖并禁用安装脚本；旧 Panel 包在用户命名空间的安装准备阶段存在所有者映射警告，不能将该准备阶段当作完整成功的实机安装。
- 未完成 OpenWrt 24/25 路由器、ARM64、真实多 WAN/Nikki/mwan3 流量、真实浏览器渲染实机验证。测试通过不等于所有环境已验收。
