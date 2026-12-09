# TGEEK Panel 1.9.66-r16 安装说明

本版以 1.9.66-r15 为基线：面板只读 `/tmp` 快照，首次读取由路由器端异步启动采样进程；进程每 5 秒更新快照，15 秒无读取后退出。离开面板后前端不再触发采样。瞬时速率超过 12 秒会隐藏，接口和 hostapd 无线设备累计流量在 RAM 最多保留 30 天，重启清零。面板每 15 秒读取全量快照以更新明确标记为估算的 conntrack 设备流量。前端每 5 秒更新既有文本节点，不重建接口卡片或设备面板；终端列表只在设备新增或移除时调整。无线终端只在取得 hostapd/AP MAC 级计数时显示实际值；外接 AP 或有线终端无 MAC 级计数时明确显示暂无设备级速率数据。无需把安装包上传到路由器；下方命令会从 GitHub Release 下载、校验并安装。安装前建议备份 `/etc/config/tgeek-panel`、`/etc/tgeek-panel` 与已有 AP/交换机配置。

Release：<https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/tag/v1.9.66-r16>

## OpenWrt 24.10（opkg / IPK）

SSH 登录路由器，整段复制执行：

```sh
(
  set -eu
  cd /tmp
  pkg='luci-app-tgeek-panel_1.9.66-16_all.ipk'
  base='https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.66-r16'
  if command -v curl >/dev/null 2>&1; then
    curl -fL --retry 3 --connect-timeout 10 --max-time 180 -o "$pkg" "$base/$pkg"
    curl -fL --retry 3 --connect-timeout 10 --max-time 60 -o SHA256SUMS "$base/SHA256SUMS"
  else
    wget -O "$pkg" "$base/$pkg"
    wget -O SHA256SUMS "$base/SHA256SUMS"
  fi
  grep -F "  $pkg" SHA256SUMS > /tmp/tgeek-panel.sha256
  test -s /tmp/tgeek-panel.sha256
  sha256sum -c /tmp/tgeek-panel.sha256
  opkg install "/tmp/$pkg"
  /etc/init.d/rpcd restart
  cat /usr/share/tgeek-panel/version
)
```

## OpenWrt 25.x（apk / APK）

SSH 登录路由器，整段复制执行：

```sh
(
  set -eu
  cd /tmp
  pkg='luci-app-tgeek-panel-1.9.66-r16.apk'
  base='https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.66-r16'
  if command -v curl >/dev/null 2>&1; then
    curl -fL --retry 3 --connect-timeout 10 --max-time 180 -o "$pkg" "$base/$pkg"
    curl -fL --retry 3 --connect-timeout 10 --max-time 60 -o SHA256SUMS "$base/SHA256SUMS"
  else
    wget -O "$pkg" "$base/$pkg"
    wget -O SHA256SUMS "$base/SHA256SUMS"
  fi
  grep -F "  $pkg" SHA256SUMS > /tmp/tgeek-panel.sha256
  test -s /tmp/tgeek-panel.sha256
  sha256sum -c /tmp/tgeek-panel.sha256
  apk add --allow-untrusted "/tmp/$pkg"
  /etc/init.d/rpcd restart
  cat /usr/share/tgeek-panel/version
)
```

校验成功后版本文件应显示 `1.9.66-r16`。首次打开页面先显示快照或快速接口状态；后台完成采集后自动更新。CPU/内存每 3 秒单独采样，温度每 30 秒随快照更新；网卡速率和无线终端计数由后台每 5 秒更新，前端只读快照；前端通过修改既有文字节点显示变化，不重建接口卡片或终端面板；只有终端新增或移除时才重建列表。无线终端只有取得 hostapd/AP 的 MAC 级计数才显示实际速度；conntrack 有样本时明确标“估算”。外接 AP 未提供客户端计数、有线终端未接入交换机 MAC 计数时显示“暂无设备级速率数据”。打开页面不会启动网卡采集。速率值不累计历史，RAM 中的计数重启清零。“手动刷新全量数据”仍运行完整采集。

## 从源码构建

在源码目录执行：

```sh
# OpenWrt 24.10：生成 IPK 到 /tmp
sh build-ipk.sh /tmp

# OpenWrt 25.x：需要 apk-tools v3
sh build.sh
```

OpenWrt 24.10 的 IPK 外层是 OpenWrt `opkg` 使用的 gzip 压缩 tar，包含 `debian-binary`、`data.tar.gz` 和 `control.tar.gz`。不要用 Debian `ar` 容器替代此格式。

## 现场核验

- 页面首屏是否先出现；缓存时间、过期状态和错误状态是否可见。
- 接口速率是否独立更新；无线终端速率来源应显示 hostapd 站点计数。没有交换机设备级计数的有线终端应显示“暂无设备级速率数据”。
- OpenWrt 25 的 hostapd 当前客户端、MX5300 当前客户端表、Mesh 节点与交换机 FDB/LLDP 需以现场当前输出核对。源码不能凭 DHCP 租约或旧 FDB 推断 AP 父级。
- OAF 6.17 是否提供 `appfilter dev_list`、返回对象字段是否匹配，需在实际安装上通过 `ubus -v list appfilter` 和只读调用确认。若没有 `dev_list`，OAF 模块报告不可用，不影响其他面板模块。

PVE 宿主机 Exporter 仍单独安装，沿用现有 TGEEK PVE 1.4.2 安装包与说明。
