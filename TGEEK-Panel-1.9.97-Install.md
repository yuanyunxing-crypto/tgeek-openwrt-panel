# TGEEK Panel 1.9.97 · OpenWrt 24.10 安装说明

> **升级提示：** 1.9.97 在部分 OpenWrt 24 环境中访问 OAF LuCI API 返回 HTTP 404。请改用 [1.9.98 安装包与说明](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/blob/main/TGEEK-Panel-1.9.98-Install.md)；1.9.98 改为本机只读 ubus 调用，并兼容 OAF 6。

此版本同时提供 OpenWrt 24.10 的 IPK 和 OpenWrt 25 的 APK，两个包使用相同 1.9.97 源码。请按设备包管理器选择安装包。

## 本版调整

- 主页面先显示，再开始读取数据。首次快照待生成、快照过期或 RPC 暂时失败时，页面自动重读并继续展示最后一份有效数据。
- LuCI 入口、面板、拓扑、Nikki、交换机和无线识别脚本使用 1.9.97 版本化路径，避免浏览器缓存命中旧版同名脚本。
- 网卡计数通过独立的快速采样更新，不依赖整块面板的 15 秒刷新。
- CPU 使用率保持 15 秒采样；CPU 和磁盘温度随 30 秒快照更新，避免温度和 SMART 读数重复混入 CPU 高频采样。
- Nikki、OAF 和能力探测并行采集，不因单次能力探测误判而停止后续 API 请求。临时失败使用 3、6、12 秒递增重试，最长间隔 30 秒；最近 90 秒有效数据可暂留。
- Nikki API 显示安全的错误类别（如拒绝连接、超时、401/403、404 或响应过大），不输出令牌。网络接口列表独立从路由本机读取。
- OAF 请求明确禁用 HTTP 缓存，两个 OAF API 与 Nikki 采集并行运行。
- 安装时移除导致 `zh-cn` HTTP 500 的旧 LuCI 翻译控制器补丁。

## 在线安装修复版 1.9.98

1.9.97 的 OAF HTTP 路由在部分 OpenWrt 24 环境返回 404。以下命令会直接下载当前修复版 1.9.98、校验 SHA256 并安装；24 与 25 使用同一源码版本。

### OpenWrt 24.10（IPK）

```sh
cd /tmp
base='https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.98'
pkg='luci-app-tgeek-panel_1.9.98-1_all.ipk'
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
base='https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.98'
pkg='luci-app-tgeek-panel-1.9.98-r1.apk'
curl -fL --retry 3 --connect-timeout 10 --max-time 180 -o "$pkg" "$base/$pkg"
curl -fL --retry 3 --connect-timeout 10 --max-time 60 -o SHA256SUMS "$base/SHA256SUMS"
grep -F "  $pkg" SHA256SUMS | sha256sum -c -
apk add --allow-untrusted "/tmp/$pkg"
/etc/init.d/rpcd restart
cat /usr/share/tgeek-panel/version
```

安装后版本应显示 `1.9.98`。安装会保留现有面板配置。旧版 1.9.97 安装包仍保留在原 Release，但不建议在遇到 OAF 404 的 OpenWrt 24 设备上继续安装。

## 预期表现

页面导航不等面板采集完成。网卡和 CPU 数据会先显示最近一次有效值；没有缓存时会显示采集中，采集完成后自动替换。CPU 温度仍显示实际传感器读数，不做人为平滑；若温度仍快速波动，可再对照 CPU 负载和传感器原始值判断是否为真实热变化。

1.9.98 已发布；上述命令可直接在路由器 SSH 中执行。
