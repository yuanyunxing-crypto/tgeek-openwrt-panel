# TGEEK Panel 1.9.1 source

同一源码生成 OpenWrt 24 的 IPK 和 25 的 APK（all/noarch，目标 x86/64、ARM64，实机待验证）。

[安装、备份和回滚](../TGEEK-Panel-1.9.1-Install.md) · [验证范围](tests/TOPOLOGY-RESULTS.md)

- 移除监控页最外层 1440px 宽度上限；宽屏按可用空间平铺硬件与应用卡片。普通与全屏拓扑均先适应宽度，再自然排列高度；手动缩放、画布位置、设备筛选及原有内外刷新保持。
- 以 netifd、内核所有表的默认路由、设备下层和 sysfs 网卡证据识别接口；不写死 eth0/eth1、接口名或表编号。不提供每条连接实际 WAN 识别。
- 逻辑图中 LAN、WAN、Docker 和已采集隧道同级。明确的本机接口归属为实线。物理接口图按实际设备网卡展开，虚拟机网卡不冒充宿主物理口。
- 唯一 MAC/VLAN/FDB-ID/bridgePort/ifIndex 对应时，把终端放入实际 VLAN 和端口。共享交换机只显示一个机箱；WAN VLAN 切片可显示在 WAN 下，保留所属交换机说明。
- 未定位但唯一匹配 LAN 前缀的终端归总到 LAN；其他未定位设备默认收起。收起无终端关联的交换机端口。终端图标按名称提示推测，详情标明依据。
- 接口计数差值显示接口活动，不用流量大小推断终端布线或连接出口。
- 可选本机 Linksys JNAP / ASUS AiMesh 只读适配；需提供认证，不保证具体固件支持。没有当前唯一关联时保持 LAN 汇总；不探测账号、不用历史名单假装在线关联。
- 运营商地址归属查询默认关闭；主动启用后只查询 WAN 已分配的公网地址，不做公网 IP 探测，不把私网/CGNAT 当公网。结果为 RIPEstat ASN 归属参考。

只修改 TGEEK 自身文件及配置，不修改 OpenWrt、原生 LuCI、主题、其他插件、网络或交换机配置，不增加二级菜单，不恢复已取消的 Egress。

```sh
sh build-ipk.sh
sh build.sh  # 宿主需 apk-tools v3 / mkpkg
```

非 root 可使用 unshare -Ur 或 fakeroot。构建脚本强制私有配置 0600。不要把真实 SNMP、AP 密码、Token 放入源码或发行包。Node/Python/dkjson 仅用于测试，运行时使用 Lua 5.1/luci.jsonc 和 LuCI JS。
