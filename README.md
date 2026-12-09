# TGEEK Panel 1.9.66-r24 安装说明

本版沿用 1.9.66-r10 修复基线，并在 r23 上继续修复。接口、hostapd 终端、CPU/内存/温度以及设备流量快照保存在 `/tmp/tgeek-panel/traffic`，页面心跳每约 2 秒只读 `/tmp` 快照，后台采样器持续更新；15 秒没有页面读取后采样器退出，重启清空临时数据。CPU 按 1 秒计数差计算，CPU/温度/网络数据由后台约每 5 秒采样，前端心跳约每 2 秒更新现有 DOM 数字、状态和采样时间，不替换面板，也不会周期性重绘仪表盘或改变当前滚动位置。首次访问会触发一次 CPU/内存/温度采样且不等待采集完成；之后后台约每 5 秒采样并写入 `/tmp`，前端每约 2 秒读取一次；切回页面时立即补读，收到新样本后原位更新。首次进入面板立即在后台触发一次全量采集，首屏继续显示缓存并不等待采集完成；PVE CPU/温度首次异步读取，之后每 5 秒独立更新；修复采集结果换行符解析，PVE 返回数据后更新 CPU 卡片。手动全量刷新按钮置于面板顶部，并同时触发一次 PVE 读取。r24 修复 PVE 轮询早于页面挂载时被误停的问题；PVE 响应到达后，CPU 卡片和 NVMe 温度信息会原位更新。OpenWrt CPU/内存/温度样本由后台每约 5 秒更新，前端每 2 秒读取快照。访问与应用监控默认读取 Nikki / Mihomo；OAF 数据改为选择后单独采集，OAF 6 按 `dev_list` 本地接口识别；能力检测与 MosDNS 统计分开，慢接口不会作为 Nikki 首屏的等待条件。conntrack 设备级速率是估算，后台独立单实例扫描，最多运行 8 秒并显示样本年龄；硬件卸载或交换机内转发无法由接口总计数准确拆到单台设备。无需上传安装包，下面命令会从 GitHub 下载、校验并安装。

Release：<https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/tag/v1.9.66-r24>

## OpenWrt 24.10（opkg / IPK）

SSH 登录路由器，整段复制执行：

```sh
(
  set -eu
  cd /tmp
  pkg='luci-app-tgeek-panel_1.9.66-24_all.ipk'
  base='https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.66-r24'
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
  pkg='luci-app-tgeek-panel-1.9.66-r24.apk'
  base='https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.66-r24'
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

校验成功后版本文件应显示 `1.9.66-r24`。CPU、内存、温度和网络数据由后台写入 `/tmp`，前端每 2 秒只读快照并更新原有数字、状态和进度条，不重建面板；终端列表仅在设备新增或移除时调整。CPU 使用 1 秒计数差，缺样时短时保留上次有效值并显示样本时间。接口与 hostapd MAC 计数为实际计数；conntrack 设备速率明确标为估算。没有外接 AP 客户端计数或交换机 MAC 计数时，不能提供设备级实际速率。手动刷新全量数据仍会触发全量采集。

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
