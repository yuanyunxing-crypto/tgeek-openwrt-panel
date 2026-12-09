# TGEEK Panel 1.9.66-r10 热修复安装说明

本版调整终端在线与历史记录规则：当前 AP/hostapd 关联或本机邻居表近期应答才作为在线证据；DHCP 租约只用于设备识别，FDB/Web MAC 表或旧链路单独出现不再证明在线。租约过期、没有当前在线证据且无静态绑定的终端从活动拓扑移除，并清理因此空掉的自动分组。租约仍有效但没有当前在线证据的设备显示为离线/待在线确认；同端口新设备上线不会让旧设备继续显示在线。静态绑定的保留方式不变。多台终端仅在本轮都有当前在线证据时，才保留并生成共享下游判断。延续 r6 的 Linksys AP 归属、深色主题和低负载采集修复。


## 已安装 1.9.66-r1 的临时恢复方法

1.9.66-r1 的 RPC 执行权限有误。升级到 r7 前，可用 SSH 登录路由器执行：

```sh
chmod 755 /usr/libexec/rpcd/tgeek.wireless
/etc/init.d/rpcd restart
ubus -S list | grep -F tgeek.wireless
```

若最后一条命令能看到 `tgeek.wireless`，重新登录或刷新 LuCI 后，无线接入设置入口即可恢复。

## 下载与校验

在 [TGEEK Panel 1.9.66-r10 Release](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/tag/v1.9.66-r10) 下载对应包和 SHA256SUMS：

- OpenWrt 24.10：`luci-app-tgeek-panel_1.9.66-10_all.ipk`
- OpenWrt 25.x：`luci-app-tgeek-panel-1.9.66-r10.apk`

## 电脑下载后上传

LuCI 中打开“系统 → 软件包 → 上传软件包”，选择安装包并安装。也可以上传至路由器 `/tmp` 后执行：

```sh
# OpenWrt 24.10
opkg install /tmp/luci-app-tgeek-panel_1.9.66-10_all.ipk
/etc/init.d/rpcd restart
```

```sh
# OpenWrt 25.x
apk add --allow-untrusted /tmp/luci-app-tgeek-panel-1.9.66-r10.apk
/etc/init.d/rpcd restart
```

## 路由器在线下载并校验安装

路由器需能访问 GitHub，并已安装 curl、sha256sum。

### OpenWrt 24.10

```sh
(
  set -eu
  cd /tmp
  pkg='luci-app-tgeek-panel_1.9.66-10_all.ipk'
  base='https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.66-r10'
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
  pkg='luci-app-tgeek-panel-1.9.66-r10.apk'
  base='https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.66-r10'
  curl -fL --retry 3 --connect-timeout 10 --max-time 180 -o "$pkg" "$base/$pkg"
  curl -fL --retry 3 --connect-timeout 10 --max-time 60 -o SHA256SUMS "$base/SHA256SUMS"
  grep -F "  $pkg" SHA256SUMS | sha256sum -c -
  apk add --allow-untrusted "/tmp/$pkg"
  /etc/init.d/rpcd restart
  cat /usr/share/tgeek-panel/version
)
```

## 从源码构建

源码包和构建文件随 Release 一同发布。OpenWrt 24.10 使用 IPK：

```sh
tar -xzf TGEEK-Panel-1.9.66-r10-Source.tar.gz
cd source
sh build-ipk.sh /tmp
```

OpenWrt 25.x 使用 APK（需 apk-tools v3）：

```sh
tar -xzf TGEEK-Panel-1.9.66-r10-Source.tar.gz
cd source
sh build.sh
```

生成包名分别为 `luci-app-tgeek-panel_1.9.66-10_all.ipk` 和 `luci-app-tgeek-panel-1.9.66-r10.apk`。

## PVE 宿主机数据采集

1.9.66-r10 面板与 PVE 宿主采集器分开安装：先在 OpenWrt 安装本页的 IPK/APK，再在 PVE 宿主机安装 **TGEEK PVE Exporter 1.4.2**。PVE 安装包、SHA-256、首次安装/升级、OpenWrt 地址与 Token 配置、诊断和回滚步骤见[ PVE 安装总览](TGEEK-PVE-Install.md)及[ PVE Exporter 1.4.2 详细说明](TGEEK-PVE-1.4.2-Install.md)。不要在 OpenWrt 虚拟机里运行 PVE 宿主机安装器。
