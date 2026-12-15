# TGEEK Panel 1.9.66-r51 安装说明

r51 针对所有已配置 AP/AC 采集来源增加独立、有界的启动重试，并修复无线采集失败被写入 60 秒负缓存的问题。仅当来源返回结构有效的成功响应时才更新 last-good 缓存；失败不会覆盖上次成功数据。Linksys 的 JNAP 响应必须包含结构有效的 `output.devices` 表，空表是有效空结果，缺少该字段则按采集失败处理。

本版只调整 TGEEK 自有 AP 采集与缓存流程：
- 不修改 OpenWrt 网络接口、无线配置、防火墙、路由、NAT 或转发。
- 不修改交换机 SNMP、FDB、VLAN、物理端口识别模块。
- 不修改 PVE 采集、虚拟机身份或拓扑模块。
- 不改变用户保存的 AP/AC、交换机或 PVE 配置。

Release：<https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/tag/v1.9.66-r51>

## OpenWrt 24.10（opkg / IPK）

```sh
(
  set -eu
  cd /tmp
  pkg='luci-app-tgeek-panel_1.9.66-51_all.ipk'
  base='https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.66-r51'
  curl -fL --retry 3 --connect-timeout 10 --max-time 180 -o "$pkg" "$base/$pkg"
  curl -fL --retry 3 --connect-timeout 10 --max-time 60 -o SHA256SUMS "$base/SHA256SUMS"
  grep -F "  $pkg" SHA256SUMS > /tmp/tgeek-panel.sha256
  test -s /tmp/tgeek-panel.sha256
  sha256sum -c /tmp/tgeek-panel.sha256
  opkg install "$pkg"
  /etc/init.d/rpcd restart
  cat /usr/share/tgeek-panel/version
)
```

## OpenWrt 25.x（apk / APK）

```sh
(
  set -eu
  cd /tmp
  pkg='luci-app-tgeek-panel-1.9.66-r51.apk'
  base='https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.66-r51'
  curl -fL --retry 3 --connect-timeout 10 --max-time 180 -o "$pkg" "$base/$pkg"
  curl -fL --retry 3 --connect-timeout 10 --max-time 60 -o SHA256SUMS "$base/SHA256SUMS"
  grep -F "  $pkg" SHA256SUMS > /tmp/tgeek-panel.sha256
  test -s /tmp/tgeek-panel.sha256
  sha256sum -c /tmp/tgeek-panel.sha256
  apk add --allow-untrusted "$pkg"
  /etc/init.d/rpcd restart
  cat /usr/share/tgeek-panel/version
)
```

安装后版本文件应显示 `1.9.66-r51`。无需重启 OpenWrt、AP 或交换机。

## 回滚到 r50

回滚只降级 TGEEK Panel 包，不执行网络重启或恢复 OpenWrt 网络配置。

OpenWrt 24.10：

```sh
(
  set -eu
  cd /tmp
  pkg='luci-app-tgeek-panel_1.9.66-50_all.ipk'
  base='https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.66-r50'
  curl -fL --retry 3 --connect-timeout 10 --max-time 180 -o "$pkg" "$base/$pkg"
  curl -fL --retry 3 --connect-timeout 10 --max-time 60 -o SHA256SUMS "$base/SHA256SUMS"
  grep -F "  $pkg" SHA256SUMS > /tmp/tgeek-panel.sha256
  sha256sum -c /tmp/tgeek-panel.sha256
  opkg install --force-downgrade "$pkg"
  /etc/init.d/rpcd restart
  cat /usr/share/tgeek-panel/version
)
```

OpenWrt 25.x：

```sh
(
  set -eu
  cd /tmp
  pkg='luci-app-tgeek-panel-1.9.66-r50.apk'
  base='https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.66-r50'
  curl -fL --retry 3 --connect-timeout 10 --max-time 180 -o "$pkg" "$base/$pkg"
  curl -fL --retry 3 --connect-timeout 10 --max-time 60 -o SHA256SUMS "$base/SHA256SUMS"
  grep -F "  $pkg" SHA256SUMS > /tmp/tgeek-panel.sha256
  sha256sum -c /tmp/tgeek-panel.sha256
  apk add --allow-untrusted --force-downgrade "$pkg"
  /etc/init.d/rpcd restart
  cat /usr/share/tgeek-panel/version
)
```

## 验证建议

1. OpenWrt 重启、AP 不重启，观察 AP 来源是否在首次失败后自动重试并恢复。
2. 单独让某一个 AP 管理接口暂时不可达，确认其他 AP 仍可正常采集。
3. 检查华为手机、摄像头的当前无线关联记录；采集失败时应保留历史接入证据，不把失败响应当作断开。
4. 检查交换机物理端口、FDB/VLAN 关系及 PVE VM/宿主关系与升级前一致。
5. 如果仍有某品牌或固件不返回当前客户端表，应记录该来源诊断；不能仅凭 DHCP、静态 IP 或历史 MAC 表伪造 Wi-Fi 在线状态。

## 从源码构建

```sh
# OpenWrt 24.10
sh build-ipk.sh /tmp

# OpenWrt 25.x（需要 apk-tools v3）
sh build.sh
```
