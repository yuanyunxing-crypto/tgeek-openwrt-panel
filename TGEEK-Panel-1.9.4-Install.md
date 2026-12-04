# TGEEK Panel 1.9.4：互联网检测与交换机下游识别

保留 1.9.3 桌面监控布局、手机和全屏。不增加菜单，不改 OpenWrt/原生 LuCI/主题、网络、路由、防火墙、DNS、Nikki/Mihomo、交换机或 AP 设置。

## 互联网状态、WAN 地址与归属

互联网云朵自动显示对应 WAN 及接口地址。点击节点可看 IPv4/IPv6、逻辑接口名、实际设备、接口状态和当前默认路由。这些本机资料不需访问第三方。

在拓扑原工具栏点击 **“联网检测”** 后，本页每分钟按发现的 WAN/地址族绑定 HTTPS 请求，并查询地址 ASN/归属。按钮变成“停止联网检测”。停止、页面隐藏、折叠、暂停或关闭后，该页面不再启动新检测；已发起请求仍受短超时限制。不增加常驻任务，不自动改写配置。此前手动启用的 `operator_lookup` 选项继续按原方式工作。

| 显示 | 含义 |
|---|---|
| 已连通 / 绿点 | 此次指定接口、地址族 HTTPS 检测成功，证书与本机源地址检查通过 |
| 部分已连通 / 黄点 | IPv4/IPv6 或多个上联中仅部分取得成功结果 |
| 检测未成功 / 黄点 | 可能是目标、DNS、TLS、接口绑定或线路问题，不能直接认定整条线路断网 |
| 接口未连接 | 本机接口状态报告未连接 |
| 未检测互联网 / 灰点 | 只有接口/路由资料，没有有效联网检测 |
| 检测已过期 / 灰点 | 上次结果超过 120 秒；详情保留原时间，旧 IP 标为“上次检测公网地址” |

**WAN 接口地址与检测公网地址分开显示。** `10.x`、`100.64/10`、`192.168.x` 等接口地址不会冒充公网地址。公网地址来自 HTTPS 服务看到的本次请求。IPv4/IPv6 分开检测；IPv6 PPP 只有链路本地地址时，可使用本机已分配的全局地址作为请求源，仍绑定对应 WAN，详情会解释。

归属展示 RIPEstat 返回的网络持有者和 ASN，属于地址归属参考，不等于宽带合同运营商。查不到不猜测。透明代理、VPN 或上级 NAT 可能改变检测服务所见 IP；不据此宣称每台终端或每条连接均走该出口。

检测使用固定 Cloudflare trace，失败时尝试 ipify；地址归属使用 RIPEstat。默认不启动这些外部请求，需用户在页面开启。禁用 curl 环境代理，校验证书，不接收任意目标输入；接口绑定失败不回退成其他 WAN。缺少 curl、HTTPS 或有效 CA 时降级，可从匹配固件的软件源安装 `ca-bundle` 等证书包。

每轮最多主动检测四个 WAN/地址族组合，未检测路径后续优先；发现列表不限于四个。保留 60 秒检测缓存、最多一天的地址归属缓存、失败退避、时间预算和防重入。接口地址/默认路由变化后，旧绑定结果失效。缓存命中或排队不会更新实际检测时间。

## VLAN、桥端口与无管理交换机

| 可读证据 | 处理 |
|---|---|
| bridgePort→ifIndex 与接口名称齐全 | 按交换机报告显示接口，不把桥端口号等同于物理口号 |
| 映射缺失或遍历超时 | 仅重试固定映射列；保留已返回有效行并标记部分数据 |
| 映射仍缺失，但有动态 MAC 表 | 使用“桥端口 N（物理口未映射）”，继续把对应终端归到交换机桥端口下 |
| Q-FDB ID→VID 当前映射齐全 | 将对应 MAC 的桥端口关联到相应 VLAN，不假设 FDB ID 等于 VLAN ID |
| 只有 VLAN 1 静态成员/PVID | 展示配置，不能据此认定全部同网段终端的实时 VLAN |
| 没配置 VLAN，但有 BRIDGE 动态 MAC 表 | 仍可关联交换机端口下游，不依赖 VLAN 功能 |
| 同一已知物理接口/桥端口有多个终端 MAC | 显示交换机图标的“共享下游 · 交换机/AP待辨”，虚线表示推测，也可能是 AP 或虚拟化环境 |
| 只有租约/ARP、缺少唯一接口或下游证据 | 保留 LAN 归组，无法还原无管理交换机的型号、层数或完整布线 |

继续使用已配置的只读 SNMP 及现有 LLDP，不扫描管理网段、不猜团体名、不改交换机。交换机详情增加映射数量与动态 MAC 数诊断。原始 MIB 缺失时，软件不能强行补出物理口。

锐捷的拓扑也可能利用转发表等信息推算设备关系：[官方 SNC 拓扑原理](https://www.ruijie.com.cn/fw/wt/18234/)。部分无管理设备还支持扫码或手动补充：[官方示例](https://reyee.ruijie.com/en-global/support/documents/slide_rg-es106f-p-switch-hardware-installation-and-reference-guide/)。本项目继续按全自动、不手动维护层级实现，不把匿名推测冒充型号识别。

## 下载与升级

| 系统 | 安装包 |
|---|---|
| OpenWrt 24 / opkg | [luci-app-tgeek-panel_1.9.4-1_all.ipk](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel_1.9.4-1_all.ipk) |
| OpenWrt 25 / apk | [luci-app-tgeek-panel-1.9.4-r1.apk](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel-1.9.4-r1.apk) |

[SHA256](TGEEK-Panel-1.9.4-SHA256SUMS) · [源码](source) · [源码归档](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/TGEEK-Panel-1.9.4-Source.tar.gz) · [验证范围](source/tests/TOPOLOGY-RESULTS.md)

同源码 all/noarch，目标 OpenWrt 24/25 x86/64、ARM64；实际设备、固件依赖和主题显示仍需核对。可在 LuCI 上传对应包，或用下面的命令。

先备份自己的配置（含私密认证，请妥善保管）：

```sh
umask 077
tar -czf /tmp/tgeek-panel-settings.tar.gz -C /etc tgeek-panel
```

### OpenWrt 24 / opkg

```sh
set -eu
cd /tmp
curl -4 -fL --connect-timeout 10 --max-time 120 \
  -o luci-app-tgeek-panel_1.9.4-1_all.ipk \
  'https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel_1.9.4-1_all.ipk'
echo '53586e704ef9bdbaf480eeb7f044b20836f3545fcea1a656c1f31ff445f985b1  luci-app-tgeek-panel_1.9.4-1_all.ipk' | sha256sum -c -
opkg install ./luci-app-tgeek-panel_1.9.4-1_all.ipk
/etc/init.d/rpcd restart
```

### OpenWrt 25 / apk

```sh
set -eu
cd /tmp
curl -4 -fL --connect-timeout 10 --max-time 120 \
  -o luci-app-tgeek-panel-1.9.4-r1.apk \
  'https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel-1.9.4-r1.apk'
echo '6baacfea9f5069370f3ee7133a8359d6d8d6d43ae6a956deb507dea1ded05ad9  luci-app-tgeek-panel-1.9.4-r1.apk' | sha256sum -c -
apk add --allow-untrusted ./luci-app-tgeek-panel-1.9.4-r1.apk
/etc/init.d/rpcd restart
```


APK 沿用未签名方式，本次安装使用 `--allow-untrusted`，不修改全局签名策略。不强制覆盖其他包或忽略依赖。`rpcd restart` 仅加载插件权限，可能需要重新登录，不重启网络。

安装后关闭旧标签页，重新登录并强制刷新，核对：

```sh
cat /usr/share/tgeek-panel/version
```

应为 `1.9.4-r1`。点击互联网看接口信息，开启“联网检测”看测试结果；点击交换机看端口诊断。只读 SNMP/AP 接入参考 [通用说明](TGEEK-Panel-1.9.1-Install.md#switch)，认证与 PVE 设置不需重新填写。

## 升级恢复、卸载与回滚

现有 `/etc/tgeek-panel/` 配置及系统升级保留清单继续保留。但固件升级可能移除额外软件包，清空配置升级也可能清除配置。升级前备份；升级后安装匹配系统的包与可选工具，再恢复可信配置并核对 0600 权限。不要盲目用 `.apk-new` 覆盖自己的配置。不承诺固件升级后免重装。临时检测结果位于 `/var/run/`，重启后重新检测。

先备份后按包管理器卸载：

```sh
opkg remove luci-app-tgeek-panel
apk del luci-app-tgeek-panel
```

卸载移除整个 TGEEK 面板；修改过的配置可能保留。历史版本不删除，需要回滚时下载 [1.9.3 原包](TGEEK-Panel-1.9.3-Install.md)，执行对应命令：

```sh
# OpenWrt 24
opkg install --force-downgrade /tmp/luci-app-tgeek-panel_1.9.3-1_all.ipk
# OpenWrt 25
apk add --allow-untrusted /tmp/luci-app-tgeek-panel-1.9.3-r1.apk
/etc/init.d/rpcd restart
```

## 验证与资料

已做前端模拟、实际 Lua 配合假 HTTPS/SNMP 客户端，以及隔离 IPK/APK 载荷/权限/配置保留检查。没有连接真实路由器、交换机或线路，不宣称所有机型、固件、主题与运营商均已验证。[详细测试范围](source/tests/TOPOLOGY-RESULTS.md)。

- [curl 接口绑定](https://curl.se/docs/manpage.html#--interface)
- [Cloudflare trace](https://developers.cloudflare.com/fundamentals/reference/cdn-cgi-endpoint/)
- [ipify API](https://www.ipify.org/)
- [RIPEstat Network Info](https://stat.ripe.net/docs/data-api/api-endpoints/network-info) 与 [AS Overview](https://stat.ripe.net/docs/data-api/api-endpoints/as-overview)
