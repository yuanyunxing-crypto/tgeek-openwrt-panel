# TGEEK Egress 0.1.0 · OpenWrt 24 / 25 独立出口扩展

基于 TGEEK Panel 1.7.0 的独立扩展，原面板保持 1.7.0。扩展包名 `luci-app-tgeek-egress`，只增加自己的页面、采集器、配置和 ACL，不覆盖原面板、OpenWrt、LuCI、主题或其他插件文件。原逻辑图谱保留，新功能位于独立页面，不把推算路径标成物理布线图。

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

## 安装

先安装 TGEEK Panel 1.7.0。本扩展不重新打包或替换原面板。纯 Lua/JavaScript/Shell，同一源码面向 x86/64、ARM64；依赖由目标系统提供，不含本机架构二进制。

| 系统 | 安装包 |
|---|---|
| OpenWrt 24 / opkg | `luci-app-tgeek-egress_0.1.0-1_all.ipk` |
| OpenWrt 25 / apk | `luci-app-tgeek-egress-0.1.0-r1.apk` |

上传对应安装包至 `/tmp`。

OpenWrt 24：

```sh
opkg install /tmp/luci-app-tgeek-egress_0.1.0-1_all.ipk
/etc/init.d/rpcd restart
```

OpenWrt 25：

```sh
apk add --allow-untrusted /tmp/luci-app-tgeek-egress-0.1.0-r1.apk
/etc/init.d/rpcd restart
```

APK 未使用用户现有私钥签名，使用本地 `--allow-untrusted` 参数安装，不改变全局签名策略。`rpcd` 是管理接口服务，不是网络服务；安装脚本不会自动重启它或网络。退出 LuCI 后重新登录、强制刷新，菜单为 **监控面板 → 出口与连接／出口显示设置**。

依赖：已安装的 `luci-app-tgeek-panel`、`luci-base`、`rpcd-mod-file`、`lua`、`luci-lib-jsonc`、`coreutils-timeout`、`ip-full`、`curl`。优先读取 `/proc/net/nf_conntrack`，不可读时可选安装 `conntrack`。`nft`、`iptables-save`、`ip6tables-save` 是可选只读增强能力：缺失时不能验证的标记连接降级；不要为了页面盲目安装旧防火墙后端。

## 可选设置

“出口显示设置”只写 `/etc/config/tgeek_egress`。接口备注填写逻辑接口名称，如自动发现页显示的名称；不需要先填备注才能识别。

默认代理读取为 `auto`，支持 Nikki 和标准名 mihomo 进程的默认本机端口。其他部署或自定义端口选择 `loopback` 并填写端口。需要认证时，管理员通过 SSH 将密钥单独放到 `/etc/tgeek-egress/api.secret`，目录权限 700、文件权限 600；不要放入 UCI 备注配置、前端或公开仓库。Nikki 的现有密钥由采集器内部只读取得，不返回前端、不放在命令参数或日志里。不改变 API 监听地址或认证策略。

## 固件升级、配置备份与恢复

扩展自带自己的 `/lib/upgrade/keep.d/tgeek-egress`，登记自己的配置与可选密钥。IPK 提供 conffiles；APK 提供 OpenWrt 格式的 conffiles/conffiles_static。升级软件包时保留已修改的配置；如产生 `.apk-new`/`-opkg` 文件请核对新默认值。

在保留配置的系统升级中，按系统标准机制备份；不改写 `/etc/sysupgrade.conf`。具体固件是否采用标准机制需核对，不能保证任意定制固件均保留。升级前可运行 `sysupgrade -l` 检查将保存的文件，并另做私有备份：

```sh
tar -czf /root/tgeek-egress-settings.tar.gz -C / etc/config/tgeek_egress
```

可选 API 密钥请另行安全备份。不要将包含密钥的备份上传到公开仓库。

系统刷写后通常需要重新安装原面板和本扩展。保留配置后接口仍自动发现；如配置未恢复，可从上述私有备份还原本插件配置：

```sh
tar -xzf /root/tgeek-egress-settings.tar.gz -C /
/etc/init.d/rpcd restart
```

固件兼容 API 变化时按能力降级。不能保证未知未来版本免适配；插件失效不应影响上网。不能因插件配置已保存就承诺软件包自动保留。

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

## 采集验证

管理员可以执行固定无参数命令：

```sh
/usr/libexec/tgeek-egress-snapshot
```

只输出经过白名单筛选的接口、连接、依据与能力信息，不输出代理密钥。页面中“能力检测与识别边界”会说明缺少哪些能力。判断结果应与相同时间的实际连接及路由条件对照，不能把没有报错当作出口已验证。

## 编译与测试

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
