# TGEEK Panel 1.9.87 正式版安装说明

## 本版问题修复

- 完整传感器、接口状态、LAN 邻居与终端快照改为写入 OpenWrt 的 `/var/run/tgeek-panel-sensors` 临时缓存。页面刷新立即返回最近一次完整结果，不再因重新加载反复启动一轮全量采集；缓存采用临时文件写完后原子替换，采集失败保留上一次有效结果。
- 缓存不存在时立即返回“采集中”，后台独立运行一次完整采集；正常情况下每 30 秒最多启动一轮，单轮最多运行 25 秒。重启后临时缓存清空。接口字节计数器仍每 5 秒直接读取 sysfs，开销很小；拓扑仍每 60 秒更新。
- 修复局域网终端速率在重复读取同一份流量报告时被清空的问题。终端速率保持最近一次有效差分，等待下一份报告；conntrack 差分最多容许 90 秒窗口，扫描仍为有界、后台运行。
- OAF 7 优先按其 dashboard、app record、app filter 控制器标识识别；没有这些标记时才回退到 OAF 6 的本机只读适配器，避免把 7.x 环境的 API 数据切到 6.x 路径。
- 保留 850–900px 响应式布局修复。network.interface ubus 状态读取仍限制 1 秒。

## 对 24 物理机卡顿的处理

此前每次页面重载都可能启动完整硬件与局域网采集。OpenWrt 24 的单进程 uhttpd/rpcd 环境下，连续刷新会让正在进行的请求被浏览器取消，又触发新的采集请求，形成明显排队。本版将重采集与页面请求分离，页面只读小型运行时快照与 sysfs 接口计数，失败时保留最近有效快照。

完整采集仍会访问 ubus、邻居表、DHCP 租约和有限流量缓存；限时 25 秒且最多每 30 秒一次，避免频繁全量扫描。此改动减少面板造成的请求堆积，但是否完全消除两台实体 24 路由器上的卡顿，需要安装后按实际环境确认。

## 采集更新节奏

| 数据 | 更新方式 |
|---|---|
| WAN/LAN 接口计数与接口速率 | 页面每 5 秒读取 sysfs 累计计数并计算速率 |
| CPU、温度、接口状态、LAN 邻居与终端快照 | 后台最多每 30 秒一次，单次最长 25 秒；读取最近完整缓存 |
| 逐终端累计流量与速率 | 有界 conntrack 扫描，后台运行；新报告到达前保留最近有效速率，差分窗口最长 90 秒 |
| 拓扑发现 | 沿用 60 秒周期 |
| 重启后的运行缓存 | `/var/run` 自动清空；终端标签、图标、手动关系等配置仍在 `/etc/tgeek-panel` |

OAF 应用监控使用独立 API 与自己的刷新周期；本版修复能力识别，不会再因为共享的旧版控制器文件而误判 OAF 7。浏览器显示 `luci/` 或 `ubus/`“已取消”，若正好发生在页面刷新/跳转时，表示浏览器取消旧页面请求；应结合是否收到新页面及新一轮采集状态判断，不把“已取消”直接当作服务端错误。

## 下载与校验

Release：[TGEEK Panel 1.9.87](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/tag/v1.9.87)

- OpenWrt 24.10：`luci-app-tgeek-panel_1.9.87-1_all.ipk`
- OpenWrt 25.x：`luci-app-tgeek-panel-1.9.87-r1.apk`

```sh
grep -F '  luci-app-tgeek-panel_1.9.87-1_all.ipk' SHA256SUMS | sha256sum -c -
grep -F '  luci-app-tgeek-panel-1.9.87-r1.apk' SHA256SUMS | sha256sum -c -
```

## OpenWrt 24.10（IPK）

```sh
cd /tmp
pkg='luci-app-tgeek-panel_1.9.87-1_all.ipk'
base='https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.87'
curl -fL --retry 3 --connect-timeout 10 --max-time 180 -o "$pkg" "$base/$pkg"
curl -fL --retry 3 --connect-timeout 10 --max-time 60 -o SHA256SUMS "$base/SHA256SUMS"
grep -F "  $pkg" SHA256SUMS | sha256sum -c -
opkg install "/tmp/$pkg"
/etc/init.d/rpcd restart
cat /usr/share/tgeek-panel/version
```

## OpenWrt 25.x（APK）

```sh
cd /tmp
pkg='luci-app-tgeek-panel-1.9.87-r1.apk'
base='https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.87'
curl -fL --retry 3 --connect-timeout 10 --max-time 180 -o "$pkg" "$base/$pkg"
curl -fL --retry 3 --connect-timeout 10 --max-time 60 -o SHA256SUMS "$base/SHA256SUMS"
grep -F "  $pkg" SHA256SUMS | sha256sum -c -
apk add --allow-untrusted "/tmp/$pkg"
/etc/init.d/rpcd restart
cat /usr/share/tgeek-panel/version
```

升级后关闭旧 LuCI 标签页，重新登录并强制刷新浏览器缓存。
