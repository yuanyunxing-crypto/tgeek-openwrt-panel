# TGEEK Panel 1.9.5 source

普通桌面拓扑按实际外框宽度排布，增加合适的终端列数，以高度作为排布参考而非缩放限制。高图在框内滚动；像素画布仅在普通桌面脱离正常流，避免参与父容器固有宽度计算。手机与全屏保留原排布，监控页 dashboard/panel 样式保持 1.9.3/1.9.4 原样。

互联网节点主状态表示本机 WAN 上联连接，外网 HTTPS 检测独立展示，不把未开启检测当作 WAN 离线。默认读取随包内置的电信、联通、移动 IPv4/IPv6 地址库，按 WAN 接口公网地址或明确的 WAN 委派 IPv6 前缀匹配；归属标为参考，不需联网探测。原可选 HTTPS/ASN 检测继续保留。私网、未收录或多归属均不强猜，代理检测地址归属不覆盖本机 WAN 的地址库结果。

[安装、使用与恢复](../TGEEK-Panel-1.9.5-Install.md) · [验证范围](tests/TOPOLOGY-RESULTS.md) · [地址库来源、版本与 MIT 许可](root/usr/share/tgeek-panel/isp/README.md)

```sh
sh build-ipk.sh
sh build.sh  # apk-tools v3 / mkpkg
```

同源码 OpenWrt 24/IPK 与 25/APK，all/noarch，目标 x86/64、ARM64（实机待验证）。不改网络、主题、原生 LuCI、交换机、代理配置；不增加菜单。保留设备筛选、刷新滚动及已有采集。配置权限为 0600，不要将真实凭据放入源码或安装包。
