# TGEEK Panel 1.9.6：交换机高位桥端口与动态 MAC 关联修复

本版针对“交换机/VLAN 可读，但 dynamic_macs 为 0”的已复现解析问题修复。保留 1.9.5 的桌面预览、手机、全屏和本地运营商识别；不改 OpenWrt、原生 LuCI、主题、网络、路由、防火墙、DNS、代理、交换机或 AP 配置，不增加菜单。

## 本次修复与三类采集结果

交换机返回的动态学习端口可以是 `5004`、`5008`、`5009`、`5011` 等内部编号。旧解析器误以 2048 为最大值，即使同时收到 `learned(3)` 状态也会丢弃。现在按 [RFC 4188](https://www.rfc-editor.org/rfc/rfc4188.html) 的合法桥端口范围 `1..65535` 处理，并继续保留采集超时、字节、数量和图节点上限。

| 观测情况 | 处理方式 |
|---|---|
| 动态 MAC + 学习端口 + 有效状态 | 在关联唯一、符合上联排除条件时，归到对应交换机端口下游 |
| 缺少 bridgePort→ifIndex 映射 | 显示“桥端口 N（物理口未映射）”，不把 5009 猜成机箱口 9 |
| 仅静态 VLAN 配置或 Q-FDB 缺少 FDB ID | 不据此把所有终端归为 VLAN 1；保留有效普通 FDB 端口关联 |
| 没有生成有效交换机目标 | SNMP 尚未开始；排查本插件配置是否存在、是否为空、是否禁用或格式无效 |

在报告形态回放中，旧解析器丢弃的 8 条记录被修复版保留；这是使用虚构 MAC 的本地测试，并非已在用户交换机上重新采样。实际结果依赖交换机本轮数据，不能承诺全部终端都出现或直接插在该端口。

### Wi-Fi、Mesh 与 AC

FDB 能说明某个 MAC 从交换机端口下游被学习到，不能单独证明终端是 Wi-Fi 接入，更不能自动还原 Mesh 无线回程。确定所属 AP/节点需要当前 AP/AC 客户端关联记录；集中转发的 AC 环境需要从控制器读取关联，而非把数据出口当成服务 AP。现有 ASUS/Linksys 读取为实验性，锐捷/H3C 无线适配需按型号和接口能力另行完成。

### 没有有效认证目标时

默认 `switches.json` 为 `[]`；SNMP 管理表必须具备实际目标及有效只读认证。升级会保留现有配置，不会自动填入交换机地址、猜测团体名或扫描网络。不要将另一地点的配置盲目复制过来。

下面的检查只读取并生成临时认证文件，退出后清理；不打印团体名，不更改配置。在返回“未找到有效的交换机认证配置”的每台路由器上分别运行：

```sh
(
    umask 077
    work=$(mktemp -d /var/run/tgeek-topology/work.XXXXXX) || exit 1
    trap 'rm -rf "$work"' EXIT
    lua /usr/libexec/tgeek-topology-switches.lua "$work"
    if [ -s "$work/switch-0/snmp.conf" ]; then
        echo '已生成有效的只读交换机目标'
        cat "$work/switch-0/meta"
    elif [ -s "$work/switch-error" ]; then
        cat "$work/switch-error"
    elif [ -f /etc/tgeek-panel/switches.json ]; then
        echo '配置文件存在，但没有有效且启用的目标；请检查空列表或禁用项'
    else
        echo '交换机配置文件不存在'
    fi
)
```

目标设置与可选依赖见 [交换机接入说明](TGEEK-Panel-1.9.1-Install.md#switch)。认证信息只保存在本机，不需要发给他人。

## 普通桌面拓扑

普通桌面按拓扑外框实际宽度重新排布，选择合适终端列数，减少纵向排队。高度用于选择排布，不再为了把整张长图塞进高度而继续缩小，避免两侧大片空白。图过高或手动放大时在框内滚动。

普通桌面的像素画布脱离正常排版，由既有外框决定大小，避免图的像素宽度参与父容器固有尺寸计算。监控页原有 1440 CSS 像素上限及 dashboard/panel 样式保持，未重新设计整个页面。手机和全屏使用原排布策略、画布方式，保留 Esc、缩放、搜索、设备筛选和刷新滚动位置。

与报告截图相似的模拟结构中，1380×660 外框的图宽占用由约 55% 提高至约 98%，终端由三列排成五列。该数字仅为模拟数据结果，不代表已在用户真实主题/浏览器验证；实际加载前后宽度稳定性仍需实机核对。

## WAN 主状态与外网检测

云朵主状态与颜色现在表示本机 WAN 上联连接：

| 主状态 | 含义 |
|---|---|
| 上联已连接 / 绿色 | 本机报告上联设备已连接，并存在当前默认路由 |
| 部分上联已连接 / 黄色 | 同一图示汇总的多个上联设备只有部分连接 |
| 接口已连接 · 无默认路由 / 黄色 | 连接状态为 up，但本轮未读到默认路由 |
| 上联未连接 / 红色 | 本机报告这些上联接口未连接 |
| 上联状态未提供 / 灰色 | 缺少可用接口状态，不猜测 |

**“上联已连接”不等同于所有外网服务均可访问。** 外网 HTTPS 检测是否执行、成功、失败或过期，在节点详情单独显示。未点击“联网检测”不会再让已连接 WAN 的主状态变成灰色；检测服务失败也不把连接中的 WAN 直接标成离线。

原“联网检测”按钮继续保留：主动开启后检测指定 WAN/地址族 HTTPS 请求，展示服务所见的公网 IP 和可选 ASN 查询；默认不启动第三方探测，隐藏、折叠、暂停、关闭页面后停止发起新轮次。接口绑定、超时、缓存、限额、过期时间及代理/NAT 识别限制仍按 [1.9.4 说明](TGEEK-Panel-1.9.4-Install.md) 执行。

WAN 接口地址与探测得到的公网地址继续分开，私网/CGNAT 地址不会冒充公网地址。代理请求地址归属不会覆盖 WAN 接口本地地址库匹配。

## 默认本地运营商地址库

安装包内置 **中国电信、中国联通、中国移动的 IPv4/IPv6 CIDR 地址库**。默认本地查询，无需开启联网检测、访问境外查询服务、填写 API 或下载额外数据库组件。

- 数据源：[gaoyifan/china-operator-ip](https://github.com/gaoyifan/china-operator-ip)。
- 固定快照：[8edc5ebca9343574bcd754c3ada2ee0ecfd72f0b](https://github.com/gaoyifan/china-operator-ip/tree/8edc5ebca9343574bcd754c3ada2ee0ecfd72f0b)。
- 快照时间：2026-12-04 11:41（北京时间），共 **6,918 条前缀**。
- 原始六个列表、文件哈希、来源说明与 MIT 许可证随包放在 `/usr/share/tgeek-panel/isp/`；源码中可审阅 [元数据](source/root/usr/share/tgeek-panel/isp/metadata.json) 和 [许可](source/root/usr/share/tgeek-panel/isp/LICENSE)。

匹配依据为当前 WAN 的公网接口地址；IPv6 只有链路本地地址时，也可使用 netifd 明确报告属于该 WAN 的委派前缀。不会任意拿另一条 WAN 或 LAN 的地址来冒充该接口运营商。详情展示匹配地址/前缀、来源、库快照和匹配时间。

运营商匹配使用本机当前 WAN 地址在内置库中查询；详情显示命中前缀和数据来源，无需外网探测成功。公开安装说明不包含用户设备的实际地址。

这些列表依据观测 BGP 路径分类，属于**运营商地址库参考**，不等同于宽带合同供应商、每条连接实际出口或外网连通性证明。三家列表可能重叠，多归属会保留多个结果；未收录、私网和 CGNAT 不猜测。其他运营商可选联网查询 ASN，覆盖不作保证。

数据库为随本插件包发布的固定快照，**路由器不会每日自动联网更新它**。后续插件版本可更换快照；源码包含来源与哈希以便审阅。接口 IP 或委派前缀变化后重新匹配；本地缓存命中保留原匹配时间，库版本变化后缓存失效。数据缺失或不可读时退回未识别，不影响监控和网络。

## 下载、安装与升级

| 系统 | 安装包 |
|---|---|
| OpenWrt 24 / opkg | [luci-app-tgeek-panel_1.9.6-1_all.ipk](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel_1.9.6-1_all.ipk) |
| OpenWrt 25 / apk | [luci-app-tgeek-panel-1.9.6-r1.apk](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel-1.9.6-r1.apk) |

[SHA256](TGEEK-Panel-1.9.6-SHA256SUMS) · [源码](source) · [源码归档](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/TGEEK-Panel-1.9.6-Source.tar.gz) · [验证范围](source/tests/TOPOLOGY-RESULTS.md)

同源码 all/noarch，目标 OpenWrt 24/25 x86/64、ARM64；实际设备、固件依赖与主题仍需核对。可在 LuCI 软件包页面上传对应包，或使用下面的命令。原有交换机、AP、PVE 配置不需重填，不修改其他插件配置。

先备份本插件配置（含私密认证，请妥善保管）：

```sh
umask 077
tar -czf /tmp/tgeek-panel-settings.tar.gz -C /etc tgeek-panel
```

### OpenWrt 24 / opkg

```sh
set -eu
cd /tmp
curl -4 -fL --connect-timeout 10 --max-time 120 \
  -o luci-app-tgeek-panel_1.9.6-1_all.ipk \
  'https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel_1.9.6-1_all.ipk'
echo '40d7e62a309805102a147d30d94655491bf2fdab9ea92fd85041f44a03b37158  luci-app-tgeek-panel_1.9.6-1_all.ipk' | sha256sum -c -
opkg install ./luci-app-tgeek-panel_1.9.6-1_all.ipk
/etc/init.d/rpcd restart
```

### OpenWrt 25 / apk

```sh
set -eu
cd /tmp
curl -4 -fL --connect-timeout 10 --max-time 120 \
  -o luci-app-tgeek-panel-1.9.6-r1.apk \
  'https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel-1.9.6-r1.apk'
echo 'ca64609efb7c9819052d5ee6d9a2ac157c92b3f8fde6aeb05185c3b160ee3dd0  luci-app-tgeek-panel-1.9.6-r1.apk' | sha256sum -c -
apk add --allow-untrusted ./luci-app-tgeek-panel-1.9.6-r1.apk
/etc/init.d/rpcd restart
```


APK 沿用未签名发行方式，本次安装显式使用 `--allow-untrusted`，不改变全局签名策略。不强制覆盖其他包或忽略依赖。`rpcd restart` 仅加载本插件权限，可能需要重新登录，不重启网络。

升级后关闭旧面板标签页，重新登录并强制刷新。等待一轮约 30 秒的拓扑采样，以替换旧版缓存。核对：

```sh
cat /usr/share/tgeek-panel/version
```

应为 `1.9.6-r1`。WAN 已连接时，云朵应显示绿色“上联已连接”；地址库命中时直接显示运营商，详情可核对前缀。普通桌面预览按当前外框排布，高图可在框内滚动。

升级后可运行下列只读采样，核对 `dynamic_macs` 和各端口关联。没有返回动态记录的情况仍需按原始采集继续诊断。

```sh
/usr/libexec/tgeek-panel-topology > /tmp/tgeek-topology-check.json
jsonfilter -i /tmp/tgeek-topology-check.json \
  -e '@.counts' -e '@.nodes[*].info.port_diagnostics'
```

已有的交换机桥端口、动态 MAC/VLAN、共享下游推测和实验性 AP 读取继续保留，限制见 [1.9.4](TGEEK-Panel-1.9.4-Install.md) 与 [通用接入说明](TGEEK-Panel-1.9.1-Install.md#switch)。

## 系统升级恢复、卸载与回滚

`/etc/tgeek-panel/` 的现有配置与系统升级保留清单继续保留。固件升级可能移除额外软件包，清空配置升级也可能清除配置。升级前备份；升级后安装匹配新系统的包和可选工具，再恢复可信配置并核对 0600 权限。不要盲目用 `.apk-new` 覆盖自己的配置。不承诺固件升级后免重装。内置库随重装恢复，`/var/run/` 临时缓存重启后重建。

备份后按实际包管理器卸载：

```sh
opkg remove luci-app-tgeek-panel
apk del luci-app-tgeek-panel
```

卸载会移除整个 TGEEK 面板，修改过的配置可能保留。历史版本不删除。需要回滚时下载 [1.9.5 原包](TGEEK-Panel-1.9.5-Install.md)，执行对应命令：

```sh
# OpenWrt 24
opkg install --force-downgrade /tmp/luci-app-tgeek-panel_1.9.5-1_all.ipk
# OpenWrt 25
apk add --allow-untrusted /tmp/luci-app-tgeek-panel-1.9.5-r1.apk
/etc/init.d/rpcd restart
```

## 验证边界

本次通过实际 Lua 的报告结构回放、端口映射与图关联、编号边界、非法/静态数据排除、保守 VLAN 归属以及原有模型回归。数据处理程序/采集器以模拟 CLI 检查缺失依赖、采集失败与私密配置保护；双包验证完整载荷、root 所有权、0600 配置和隔离 APK 升级保留/卸载（依赖模拟、安装脚本禁用）。前端、其他采集和地址库与 1.9.5 逐文件一致。

未在用户的路由器、交换机、AP、浏览器或固件架构上安装验证；不把本地回放宣称为 OpenWrt 24/25 或 x86/ARM64 实机全部通过。详细结果见 [验证说明](source/tests/TOPOLOGY-RESULTS.md)。
