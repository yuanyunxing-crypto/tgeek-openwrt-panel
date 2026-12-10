# TGEEK Panel 1.9.66-r37 正式版安装说明

r37 恢复独立 MosDNS 首页统计卡，仅显示 DNS 查询总数与实时 QPS、拦截总数与比例、缓存命中数与比例、平均延迟。采集仅调用一次有 1 秒上限的本机 `get_stats`，不读域名排行；首页先显示，后台异步刷新，失败时保留上次有效数据和采样时间。修正 rpcd ACL 对统计脚本的执行授权。点击“详细统计”跳转 MosDNS 统计页面。其他面板模块和采集方式保持不变。

Release：<https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/tag/v1.9.66-r37>

## OpenWrt 24.10（opkg / IPK）

SSH 登录路由器，整段复制执行：

```sh
(
  set -eu
  cd /tmp
  pkg='luci-app-tgeek-panel_1.9.66-37_all.ipk'
  base='https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.66-r37'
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
  pkg='luci-app-tgeek-panel-1.9.66-r37.apk'
  base='https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.66-r37'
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

校验成功后版本文件应显示 `1.9.66-r37`。OpenWrt 本机 CPU、内存、温度和网络数据由后台写入 `/tmp`；PVE 宿主机 CPU/温度由前端直接请求 PVE Exporter，绝不从路由器 `/tmp` 读取，前端每 2 秒只读快照并更新原有数字、状态和进度条，不重建面板；终端列表仅在设备新增或移除时调整。CPU 使用 1 秒计数差，缺样时短时保留上次有效值并显示样本时间。接口与 hostapd MAC 计数为实际计数；conntrack 设备速率明确标为估算。没有外接 AP 客户端计数或交换机 MAC 计数时，不能提供设备级实际速率。手动刷新全量数据仍会触发全量采集。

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
