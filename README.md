# TGEEK Panel 1.9.102

同一源码版本目标覆盖 OpenWrt 24.10（IPK）和 OpenWrt 25（APK）。GitHub Release 工作流会同时构建并发布两种包。

主要调整：
- 首轮流量/设备采集缺报时立即启动后台扫描，页面最多以 1/2/3 秒间隔补读 30 秒；扫描仍使用并发锁与超时限制。
- PVE 模式读取 OpenWrt 来宾系统自身的 `/proc/meminfo`，不依赖宿主导出器；新版脚本路径独立，日常可保持浏览器缓存开启。
- 首次采集期间，温度读取命令单独限制 2 秒；无有效快照时采集失败 5 秒后即可重试，避免失败后空等 30 秒。
- 首屏 pending 检查改为 1、2、3 秒递增，快照生成后立即自动填充温度、WAN 和设备数据；正常快照周期仍为 30 秒。
- 移除安装时清空全部 LuCI 路由索引缓存的操作，避免升级后触发全量菜单重扫；LuCI 会按菜单和控制器文件变化自行生成新索引。
- 修复拓扑模块 SyntaxError：仓库中的 1.9.98/1.9.99 版本化脚本实际是 90,058 字节非文本响应；新增独立的 1.9.102 拓扑、交换机和无线脚本，基于正常通用源码构建，并由 CI 执行 JavaScript 语法检查。

- 首屏外壳先显示；数据采集在后台继续，最近 90 秒有效数据在刷新期间保留。
- LuCI 入口、面板、拓扑、交换机和无线模块统一使用新的 1.9.102 版本化路径，避免继续读取设备上损坏的旧拓扑文件。
- 网卡计数每 2 秒独立读取，只更新网络区；CPU 使用率保持 15 秒采样，CPU/磁盘温度放入 30 秒快照。
- Nikki 和 OAF 并行、独立采集，不因一次能力探测误判而停止后续 API 请求。临时失败按 3、6、12 秒递增重试，最长间隔 30 秒。
- Nikki 错误显示安全的状态类别；不把令牌放入浏览器或日志。接口列表继续从本机网络状态读取。
- OAF 改为从路由器本机只读调用 `fwx.common` ubus，绕过 1.9.97 在 OpenWrt 24 上遇到的 LuCI API 路由 404；旧版 OAF 自动回退 `appfilter.dev_list`。
- 安装时恢复原生 LuCI 翻译控制器，避免旧补丁再次触发 `zh-cn` 500。

| 内容 | 说明 |
|---|---|
| OpenWrt 24.10 | [下载 1.9.102 IPK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.102/luci-app-tgeek-panel_1.9.102-1_all.ipk) |
| OpenWrt 25 | [下载 1.9.102 APK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.102/luci-app-tgeek-panel-1.9.102-r1.apk) |
| 安装说明 | [TGEEK-Panel-1.9.102-Install.md](TGEEK-Panel-1.9.102-Install.md) |
| PVE 安装总览 | [Panel 与 PVE 采集器安装流程](TGEEK-PVE-Install.md) |
| PVE Exporter | [TGEEK PVE Exporter 1.4.2](TGEEK-PVE-1.4.2-Install.md) |
| 无线识别 | [无线识别说明](TGEEK-WiFi-Identification-Plan.md) |
