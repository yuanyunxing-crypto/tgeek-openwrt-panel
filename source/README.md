# TGEEK Panel 1.9.3 source

桌面监控页恢复 1.8.3 的完整样式规则。较新版本的尺寸隔离和响应规则仅在手机宽度条件下保留，避免桌面自动宽度宿主把页面挤成竖条。

普通桌面拓扑是当前全屏画法的缩小预览，适配画布宽高；手机和全屏继续使用原来的布局/缩放分支。采集器、配置和原监控功能不变。

[安装与恢复](../TGEEK-Panel-1.9.3-Install.md) · [验证范围](tests/TOPOLOGY-RESULTS.md)

```sh
sh build-ipk.sh
sh build.sh  # 宿主需要 apk-tools v3 / mkpkg
```

同源码构建 OpenWrt 24/IPK、25/APK（all/noarch，目标 x86/64、ARM64，实机待验证）。私有配置构建权限为 0600；不要将真实凭据放入源码或包。
