# TGEEK Panel 1.9.92 安装说明

> 基于 1.9.89。修复 1.9.91 的 LuCI scheduler 模块构造器错误，并保留面板页采集任务并发限制与错峰启动，减轻反复刷新时的瞬时负载。OAF API/数据逻辑、LuCI 系统菜单、全局翻译和其他插件均未修改。面板中文由面板资源本身提供；本版本不改 LuCI 全局 zh-cn 翻译接口，因此不会修复该全局接口本身的 30 秒等待。

## 1.9.92 修复内容
- 调度器模块改为 LuCI 要求的合法构造器形式，修复 `tgeek.scheduler factory yields invalid constructor` 页面初始化错误。
- 调度任务、最大并发数 2 和错峰启动策略保留。
- 仅更新 TGEEK Panel；OAF API、LuCI 系统菜单及全局翻译均未改。

## 面板采集调度
- 面板内传感器、CPU、拓扑和监控采集通过共享队列调度，最多同时运行 2 项，重复触发的同类任务合并。
- 传感器先启动；拓扑与监控延后启动，降低页面刚打开时的并发压力。
- OAF 行为沿用原版实现，没有改接口、解析或请求时序。
- 本改动只在 TGEEK Panel 页面资源中生效，不会替换系统翻译表或修改 LuCI 顶部菜单。



## 本版重点修复

- **采集缓存失败退避：**页面立即读取最近一份完整快照；没有快照或上轮失败时，也最多每 30 秒重试一次，单轮限时 25 秒，避免空缓存时每次页面轮询都重新启动全量采集。
- **CPU 与温度：**CPU 使用率、内存和 hwmon 温度继续通过独立采样器读取；温度来自 sysfs 传感器路径，不必为每次更新扫描网络邻居或 conntrack。CPU 区块约每 15 秒单独更新。完整快照是否发现 WAN/LAN 接口与 CPU/温度数据有效性分开判断，避免接口发现失败时丢掉整份 CPU/温度结果。
- **接口流量：**WAN/LAN 累计字节每 5 秒直接读 sysfs；速率计算使用同一轮轻量计数的单调时间戳，不沿用 30 秒快照的旧时间。
- **局域网终端累计与实时速率：**终端流量扫描独立于 30 秒传感器快照。面板快速请求只读取已有报告并触发有界后台 conntrack 扫描；连接数较少时约 5 秒一次，连接数增加后自动放宽到 10/20/30 秒。首次观测到的连接字节计入累计，持续连接按前后字节差计算速率；第一次扫描建立基准后，下一轮才可计算速度。累计值是本次路由运行期间 conntrack 可观测流量的估算，不是审计/计费级账单，短连接、硬件卸载、归属信息缺失及路由重启会造成漏计或重置。
- **拓扑与 OAF：**拓扑继续每 60 秒更新；OAF 和 CPU/温度采集沿用 1.9.88，不改其 API 检测和采集路径。

## LAN 流量累计的准确范围

路由器通过 conntrack 字节计数估算每台终端的流量，运行期间累计保存在 `/var/run`，重启后归零。连接表首次被采集时，仍在表内的连接会以当前计数作为基准；之后按差值增加累计。扫描间隔内已创建并结束的极短连接，以及硬件 flow offload 未反馈到 conntrack 的数据可能漏计，因此该值不能用于计费。

## 页面刷新与错误提示

连续刷新时，浏览器会取消旧页面的 luci/、ubus 或 OAF 请求；DevTools 中显示“已取消”表示请求被页面导航中止，不是 HTTP 500/404。请看新页面是否收到状态码 200。面板的采集提示则看 /var/run/tgeek-panel-sensors/snapshot 是否生成以及采集年龄；无完整快照时本版会限速重试，不会随刷新反复启动全量任务。

完整运行快照放在 /var/run，重启后清空。终端标签、图标和关系配置仍保存在 /etc/tgeek-panel。

## 下载与校验

Release：[TGEEK Panel 1.9.92](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/tag/v1.9.92)

- OpenWrt 24.10：`luci-app-tgeek-panel_1.9.92-1_all.ipk`
- OpenWrt 25.x：`luci-app-tgeek-panel-1.9.92-r1.apk`

```sh
grep -F '  luci-app-tgeek-panel_1.9.92-1_all.ipk' SHA256SUMS | sha256sum -c -
grep -F '  luci-app-tgeek-panel-1.9.92-r1.apk' SHA256SUMS | sha256sum -c -
```

## OpenWrt 24.10（IPK）

```sh
cd /tmp
pkg='luci-app-tgeek-panel_1.9.92-1_all.ipk'
base='https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.92'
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
pkg='luci-app-tgeek-panel-1.9.92-r1.apk'
base='https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.92'
curl -fL --retry 3 --connect-timeout 10 --max-time 180 -o "$pkg" "$base/$pkg"
curl -fL --retry 3 --connect-timeout 10 --max-time 60 -o SHA256SUMS "$base/SHA256SUMS"
grep -F "  $pkg" SHA256SUMS | sha256sum -c -
apk add --allow-untrusted "/tmp/$pkg"
/etc/init.d/rpcd restart
cat /usr/share/tgeek-panel/version
```

升级后关闭旧 LuCI 标签页，重新登录并强制刷新浏览器缓存。


## 回滚到 1.9.89

回滚前先下载 1.9.89 对应架构包并校验其 SHA256SUMS。配置位于 /etc/tgeek-panel，安装脚本会保留配置文件。

OpenWrt 24.10：

```sh
cd /tmp
pkg='luci-app-tgeek-panel_1.9.89-1_all.ipk'
base='https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.89'
curl -fL -o "$pkg" "$base/$pkg"
curl -fL -o SHA256SUMS "$base/SHA256SUMS"
grep -F "  $pkg" SHA256SUMS | sha256sum -c -
opkg install --force-downgrade "/tmp/$pkg"
/etc/init.d/rpcd restart
```

OpenWrt 25.x：

```sh
cd /tmp
pkg='luci-app-tgeek-panel-1.9.89-r1.apk'
base='https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.89'
curl -fL -o "$pkg" "$base/$pkg"
curl -fL -o SHA256SUMS "$base/SHA256SUMS"
grep -F "  $pkg" SHA256SUMS | sha256sum -c -
apk add --allow-untrusted --force-downgrade "/tmp/$pkg"
/etc/init.d/rpcd restart
```

确认版本：

```sh
cat /usr/share/tgeek-panel/version
```
