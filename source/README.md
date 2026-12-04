# TGEEK Panel 1.8.3 source

同一源码构建 OpenWrt 24/IPK、25/APK（all/noarch，目标 x86/64 与 ARM64，实机待验证）。

[安装、交换机配置、备份恢复与回滚](../TGEEK-Panel-1.8.3-Install.md) · [测试范围](tests/TOPOLOGY-RESULTS.md)

默认逻辑接入图：LAN、WAN、Docker、Nikki/本机隧道在软路由下同级。Docker 网络/端点在 Docker 下，WAN 连接上联示意。可切换原始采集关系；逻辑示意不改变原始证据、不宣称物理布线。

- topology-model.lua：本机接口、邻居、租约、hostapd/已有 LLDP。
- topology-snmp.lua：只读交换机、VLAN/PVID/FDB/LLDP、管理 IP 绑定接口，严格区分 bridge-port/ifIndex/FDB-ID/VLAN-ID。
- topology-networks.lua：当前 main 默认路由候选、本机 Docker 网络驱动/接入关系；不读取容器环境，不判定无连接证据的实际 WAN。
- topology.js：默认同级逻辑分支、采集关系切换、管理 IP、全屏与位置保持。

仅修改 TGEEK 自身文件，不改网络、交换机、其他插件配置，不恢复已取消的 Egress 出口匹配。可选数据缺失时降级，不猜 VLAN 用途或专用管理物理口。

构建需宿主 tar/gzip 等；APK 需 apk-tools v3/mkpkg。非 root 优先 unshare -Ur 或 fakeroot。脚本确保私有配置为 0600，不要把实际凭据打进包。

```sh
sh build-ipk.sh
sh build.sh
```
