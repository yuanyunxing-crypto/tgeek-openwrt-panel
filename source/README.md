# TGEEK Panel 1.9.4 source

互联网节点自动展示对应 WAN、实际设备、IPv4/IPv6 接口地址及路由状态。“联网检测”默认关闭；在现有拓扑工具栏开启后绑定接口和地址族发起 HTTPS 请求，展示检测公网地址、连通状态、ASN/地址归属和原始检测时间。不增加菜单，不改网络、代理或交换机配置。

SNMP 超时保留已返回的有效行；缺失 bridgePort→ifIndex 时重读固定映射列。映射仍缺失时使用单独命名的逻辑桥端口关联动态 MAC/VLAN，不冒充物理口号。无 VLAN 也能关联；多个 MAC 共用已知接口/端口时仅显示匿名共享二层下游推测，不能认定品牌、型号或级联层数。

保留 1.9.3 桌面样式、手机、全屏与刷新滚动行为；修复图示互联网节点在刷新后丢失选中详情的问题。

[安装与恢复](../TGEEK-Panel-1.9.4-Install.md) · [验证范围](tests/TOPOLOGY-RESULTS.md)

```sh
sh build-ipk.sh
sh build.sh  # 宿主需要 apk-tools v3 / mkpkg
```

同源码 OpenWrt 24/IPK、25/APK（all/noarch，目标 x86/64、ARM64，实机待验证）。配置为 0600；不要把真实凭据放入源码或包。联网检测无需新增服务或密钥；curl 和有效 CA 证书是 HTTPS 检测条件，缺失时降级。
