# TGEEK OpenWrt Panel

## 当前建议版本：1.9.92

1.9.92 修复 1.9.91 的 LuCI 模块加载错误（`tgeek.scheduler factory yields invalid constructor`）。此修正版基于稳定版 1.9.89，只调整 TGEEK Panel 页面内的采集调度模块。

| 平台 | 安装包 | 安装方式 |
|---|---|---|
| OpenWrt 24.10 | [luci-app-tgeek-panel_1.9.92-1_all.ipk](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.92/luci-app-tgeek-panel_1.9.92-1_all.ipk) | `opkg install luci-app-tgeek-panel_1.9.92-1_all.ipk` |
| OpenWrt 25.x | [luci-app-tgeek-panel-1.9.92-r1.apk](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.92/luci-app-tgeek-panel-1.9.92-r1.apk) | `apk add --allow-untrusted luci-app-tgeek-panel-1.9.92-r1.apk` |

### 安装、校验与回滚

- [1.9.92 完整安装说明](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.92/TGEEK-Panel-1.9.92-Install.md)
- [SHA256SUMS 校验文件](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.92/SHA256SUMS)
- 文档包含 OpenWrt 24/25 的在线安装命令及回滚到 1.9.89 的步骤。

> **注意：不要安装 1.9.91。** 该版本调度器模块返回类型不符合 LuCI 构造器要求，会导致面板页面报错；请升级到 1.9.92。

## 改动范围

- 页面内采集并发最多 2 项，并错开拓扑和监控采集启动时间。
- OAF API 与数据逻辑保持原样。
- 不修改 LuCI 顶部系统菜单、系统全局翻译或其他插件。
- 面板的中文界面资源仍随 Panel 提供；LuCI 全局 `zh-cn` 翻译接口的等待问题不由此版本处理。

## 已知采集范围

局域网终端累计流量依据 conntrack 可观测字节估算，受短连接、硬件流量卸载及路由重启影响，不作为计费数据。

[源码目录](source) · [Release 页面](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/tag/v1.9.92)
