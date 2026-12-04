> **新版入口：** 已推出 **Panel 1.7.1 + Egress 0.1.1 主面板集成版**，出口信息直接进入原界面，并修复空记录页面报错。请优先使用[新版配套安装说明](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/blob/main/TGEEK-Panel-1.7.1-Install.md)，两个包都需升级。下文保留 0.1.0 的历史说明和配置备份步骤。

# TGEEK Egress 0.1.0 · OpenWrt 24 / 25 独立出口扩展

基于 TGEEK Panel 1.7.0 的独立扩展，原面板保持 1.7.0。扩展包名 `luci-app-tgeek-egress`，只增加自己的页面、采集器、配置和 ACL，不覆盖原面板、OpenWrt、LuCI、主题或其他插件文件。原逻辑图谱保留，新功能位于独立页面，不把推算路径标成物理布线图。

## 先看安装顺序

这是两个不同的软件包，版本号不要混淆：

| 组件 | 版本 | 用途 |
|---|---|---|
| TGEEK Panel 原面板 | 1.7.0 | 原来的硬件、网络、设备应用记录和逻辑图谱 |
| TGEEK Egress 独立扩展 | 0.1.0 | 新增“出口与连接”“出口显示设置”两个页面 |

- **已经安装原面板 1.7.0**：只安装本扩展，不需要重新安装原面板或 PVE 采集端。
- **原面板低于 1.7.0**：先按[原面板安装／升级说明](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/blob/main/TGEEK-Panel-1.7.0-Install.md)升级原面板，再安装本扩展。不要先卸载原面板。
- **从未安装原面板**：先安装 TGEEK Panel 1.7.0，再安装本扩展。扩展不会自动从仓库下载原面板；原面板若不在系统软件源中，单独安装扩展可能提示依赖缺失。

本页安装、升级、排查和备份恢复命令均在 **OpenWrt 路由器的 SSH 终端以 root 执行**，不在 Mac、PVE 或 Ubuntu 构建机上执行；末尾“编译与测试”章节例外，只在构建机的扩展源码目录运行。优先按实际包管理器选择 IPK/APK，而不是只看固件显示的版本号。

只读检查：

```sh
cat /etc/openwrt_release
command -v opkg
command -v apk
cat /usr/share/tgeek-panel/version
```

找不到原面板版本文件时，先确认原面板是否已经正确安装。纯 Lua/JavaScript/Shell，同一源码面向 x86/64、ARM64；依赖由目标系统提供，不含架构相关二进制，但这不代表已完成两种架构实机验证。

## 安装包直接下载

| 系统／包管理器 | 独立扩展安装包 |
|---|---|
| OpenWrt 24 / opkg | [luci-app-tgeek-egress_0.1.0-1_all.ipk](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-egress_0.1.0-1_all.ipk) |
| OpenWrt 25 / apk | [luci-app-tgeek-egress-0.1.0-r1.apk](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-egress-0.1.0-r1.apk) |

[扩展 SHA256 校验文件](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/blob/main/TGEEK-Egress-0.1.0-SHA256SUMS) · [独立扩展源码](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/tree/main/addons/egress)

IPK 与 APK 二选一，不要混装。需要的依赖为已安装的 `luci-app-tgeek-panel`、`luci-base`、`rpcd-mod-file`、`lua`、`luci-lib-jsonc`、`coreutils-timeout`、`ip-full`、`curl`。

### OpenWrt 24：在线下载安装 IPK

前提是原面板 1.7.0 已安装、路由器已有 curl。下面的括号块遇到下载、校验或安装错误就会停止，不会继续重启 rpcd。

```sh
(
    set -eu
    cd /tmp
    curl -4 -fL --connect-timeout 10 --max-time 120 \
        'https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-egress_0.1.0-1_all.ipk' \
        -o luci-app-tgeek-egress_0.1.0-1_all.ipk
    printf '%s\n' 'cf3941d65e3de9d4da276d6021fc4f3de25703eea5c2ed8b9570bc6aead8f247  luci-app-tgeek-egress_0.1.0-1_all.ipk' | sha256sum -c -
    opkg install /tmp/luci-app-tgeek-egress_0.1.0-1_all.ipk
    /etc/init.d/rpcd restart
)
```

### OpenWrt 25：在线下载安装 APK

```sh
(
    set -eu
    cd /tmp
    curl -4 -fL --connect-timeout 10 --max-time 120 \
        'https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-egress-0.1.0-r1.apk' \
        -o luci-app-tgeek-egress-0.1.0-r1.apk
    printf '%s\n' 'fdc533a2afadfc5ff223731d44c3f38a841249932d223fd668db3311560575c3  luci-app-tgeek-egress-0.1.0-r1.apk' | sha256sum -c -
    apk add --allow-untrusted /tmp/luci-app-tgeek-egress-0.1.0-r1.apk
    /etc/init.d/rpcd restart
)
```

本 APK 没有使用你现有的私钥签名，以上命令使用本地 `--allow-untrusted` 参数，不需要生成新密钥，不修改系统全局签名策略。

### 路由器不能直接下载：手动上传安装

在电脑上点击上方对应安装包下载，用 SCP/SFTP 上传到 **路由器 `/tmp` 目录**，不要把 GitHub HTML 页面另存为安装包。然后只执行对应系统这一段：

OpenWrt 24：

```sh
(
    set -eu
    cd /tmp
    printf '%s\n' 'cf3941d65e3de9d4da276d6021fc4f3de25703eea5c2ed8b9570bc6aead8f247  luci-app-tgeek-egress_0.1.0-1_all.ipk' | sha256sum -c -
    opkg install /tmp/luci-app-tgeek-egress_0.1.0-1_all.ipk
    /etc/init.d/rpcd restart
)
```

OpenWrt 25：

```sh
(
    set -eu
    cd /tmp
    printf '%s\n' 'fdc533a2afadfc5ff223731d44c3f38a841249932d223fd668db3311560575c3  luci-app-tgeek-egress-0.1.0-r1.apk' | sha256sum -c -
    apk add --allow-untrusted /tmp/luci-app-tgeek-egress-0.1.0-r1.apk
    /etc/init.d/rpcd restart
)
```

`rpcd` 是管理接口服务，不是网络服务；管理页面可能需要重新登录。本扩展安装脚本不会自动重启 rpcd 或网络，也不修改路由、防火墙、DNS。

## 安装后的启用与验证

1. 退出 LuCI 后重新登录，强制刷新浏览器（Mac：Command + Shift + R；Windows：Ctrl + F5）。
2. 打开 **监控面板 → 出口与连接**。原面板首页和原逻辑图谱继续保留，新功能不是覆盖原图谱。
3. 打开新页面即按需采集，无需启用后台常驻服务，无需修改 WAN、mwan3 或代理配置。
4. 第一次采集可能需要数秒，采集总超时 22 秒；以后每 15 秒刷新一次。页面隐藏、离开或暂停后不继续发起轮询。
5. 先检查自动发现的接口、IPv4/IPv6 地址和默认路由，再看连接详情的“路由推算／待确认”、依据和采样时间。
6. 如需“电信／联通／企业专线”等名称，在 **出口显示设置**填写自动发现页上的逻辑接口名与备注。备注不是必填，也不参与出口判断；保存后等待缓存更新并刷新页面。

验证已安装的软件包：

OpenWrt 24：

```sh
opkg status luci-app-tgeek-panel
opkg status luci-app-tgeek-egress
```

OpenWrt 25：

```sh
apk info -e luci-app-tgeek-panel
apk info -e luci-app-tgeek-egress
apk info -a luci-app-tgeek-egress
```

固定只读采集命令（无参数）：

```sh
/usr/libexec/tgeek-egress-snapshot
```

有效快照通常包含 `status: ok`、接口、连接、依据与能力字段。`busy` 表示其他请求正在采集；`missing_dependency` 或 `unavailable` 表示查看依赖和能力信息。没有连接、出现“待确认”或者没有“已观测”，都不应直接当作安装失败。**本版没有包级观测器，不产生“已观测”结果。**

完整 JSON 也可能包含内网地址、目标地址和连接元数据；分享排查输出前请检查并打码，不需要发送 API 密钥。

## 可选增强依赖

优先读取 `/proc/net/nf_conntrack`，不可读时才尝试可选 `conntrack` 工具。需要时使用系统官方源安装：

OpenWrt 24：

```sh
opkg update
opkg install conntrack
```

OpenWrt 25：

```sh
apk update
apk add conntrack
```

`nft`、`iptables-save`、`ip6tables-save` 只是可选的标记证据读取能力，缺失时对应结果降级。不要为了页面显示而盲目安装旧防火墙后端、修改防火墙规则或切换后端。

## 常见问题

| 情况 | 处理方式 |
|---|---|
| 提示缺少 `luci-app-tgeek-panel` | 先安装原面板 1.7.0；本扩展不是原面板的替代包。 |
| curl 不存在、GitHub 下载失败 | 使用电脑下载后上传 `/tmp` 的安装方式，不要用忽略 TLS 校验代替排查。 |
| SHA256 不匹配 | 停止安装，重新下载对应文件；检查是否下载到了 HTML 页面或传输不完整。 |
| APK 提示 UNTRUSTED | 按本页命令对这个本地 APK 使用 `--allow-untrusted`，不用创建新密钥。 |
| 依赖与固件软件源不匹配 | 核对实际固件、架构与软件源，不强制忽略依赖、不混用其他版本的源。 |
| 菜单未出现／拒绝访问 | 确认扩展已安装，重启 rpcd 后退出 LuCI、重新登录并强制刷新；核对下方两个自身配置文件是否存在。 |
| 接口可见，连接为待确认 | 阅读每条依据；可能缺少五元组、标记恢复证据、入口上下文或唯一代理外层候选，不要通过改网络配置强行消除提示。 |
| 同时使用 Nikki 与 mwan3，很多连接待确认 | 其他标记域可能影响路由；本版不会仅凭 mwan3 的 ctmark 伪造完整 packet mark。 |
| 修改备注后未立即变化 | 采样缓存为 15 秒，等待下一轮刷新；检查填写的是逻辑接口名。 |
| 刷固件后菜单消失 | 软件包可能未保留；按下方恢复流程重新安装原面板和扩展，配置保留不等于软件包保留。 |

菜单和 ACL 文件检查（只读）：

```sh
ls -l /usr/share/luci/menu.d/tgeek-egress.json
ls -l /usr/share/rpcd/acl.d/tgeek-egress.json
lua -e "require 'luci.jsonc'; print('luci.jsonc OK')"
```

## 本版实现

- 自动发现逻辑接口、实际设备、IPv4/IPv6 接口地址、主表及策略表默认路由、下一跳和规则。接口名称、线路数量、地址、表号和标记掩码均不写死；支持多路径默认路由的候选发现。
- 只提供可选接口备注，不猜测运营商，不访问第三方公网 IP/运营商服务。接口地址不是已验证的公网出口地址。
- 普通 TCP/UDP conntrack 连接使用五元组、可唯一匹配的 IPv4/IPv6 入口前缀和当前路由进行推算。IPv4/IPv6 分别处理；同一设备可展示多个推算出口。
- 自动识别 Nikki API 配置或标准 mihomo 进程；其他 Mihomo 部署可选指定本机 loopback 端口。API 仅请求固定 `http://127.0.0.1:端口/connections`，不跟随重定向、不使用系统代理。
- Mihomo DIRECT 和代理业务连接均视为本机重新发起连接：只有唯一的本机 conntrack 外层端点候选才进行路由推算；业务入站源端口不会冒充外层 socket 源端口。复用、多候选、端点缺失、非默认 zone、未知 UID/VRF/TOS 上下文等情况保留待确认。
- mwan3 动态读取实际掩码、路由规则与 nft/iptables 的 ct→packet 标记恢复配置。仅配置掩码不构成证据；其他标记域影响无法排除时降级。静态恢复规则的存在不代表逐包命中。
- 同一设备的多个推算路径集中展示；连接详情包含依据、ctmark（与数据包 mark 分开）、采样时间。无证据的 OAF 应用记录不作为连接使用。
- 每页按需刷新 15 秒；同机缓存 15 秒，互斥防重入，采集总超时 22 秒。最多 512 条 conntrack 样本、128 条展示记录、每轮最多 8 个去重路由查询。各输入、响应与 API 体均有容量限制。
- 页面隐藏、离开或手动暂停时不继续发起轮询；刷新保留列表滚动、筛选和说明展开状态。失败明确标记过期，超过 90 秒隐藏连接结果。

## 准确性边界（必须阅读）

本版没有安装包级出接口观测器，因此 **不产生“已观测”结果**。显示结果只有“路由推算”或“待确认”；“已观测”保留给未来有真实逐包出接口证据的实现，不以默认路由、NAT 地址或 socket 配置代替。

`ip route get` 不执行完整防火墙处理。即使带五元组、入口接口和有依据的标记，透明代理、NAT、后续改标、socket 绑定、链式代理以及路由变化仍可能使实际路径不同。本版不会声称推算结果就是实际出接口；不同数据源也不是原子采集。

代理外层端点唯一只代表本轮候选唯一，未证明 socket 进程归属或业务流与外层流一对一。mwan3 的 ctmark 只有检测到相应恢复规则后才参与推算；不假设它天然等于 packet mark。如果同时存在其他标记域，宁可待确认。

主路由／旁路由／AP 模式不能仅凭默认路由或转发开关可靠判定，界面显示实际可读信息与“模式未确认”。无法唯一匹配入口、未开启相应地址族转发、未经过本机或未采集到的连接不虚构结果。VPN/隧道与桥接上联单独标注；缺少设备类型时保留候选性质。未还原交换机、AP 物理布线。

## 可选设置

“出口显示设置”只写 `/etc/config/tgeek_egress`。接口备注填写逻辑接口名称，如自动发现页显示的名称；不需要先填备注才能识别。

默认代理读取为 `auto`，支持 Nikki 和标准名 mihomo 进程的默认本机端口。其他部署或自定义端口选择 `loopback` 并填写端口。需要认证时，管理员通过 SSH 将密钥单独放到 `/etc/tgeek-egress/api.secret`，目录权限 700、文件权限 600；不要放入 UCI 备注配置、前端或公开仓库。Nikki 的现有密钥由采集器内部只读取得，不返回前端、不放在命令参数或日志里。不改变 API 监听地址或认证策略。

## 扩展软件包升级

升级前先按下一节备份自己的配置和可选 API 密钥。随后安装对应的新版本 IPK/APK，**不需要先卸载旧扩展，也不需要重新安装已正常工作的原面板和 PVE 采集端**。

本页包名及校验值对应 0.1.0。将来升级时，必须同时使用新版文件名及新版校验值，不能沿用这里的旧哈希。

包管理器通常保留用户修改过的配置；出现 `.apk-new` 或 `-opkg` 等新默认配置副本时，应先比较内容，不直接覆盖自己的备注。完成后重启 rpcd、重新登录 LuCI 并强制刷新。本扩展的设置变化不会修改 Nikki、mwan3 或网络配置。

## 固件升级、配置备份与恢复

### 1. 保留机制与限制

扩展自带自己的 `/lib/upgrade/keep.d/tgeek-egress`，登记自己的配置与可选密钥；不改写 `/etc/sysupgrade.conf`。IPK 提供 conffiles；APK 提供 OpenWrt 格式的 conffiles/conffiles_static。

在使用标准 sysupgrade 且选择保留设置时，这些文件会被纳入保留机制。定制固件是否采用同一机制需核对，不能保证任意刷写方式或未来版本都自动保留。升级前可用以下只读命令检查备份列表：

```sh
sysupgrade -l | grep -E '^/?etc/(config/tgeek_egress|tgeek-egress/api.secret)$'
```

未配置 API 密钥时，备份列表没有 `api.secret` 属于正常情况。

**配置保留不等于软件包保留。系统升级后，通常仍需重新安装原面板和本扩展。** 运行缓存无需备份。

### 2. 创建私有备份，并复制到电脑

以下命令仅备份本扩展自己的配置；如果存在独立 API 密钥文件，也会一起备份。不会备份或读取 Nikki 的配置、密钥，也不会修改网络。

```sh
(
    set -eu
    umask 077
    backup="/root/TGEEK-Egress-settings-$(date +%Y%m%d-%H%M%S).tar.gz"
    cd /
    if [ -f etc/tgeek-egress/api.secret ]; then
        tar -czf "$backup" etc/config/tgeek_egress etc/tgeek-egress/api.secret
    else
        tar -czf "$backup" etc/config/tgeek_egress
    fi
    printf '备份已生成：%s\n请用 SCP/SFTP 复制到电脑后再升级固件。\n' "$backup"
)
```

**务必将生成的备份通过 SCP/SFTP 复制到电脑。只放在路由器 `/root` 中，不能保证刷固件后还存在。** 备份可能含 API 密钥，不要上传公开仓库、公开网盘或作为排查附件分享。

### 3. 固件升级后恢复

1. 确认新的固件正常上网，并使用其实际包管理器和匹配的软件源。
2. 先重新安装原面板 1.7.0，再按本页安装对应的独立扩展。
3. 如果备注及可选密钥已被系统保留，不需要再恢复旧备份。
4. 若未保留，从电脑将自己的备份上传到 `/tmp`，为方便操作重命名为 `TGEEK-Egress-settings.tar.gz`。
5. 先查看备份列表，确认这是你自己的备份，且只包含本扩展的配置和可选密钥；再执行恢复。不要解压来源不明的备份。

查看内容（只读）：

```sh
tar -tzf /tmp/TGEEK-Egress-settings.tar.gz
```

确认后恢复：

```sh
(
    set -eu
    tar -xzf /tmp/TGEEK-Egress-settings.tar.gz -C /
    chmod 600 /etc/config/tgeek_egress
    if [ -f /etc/tgeek-egress/api.secret ]; then
        chmod 700 /etc/tgeek-egress
        chmod 600 /etc/tgeek-egress/api.secret
    fi
    /etc/init.d/rpcd restart
)
```

重新登录 LuCI。接口仍会自动发现，备注只是显示标签；更换设备后如果逻辑接口名称不同，可修改备注中的名称，不需要修改采集程序。

未知固件 API 变化可能需要适配。插件不可用时应按能力降级，不影响上网；不能承诺任何系统更新后都无需重装、永远无需适配。

## 卸载与回滚

卸载扩展即可回到原 TGEEK Panel 1.7.0 的使用方式，原面板文件未修改。

OpenWrt 24：

```sh
opkg remove luci-app-tgeek-egress
/etc/init.d/rpcd restart
```

OpenWrt 25：

```sh
apk del luci-app-tgeek-egress
/etc/init.d/rpcd restart
```

不主动清除备注和密钥；不同包管理器对配置文件的保留行为可能不同，卸载前仍应备份。若不再需要密钥，由管理员手动删除自己的 `/etc/tgeek-egress/api.secret`。后续扩展版本降级前备份配置，只降级该扩展，不触碰网络与其他插件。

## 编译与测试

仅在 Linux 构建机的 `addons/egress` 源码目录执行本节命令，不属于路由器安装步骤。

需要 apk-tools v3（用于 APK），GNU tar/gzip（用于 IPK）。构建必须以 root/fakeroot 或可用的非特权用户命名空间运行，避免把工作站用户名带入包的所有权；脚本会自动选择可用方式。

```sh
sh build.sh
sh build-ipk.sh ./dist
lua tests/model.lua .
node tests/ui.cjs
```

`tests/normalize.py` 可使用独立的测试 JSON 库运行真正的 normalizer 集成测试；安装版仅依赖 `luci.jsonc`，不包含测试库或模拟命令。

### 已完成验证

- Lua 5.1 与 Lua 5.3：54 条模型断言，覆盖单/多出口、自定义接口、双栈、NAT 地址、mwan 标记、nft/iptables 恢复、其他标记域歧义、代理候选、缺失依赖、模式未确认、采集限额及恶意输入。
- 真正的 normalizer + 模拟快照和无害模拟 ip：路由子进程、凭据剥离、规则命令失败降级通过。
- 前端模拟 DOM：双向滚动、设备筛选、失败/过期、隐藏/暂停/离开页面轮询门控通过。
- IPK/APK 载荷核对通过；仅 APK 多两个自身配置元数据文件。包内所有权为 root；没有原面板文件冲突，无 init/hotplug/网络配置覆盖；ACL 写权限仅限自身 UCI 配置。
- apk-tools v3 隔离根目录实际安装与测试升级通过；修改后的插件配置得到保留。该测试使用模拟依赖、禁用安装脚本，不等于完整 OpenWrt 实机安装。
- 原面板 1.7.0 的内外两层刷新滚动位置、设备筛选、默认模块回归通过；没有修改原面板文件。

### 尚未完成的验证

没有 OpenWrt 24/25 路由器、真实 PPPoE/mwan3/Nikki 多 WAN 流量或 ARM64 实机验证。没有真实浏览器渲染验收。noarch/all 仅说明交付内容不含架构相关二进制，不代表所有硬件和定制固件已实测。
