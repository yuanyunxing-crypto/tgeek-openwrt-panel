# TGEEK Panel 1.9.98

同一源码版本覆盖 OpenWrt 24.10（IPK）和 OpenWrt 25（APK）；GitHub Release 工作流会同时构建两种包。

主要调整：

- 首屏外壳先显示；数据采集在后台继续，最近 90 秒有效数据在刷新期间保留。
- LuCI 入口和面板内部 JS 使用 1.9.98 版本化路径，避免升级后继续命中旧版脚本。
- 网卡计数每 2 秒独立读取，只更新网络区；CPU 使用率保持 15 秒采样，CPU/磁盘温度放入 30 秒快照。
- Nikki 和 OAF 并行、独立采集，不因一次能力探测误判而停止后续 API 请求。临时失败按 3、6、12 秒递增重试，最长间隔 30 秒。
- Nikki 错误显示安全的状态类别；不把令牌放入浏览器或日志。接口列表继续从本机网络状态读取。
- OAF 改为从路由器本机只读调用 `fwx.common` ubus，绕过 1.9.97 在 OpenWrt 24 上遇到的 LuCI API 路由 404；旧版 OAF 自动回退 `appfilter.dev_list`。
- 安装时恢复原生 LuCI 翻译控制器，避免旧补丁再次触发 `zh-cn` 500。

| 内容 | 说明 |
|---|---|
| OpenWrt 24.10 | [下载 1.9.98 IPK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.98/luci-app-tgeek-panel_1.9.98-1_all.ipk) |
| OpenWrt 25 | [下载 1.9.98 APK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.98/luci-app-tgeek-panel-1.9.98-r1.apk) |
| 安装说明 | [TGEEK-Panel-1.9.98-Install.md](TGEEK-Panel-1.9.98-Install.md) |
| PVE 安装总览 | [Panel 与 PVE 采集器安装流程](TGEEK-PVE-Install.md) |
| PVE Exporter | [TGEEK PVE Exporter 1.4.2](TGEEK-PVE-1.4.2-Install.md) |
| 无线识别 | [无线识别说明](TGEEK-WiFi-Identification-Plan.md) |
