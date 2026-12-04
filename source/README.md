# TGEEK Panel 1.9.6 source

修复交换机动态 MAC 转发表中合法高位桥端口编号被丢弃的问题。桥端口按 RFC 4188 的 1..65535 范围接收，兼容报告中的 5004、5008、5009、5011；采集字节、进程超时、节点和端口数量上限保持原样。

只有明确的 bridgePort→ifIndex 映射才能显示对应接口；缺少映射时保留“桥端口 N（物理口未映射）”。不会把 5009 当作机箱口 9，也不会根据静态 VLAN 1 或缺少 FDB ID 的 Q-BRIDGE 响应虚构终端 VLAN。转发表提供端口下游依据，Wi-Fi/AP/Mesh 归属仍需当前关联记录。

保留 1.9.5 桌面拓扑、手机/全屏、默认本地 IPv4/IPv6 运营商识别、设备筛选、刷新滚动以及原有采集功能。前端文件和采集命令保持原样；只读采集，不改网络、主题、原生 LuCI、交换机、AP 或其他插件配置，不增加菜单。

[安装、使用与恢复](../TGEEK-Panel-1.9.6-Install.md) · [验证范围](tests/TOPOLOGY-RESULTS.md) · [地址库来源与许可](root/usr/share/tgeek-panel/isp/README.md)

```sh
sh build-ipk.sh
sh build.sh  # apk-tools v3 / mkpkg
```

同源码 OpenWrt 24/IPK、25/APK，all/noarch，目标 x86/64 与 ARM64（实际设备待验证）。已有配置通过包管理器保留。交换机 SNMP 需要本地有效的只读目标和认证信息，默认空配置不能自动读取管理表；真实凭据不得放入源码或安装包。
