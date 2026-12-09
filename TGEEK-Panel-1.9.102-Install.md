# TGEEK Panel 1.9.102 · OpenWrt 24.10 安装说明

此版本同时提供 OpenWrt 24.10 的 IPK 和 OpenWrt 25 的 APK，两个包使用相同 1.9.102 源码。请按设备包管理器选择安装包。

## 本版调整

- 浏览器缓存开启时仍从 LuCI ubus 动态读取面板数据；数据读取本身不依赖 CSS/JS 的浏览器缓存。面板、拓扑、交换机、无线模块均使用全新的 1.9.102 路径，避免浏览器继续复用旧版脚本。
- 首次流量/设备采样没有报告时立即启动后台采集；页面以 1/2/3 秒短间隔检查缓存报告，最多持续 30 秒，报告生成后自动显示。后台扫描仍使用现有限时和并发锁，不会在每次检查时重复扫描。
- 普通传感器快照增加本机 `/proc/meminfo` 的内存占用；PVE 模式以 OpenWrt 虚拟机本身的内存为准，不使用宿主机内存占用。PVE 面板出现后约 1 秒开始更新本机内存，即使 PVE 导出器暂时失败也保留该字段。

- 首次采集期间，温度读取命令单独限制 2 秒；无有效快照时采集失败 5 秒后即可重试，避免失败后空等 30 秒。
- 首屏 pending 检查改为 1、2、3 秒递增，快照生成后立即自动填充温度、WAN 和设备数据；正常快照周期仍为 30 秒。
- 安装升级不再删除 LuCI 全局路由索引缓存，避免不必要的全量路由扫描。LuCI 按菜单/控制器文件变化自动更新索引。
- 新增 topology_1_9_102.js、switches_1_9_102.js 和 wireless_1_9_102.js，均由正常通用模块复制并通过语法检查；不再加载仓库中损坏的 1.9.98/1.9.99 文件。

- 主页面先显示，再开始读取数据。首次快照待生成、快照过期或 RPC 暂时失败时，页面自动重读并继续展示最后一份有效数据。
- LuCI 入口、面板、Nikki 及配套模块使用 1.9.102 版本化路径；拓扑、交换机和无线模块全部使用全新 1.9.102 路径，避开设备上已损坏的旧静态文件。
- 网卡计数通过独立的快速采样更新，不依赖整块面板的 15 秒刷新。
- CPU 使用率保持 15 秒采样；CPU 和磁盘温度随 30 秒快照更新，避免温度和 SMART 读数重复混入 CPU 高频采样。
- Nikki、OAF 和能力探测并行采集，不因单次能力探测误判而停止后续 API 请求。临时失败使用 3、6、12 秒递增重试，最长间隔 30 秒；最近 90 秒有效数据可暂留。
- Nikki API 显示安全的错误类别（如拒绝连接、超时、401/403、404 或响应过大），不输出令牌。网络接口列表独立从路由本机读取。
- 修复 1.9.97 在 OpenWrt 24 上 OAF 页面 API 返回 404：新版不再依赖 `admin/services/oaf/api/...` LuCI 路由，而是从路由本机只读调用 `fwx.common` ubus；兼容 OAF 6 时回退 `appfilter.dev_list`。OAF 数据采集与 Nikki 独立运行，接口错误不会阻塞另一个来源。
- 安装时移除导致 `zh-cn` HTTP 500 的旧 LuCI 翻译控制器补丁。

## 在线安装（GitHub Release v1.9.102）

以下命令会从 GitHub 下载对应安装包和 `SHA256SUMS`，校验通过后再安装。请在路由器 SSH 中按系统版本执行。

### OpenWrt 24.10（IPK）

```sh
cd /tmp
base='https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.102'
pkg='luci-app-tgeek-panel_1.9.102-1_all.ipk'
curl -fL --retry 3 --connect-timeout 10 --max-time 180 -o "$pkg" "$base/$pkg"
curl -fL --retry 3 --connect-timeout 10 --max-time 60 -o SHA256SUMS "$base/SHA256SUMS"
grep -F "  $pkg" SHA256SUMS | sha256sum -c -
opkg install "/tmp/$pkg"
/etc/init.d/rpcd restart
cat /usr/share/tgeek-panel/version
```

### OpenWrt 25（APK）

```sh
cd /tmp
base='https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.102'
pkg='luci-app-tgeek-panel-1.9.102-r1.apk'
curl -fL --retry 3 --connect-timeout 10 --max-time 180 -o "$pkg" "$base/$pkg"
curl -fL --retry 3 --connect-timeout 10 --max-time 60 -o SHA256SUMS "$base/SHA256SUMS"
grep -F "  $pkg" SHA256SUMS | sha256sum -c -
apk add --allow-untrusted "/tmp/$pkg"
/etc/init.d/rpcd restart
cat /usr/share/tgeek-panel/version
```

版本应显示 `1.9.102`。安装会保留现有面板配置。安装后关闭旧 LuCI 标签页并重新登录；若仍加载旧版脚本，再对 LuCI 页面强制刷新。

如果已经把包上传到 `/tmp`，可跳过 `curl` 和校验步骤，直接执行相应的 `opkg install` 或 `apk add` 命令。

## 预期表现

- 日常使用可以保持浏览器缓存开启。缓存继续服务静态 CSS/JS；面板数值通过 ubus RPC 读取，不读取浏览器内存中的旧数值。若看到仍在请求旧版本化脚本，检查版本文件是否显示 `1.9.102` 并关闭旧 LuCI 标签页重新进入。

页面导航不等面板采集完成。网卡和 CPU 数据会先显示最近一次有效值；没有缓存时会显示采集中，采集完成后自动替换。CPU 温度仍显示实际传感器读数，不做人为平滑；若温度仍快速波动，可再对照 CPU 负载和传感器原始值判断是否为真实热变化。

1.9.97 用户若看到 OAF API 404，可升级到本版。1.9.102 尚未部署到你的路由器；安装命令需要在对应路由器上执行。
