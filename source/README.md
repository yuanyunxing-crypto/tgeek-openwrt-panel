# TGEEK Panel 1.9.8 source

面板采用 LuCI cgi-io 读取较大的拓扑输出，并保留 RPC 回退；错误信息区分返回格式/采集失败，避免统一显示无法读取。物理口承载多个逻辑网络时，两种视图都保留物理口、VLAN、每条 WAN 与互联网节点，不合并掉独立线路。

本版修正 PVE 当前配置与 PENDING/快照混读、网卡型号枚举遗漏和系统时钟偏差，增加页面诊断。新增标准 LLDP 已启用角色与 FDB 下游层级；仅当前 AP 关联表能确认无线，未新增锐捷/H3C 私有 AC 适配。

PVE 当前网络映射：复用已有 TGEEK PVE 接入设置，从 exporter 1.4.1 获取脱敏网桥、物理口、QEMU/LXC 网卡与 VLAN。用唯一 MAC 或 VM UUID 匹配同机身份；UUID 不进入图节点/前端。虚拟 PCI 网卡不当作宿主物理网口，配置过期/冲突/超过预算时保留基础拓扑。直通口没有宿主桥证据时不虚构 vmbr，复杂 OVS/SDN/SR-IOV 映射仍有边界。

只有同 LAN 的终端可临时归到唯一可匹配的已发现交换机下，标明端口待定位；真实 FDB、AP 或 PVE 归属优先，多个交换机候选不任意挑选。现有已定位分支保持动态证据，不固化 IP、名称、端口或 VLAN 编号。保留桌面/手机/全屏、筛选及滚动。

[面板安装、升级与回滚](../TGEEK-Panel-1.9.8-Install.md) · [PVE 宿主采集器](../TGEEK-PVE-1.4.1-Install.md) · [测试范围](tests/TOPOLOGY-RESULTS.md)

```sh
sh build-ipk.sh
sh build.sh  # apk-tools v3
```

OpenWrt 24/IPK、25/APK，共用 all/noarch 源码，目标 x86/64、ARM64。PVE 网络需要单独升级 TGEEK 宿主采集器；裸机无需安装 PVE 组件。只改 TGEEK 文件，不改原版 LuCI、主题、网络、虚拟机、交换机或其他插件配置。
