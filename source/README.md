# TGEEK Panel 1.8.2 source

同一源码构建 OpenWrt 24/IPK 和 25/APK，目标 x86/64、ARM64。自动拓扑直接集成现有面板，不新增二级菜单；原出口匹配保持取消。标准只读 SNMPv2c 适配按能力检测，兮克/锐捷实机尚待验证。

- [完整安装、交换机接入、备份恢复、卸载回滚](../TGEEK-Panel-1.8.2-Install.md)
- [测试范围与限制](tests/TOPOLOGY-RESULTS.md)

## 构建

从当前目录运行（宿主机需 tar/gzip 等基础构建工具；APK 需 apk-tools v3 的 mkpkg 功能）：

```sh
sh build-ipk.sh
sh build.sh
```

脚本需要 root/fakeroot 所有权；非 root 时优先使用可用的 `unshare -Ur`，或 fakeroot，均不可用则报错。不会要求在路由器上构建。只读配置样板默认 `[]`，构建时确保 `/etc/tgeek-panel/switches.json` 为 0600；实际凭据不得纳入源码或发布包。

## 实现

- `root/usr/libexec/tgeek-panel-topology`：无参数 RPC 入口、缓存、防重入、总超时。
- `tgeek-topology-collect`：固定本机只读采集与最多 4 个可选交换机任务。
- `tgeek-topology-switches.lua` / `tgeek-topology-snmp`：私有认证、固定只读 OID、优先 bulkwalk 并兼容 walk。
- `root/usr/share/tgeek-panel/topology-model.lua`：本机关系与终端分组。
- `topology-snmp.lua`：数值 OID 解析、LLDP 身份关联与保守 FDB 归属。
- `root/www/luci-static/resources/tgeek/topology.js`：SVG 画布、搜索缩放、依据详情及独立刷新。

无远端交换机数据时不还原其内部布线。可达管理地址不等于物理直连，FDB ID 不等于 VLAN ID，端口编号不等于 ifIndex，OAF/代理记录不用于拼接假物理关系。

1.8.2 新增全屏查看、退出全屏和 Esc 返回，保持当前缩放与滚动位置。

同层节点过多时按画布宽度分成多行，减少横向跨度；换行只改变布局，不改变真实父子关系。

1.8.2 将接入网络主干与其他接口/待定位信息分区，默认收起虚拟接口；无 LLDP 时允许严格受限的 MAC/管理邻居交叉推断（虚线）。未读通目标明确标注，不强制关联所有终端。
