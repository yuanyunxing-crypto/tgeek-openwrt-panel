# TGEEK Panel 1.9.66-r32 正式版安装说明

本版沿用 1.9.66-r10 修复基线及 r27–r31 的链路、PVE 与排版修复。r32 仅调整 UI：压缩硬件状态卡片，保留全部指标、核心详情、温度趋势和来源说明；设备列表取消固定高度和内部纵向滚动，按设备数量展开；设备行列宽自适应，来源文字允许换行。采集、刷新、状态判断和交互逻辑不变。接口、hostapd 终端、OpenWrt 本机 CPU/内存/温度以及设备流量快照保存在 `/tmp/tgeek-panel/traffic`；PVE 宿主机 CPU/温度由前端直接请求 PVE Exporter，不写入或读取路由器 `/tmp`，页面可见且面板已登录时心跳每约 2 秒只读 `/tmp` 快照，后台网卡/hostapd 采样器每约 2 秒更新，OpenWrt 本机 CPU/温度仍约每 5 秒更新，conntrack 估算每 2 秒尝试采样；页面隐藏、离开或注销后停止读取，后台最多 6 秒无读请求即退出，重启清空临时数据。CPU 按 1 秒计数差计算，CPU/温度由后台约每 5 秒采样，网卡/hostapd 计数约每 2 秒采样，前端心跳约每 2 秒更新现有 DOM 数字、状态和采样时间，不替换面板，也不会周期性重绘仪表盘或改变当前滚动位置。首次访问会触发一次 CPU/内存/温度采样且不等待采集完成；之后网卡/hostapd 后台约每 2 秒采样写入 `/tmp`，CPU/温度约每 5 秒更新，conntrack 每 2 秒触发一次单实例扫描；前端每约 2 秒读取一次；切回页面时立即补读，收到新样本后原位更新。首次进入面板立即在后台触发一次全量采集，首屏继续显示缓存并不等待采集完成；PVE CPU/温度始终由前端直接请求 PVE Exporter，首次立即异步读取，之后每 5 秒独立更新；不从路由器 `/tmp` 读取 PVE 指标。修复全量快照缺少 PVE 字段时覆盖有效 PVE 卡片的问题；PVE 请求失败时保留上次有效 PVE 样本，并显示样本年龄和失败状态。手动全量刷新按钮置于面板顶部，并同时触发一次 PVE 读取。拓扑对仍有有效 DHCP 租约或静态绑定的离线终端保留最后一次已确认的 AP/Mesh 或有线父级，标为历史链路；新的唯一当前关联证据可更新归属。租约过期且无静态绑定的离线终端会连同仅属于它的空历史链路一起删除。r26 延续 PVE 直接读取与每 5 秒独立轮询，响应到达后原位更新 CPU 卡片和 NVMe 温度信息。r27 修复终端链路判断：唯一的当前 AP/Mesh 客户端 MAC 关联可以定位到对应节点；AP 证据缺失或冲突时，无线终端进入“AP待定位/待核实”，不再被旧 LAN/FDB 父级归到交换机下；仍有有效租约或静态绑定的离线设备保留最后确认的 AP/Mesh 与交换机上联链路，租约过期且无静态绑定的设备仍会清除。r28 调整证据优先级：当前 hostapd/AP/Mesh 客户端关联优先于冲突的有线观察；唯一 AP/Mesh 证据确认后会清除 ASUS 通用在线表的待确认提示，避免已确认无线终端仍显示待确认或被判离线。r29 隐藏 loopback 的 `lo` 与 Docker 虚拟桥 `docker0`，并使用交换机端口动态 FDB 采样时间保留离线终端的最后确认端口链路。r30 修复 PVE 硬件卡片被全量快照误覆盖；PVE 数据始终直接请求 PVE Exporter，失败时保留最后一次有效样本并显示样本年龄。r31 仅调整排版：桌面端将硬件、紧凑温度曲线及 LAN/WAN 流量放在左侧，局域网设备列表放在更宽的右侧；小屏使用单列。采集、刷新、状态判断和交互功能保持不变。OpenWrt CPU/内存/温度样本由后台每约 5 秒更新，前端每 2 秒读取快照。访问与应用监控默认读取 Nikki / Mihomo；OAF 数据改为选择后单独采集，OAF 6 按 `dev_list` 本地接口识别；能力检测与 MosDNS 统计分开，慢接口不会作为 Nikki 首屏的等待条件。conntrack 设备级速率是估算，后台每 2 秒触发一次单实例扫描，最长运行 8 秒；用户退出后若无活跃读取会终止，扫描超过频率时跳过重叠任务并显示实际样本年龄，估算读数超过 10 秒不再显示；硬件卸载或交换机内转发无法由接口总计数准确拆到单台设备。无需上传安装包，下面命令会从 GitHub 下载、校验并安装。

Release：<https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/tag/v1.9.66-r32>

## OpenWrt 24.10（opkg / IPK）

SSH 登录路由器，整段复制执行：

```sh
(
  set -eu
  cd /tmp
  pkg='luci-app-tgeek-panel_1.9.66-32_all.ipk'
  base='https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.66-r32'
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
  pkg='luci-app-tgeek-panel-1.9.66-r32.apk'
  base='https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.66-r32'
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

校验成功后版本文件应显示 `1.9.66-r32`。OpenWrt 本机 CPU、内存、温度和网络数据由后台写入 `/tmp`；PVE 宿主机 CPU/温度由前端直接请求 PVE Exporter，绝不从路由器 `/tmp` 读取，前端每 2 秒只读快照并更新原有数字、状态和进度条，不重建面板；终端列表仅在设备新增或移除时调整。CPU 使用 1 秒计数差，缺样时短时保留上次有效值并显示样本时间。接口与 hostapd MAC 计数为实际计数；conntrack 设备速率明确标为估算。没有外接 AP 客户端计数或交换机 MAC 计数时，不能提供设备级实际速率。手动刷新全量数据仍会触发全量采集。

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

## PVE 宿主机数据对接

PVE 宿主机 CPU、温度和 NVMe 数据由面板直接请求 PVE 上的 TGEEK Exporter；路由器只保存连接配置，不将 PVE 指标放入 `/tmp` 快照。首次安装或更换地址/Token 时，按 [PVE Exporter 与 OpenWrt 对接说明](TGEEK-PVE-Install.md) 在 PVE 生成 TGEEK Bearer Token，再在 OpenWrt 配置可达的 PVE 内网地址、端口和同一枚 Token。升级已配置的 PVE Exporter 时会沿用原有地址、来源限制和 Token。
