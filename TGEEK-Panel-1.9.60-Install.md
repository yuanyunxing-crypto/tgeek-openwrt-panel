# TGEEK Panel 1.9.60 安装、上传与在线拉取

本版回退拓扑核心代码到已确认可用的 v1.9.54 基线，涵盖拓扑采集、节点规整、AP/SNMP/无线链路处理及拓扑页面布局。安装包版本为 1.9.60，避免重用已发布版本号。OpenWrt 24.10 使用 IPK；OpenWrt 25.x 使用 APK。当前修复后的 IPK 采用 OpenWrt 24.10 可识别的 gzip-tar 格式。

## 下载

打开 [TGEEK Panel 1.9.60 Release](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/tag/v1.9.60)，下载对应安装包，也可下载 `SHA256SUMS` 校验文件。

- OpenWrt 24.10：`luci-app-tgeek-panel_1.9.60-1_all.ipk`
- OpenWrt 25.x：`luci-app-tgeek-panel-1.9.60-r1.apk`

## 电脑下载后上传

在电脑浏览器打开上面的 Release 页面，下载对应文件。通过 LuCI「系统 → 软件包 → 上传软件包」上传，再安装。

也可以将文件上传到路由器的 `/tmp`，通过 SSH 安装：

### OpenWrt 24.10

```sh
opkg install /tmp/luci-app-tgeek-panel_1.9.60-1_all.ipk
/etc/init.d/rpcd restart
```

### OpenWrt 25.x

```sh
apk add --allow-untrusted /tmp/luci-app-tgeek-panel-1.9.60-r1.apk
/etc/init.d/rpcd restart
```

## 路由器在线下载并安装

路由器需要能够访问 GitHub，并已安装 `curl` 和 `sha256sum`。脚本先下载校验清单，校验成功后再安装。

### OpenWrt 24.10

```sh
(
  set -eu
  cd /tmp
  pkg='luci-app-tgeek-panel_1.9.60-1_all.ipk'
  base='https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.60'
  curl -fL --retry 3 --connect-timeout 10 --max-time 180 -o "$pkg" "$base/$pkg"
  curl -fL --retry 3 --connect-timeout 10 --max-time 60 -o SHA256SUMS "$base/SHA256SUMS"
  grep -F "  $pkg" SHA256SUMS | sha256sum -c -
  opkg install "/tmp/$pkg"
  /etc/init.d/rpcd restart
  cat /usr/share/tgeek-panel/version
)
```

### OpenWrt 25.x

```sh
(
  set -eu
  cd /tmp
  pkg='luci-app-tgeek-panel-1.9.60-r1.apk'
  base='https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.60'
  curl -fL --retry 3 --connect-timeout 10 --max-time 180 -o "$pkg" "$base/$pkg"
  curl -fL --retry 3 --connect-timeout 10 --max-time 60 -o SHA256SUMS "$base/SHA256SUMS"
  grep -F "  $pkg" SHA256SUMS | sha256sum -c -
  apk add --allow-untrusted "/tmp/$pkg"
  /etc/init.d/rpcd restart
  cat /usr/share/tgeek-panel/version
)
```

## 从较新版本回退至 1.9.54

如果现在装的是比 1.9.54 更新的 APK，直接 `apk add` 通常会因降级被拒绝。先备份配置，卸载当前插件，再安装 1.9.54 APK。卸载脚本不会修改网络配置；备份用于避免软件包管理器清理配置文件时丢失设置。

```sh
(
  set -eu
  cd /tmp
  mkdir -p /tmp/tgeek-panel-config-backup
  if [ -d /etc/tgeek-panel ]; then
    tar -czf /tmp/tgeek-panel-config-backup/etc-tgeek-panel.tar.gz -C / etc/tgeek-panel
  fi
  old='luci-app-tgeek-panel-1.9.54-r1.apk'
  base='https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.54'
  curl -fL --retry 3 --connect-timeout 10 --max-time 180 -o "$old" "$base/$old"
  apk del luci-app-tgeek-panel
  apk add --allow-untrusted "/tmp/$old"
  if [ -f /tmp/tgeek-panel-config-backup/etc-tgeek-panel.tar.gz ]; then
    tar -xzf /tmp/tgeek-panel-config-backup/etc-tgeek-panel.tar.gz -C /
  fi
  /etc/init.d/rpcd restart
  cat /usr/share/tgeek-panel/version
)
```

版本应显示 `1.9.54-r1`。然后退出 LuCI、重新登录并强制刷新浏览器缓存。若只是恢复拓扑基线，优先安装 1.9.60；它已经包含相同的 v1.9.54 拓扑代码，且保留可用的在线更新版本号。

## 校验

Release 页面提供 `SHA256SUMS`。下载安装包后，在其所在目录执行：

```sh
sha256sum -c SHA256SUMS
```

若只下载了单个包：

```sh
grep -F '  luci-app-tgeek-panel_1.9.60-1_all.ipk' SHA256SUMS | sha256sum -c -
# 或
grep -F '  luci-app-tgeek-panel-1.9.60-r1.apk' SHA256SUMS | sha256sum -c -
```

如果路由器没有 `curl`，可先用 LuCI 软件源安装，或通过电脑下载后上传。请勿将 APK 安装到 OpenWrt 24，也不要将 IPK 安装到 OpenWrt 25。
