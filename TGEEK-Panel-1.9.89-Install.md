# TGEEK Panel 1.9.89 正式版安装说明

## 本版重点修复

- **采集缓存失败退避：**页面立即读取最近一份完整快照；没有快照或上轮失败时，也最多每 30 秒重试一次，单轮限时 25 秒，避免空缓存时每次页面轮询都重新启动全量采集。
- **CPU 与温度：**CPU 使用率、内存和 hwmon 温度继续通过独立采样器读取；温度来自 sysfs 传感器路径，不必为每次更新扫描网络邻居或 conntrack。CPU 区块约每 15 秒单独更新。完整快照是否发现 WAN/LAN 接口与 CPU/温度数据有效性分开判断，避免接口发现失败时丢掉整份 CPU/温度结果。
- **接口流量：**WAN/LAN 累计字节每 5 秒直接读 sysfs；速率计算使用同一轮轻量计数的单调时间戳，不沿用 30 秒快照的旧时间。
- **局域网终端速率：**在 OpenWrt 的 /var/run 流量报告中保存每台终端的最近差分，页面刷新后仍可显示最近采样速率。conntrack 扫描保持后台有界运行，差分窗口最长 90 秒；累计值和速率依赖 nf_conntrack_acct、邻居/IP/MAC 归属证据及 conntrack 能力。通常先完成一轮基准扫描，下一轮后显示速率。速率扫描间隔随连接数在 5–30 秒间调整。累计是估算数据，不适合作为计费账单。
- **拓扑与 OAF：**拓扑继续每 60 秒更新；OAF 和 CPU/温度采集沿用 1.9.88，不改其 API 检测和采集路径。

## LAN 流量累计的准确范围\n\n路由器通过 conntrack 字节计数估算每台终端的流量，运行期间累计保存在 `/var/run`，重启后归零。连接表首次被采集时，仍在表内的连接会以当前计数作为基准；之后按差值增加累计。扫描间隔内已创建并结束的极短连接，以及硬件 flow offload 未反馈到 conntrack 的数据可能漏计，因此该值不能用于计费。\n\n## 页面刷新与错误提示

连续刷新时，浏览器会取消旧页面的 luci/、ubus 或 OAF 请求；DevTools 中显示“已取消”表示请求被页面导航中止，不是 HTTP 500/404。请看新页面是否收到状态码 200。面板的采集提示则看 /var/run/tgeek-panel-sensors/snapshot 是否生成以及采集年龄；无完整快照时本版会限速重试，不会随刷新反复启动全量任务。

完整运行快照放在 /var/run，重启后清空。终端标签、图标和关系配置仍保存在 /etc/tgeek-panel。

## 下载与校验

Release：[TGEEK Panel 1.9.89](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/tag/v1.9.89)

- OpenWrt 24.10：`luci-app-tgeek-panel_1.9.89-1_all.ipk`
- OpenWrt 25.x：`luci-app-tgeek-panel-1.9.89-r1.apk`

```sh
grep -F '  luci-app-tgeek-panel_1.9.89-1_all.ipk' SHA256SUMS | sha256sum -c -
grep -F '  luci-app-tgeek-panel-1.9.89-r1.apk' SHA256SUMS | sha256sum -c -
```

## OpenWrt 24.10（IPK）

```sh
cd /tmp
pkg='luci-app-tgeek-panel_1.9.89-1_all.ipk'
base='https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.89'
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
pkg='luci-app-tgeek-panel-1.9.89-r1.apk'
base='https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.89'
curl -fL --retry 3 --connect-timeout 10 --max-time 180 -o "$pkg" "$base/$pkg"
curl -fL --retry 3 --connect-timeout 10 --max-time 60 -o SHA256SUMS "$base/SHA256SUMS"
grep -F "  $pkg" SHA256SUMS | sha256sum -c -
apk add --allow-untrusted "/tmp/$pkg"
/etc/init.d/rpcd restart
cat /usr/share/tgeek-panel/version
```

升级后关闭旧 LuCI 标签页，重新登录并强制刷新浏览器缓存。
