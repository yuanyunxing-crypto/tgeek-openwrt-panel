# TGEEK Panel 1.9.2 source

1.9.2 以 1.9.1 为基础，只恢复桌面监控页 1440px 居中上限与原分栏，去掉宽屏四列/图表横铺。

**拓扑渲染、全屏、手机模式、采集器和配置保留 1.9.1。** 不再重排整套界面，不改网络或其他插件，不增加菜单。

[安装、备份与回滚](../TGEEK-Panel-1.9.2-Install.md) · [验证范围](tests/TOPOLOGY-RESULTS.md)

```sh
sh build-ipk.sh
sh build.sh  # 宿主需要 apk-tools v3 / mkpkg
```

同一源码构建 OpenWrt 24 IPK、25 APK（all/noarch），目标 x86/64、ARM64，实机待验证。构建脚本强制本插件私有配置为 0600。不要把真实认证信息放进源码或发行包。
