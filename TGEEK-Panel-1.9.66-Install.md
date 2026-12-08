# TGEEK Panel 1.9.66-r4 热修复安装说明

本版是 1.9.66-r4 热修复包，修复单台终端被错误包进“端口下游 · 直连未确认”分组的问题：单台终端的唯一动态 FDB 端口现在直接作为上级；同端口至少两台本轮在线终端时才建立“下游设备 · 类型待识别”分组，历史离线终端不参与计数。自动完整采集和页面轮询调整为每 60 秒一次；采集等待期间每 4 秒仅检查本地快照，不对相同快照重复重算布局和重绘。采集仍只读取本机状态和明确配置的 AP/交换机，不进行全网扫描。1.9.66 在同一物理端口本轮检测到至少两台近期在线终端时，显示“共享接入设备 · 类型待识别”节点，并把在线与历史终端分别保留。仅凭 MAC 数量不能区分交换机、AP 或 Mesh；识别到交换机 SNMP/端口记录、LLDP 邻居能力，或 AP/Mesh 控制器当前节点与关联记录时，才按实际证据显示具体设备。若当前只有一台在线、其他设备是历史记录，则不生成共享设备节点。

领势 Mesh 子节点最多探测两个控制器本轮返回的私有管理地址。可在无线识别设置关闭账号复用。认证成功、仅收到 HTTP 响应、无响应会分别显示；HTTPS 认证校验失败后只进行不携带账号的可达性探测。

## 已安装 1.9.66-r1 的临时恢复方法

1.9.66-r1 的 RPC 执行权限有误。升级到 r4 前，可用 SSH 登录路由器执行：

```sh
chmod 755 /usr/libexec/rpcd/tgeek.wireless
/etc/init.d/rpcd restart
ubus -S list | grep -F tgeek.wireless
```

若最后一条命令能看到 `tgeek.wireless`，重新登录或刷新 LuCI 后，无线接入设置入口即可恢复。

## 下载与校验

在 [TGEEK Panel 1.9.66-r4 Release](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/tag/v1.9.66-r4) 下载对应包和 SHA256SUMS：

- OpenWrt 24.10：`luci-app-tgeek-panel_1.9.66-4_all.ipk`
- OpenWrt 25.x：`luci-app-tgeek-panel-1.9.66-r4.apk`

## 电脑下载后上传

LuCI 中打开“系统 → 软件包 → 上传软件包”，选择安装包并安装。也可以上传至路由器 `/tmp` 后执行：

```sh
# OpenWrt 24.10
opkg install /tmp/luci-app-tgeek-panel_1.9.66-4_all.ipk
/etc/init.d/rpcd restart
```

```sh
# OpenWrt 25.x
apk add --allow-untrusted /tmp/luci-app-tgeek-panel-1.9.66-r4.apk
/etc/init.d/rpcd restart
```

## 路由器在线下载并校验安装

路由器需能访问 GitHub，并已安装 curl、sha256sum。

### OpenWrt 24.10

```sh
(
  set -eu
  cd /tmp
  pkg='luci-app-tgeek-panel_1.9.66-4_all.ipk'
  base='https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.66-r4'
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
  pkg='luci-app-tgeek-panel-1.9.66-r4.apk'
  base='https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.66-r4'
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
tar -xzf TGEEK-Panel-1.9.66-r4-Source.tar.gz
cd source
sh build-ipk.sh /tmp
```

OpenWrt 25.x 使用 APK（需 apk-tools v3）：

```sh
tar -xzf TGEEK-Panel-1.9.66-r4-Source.tar.gz
cd source
sh build.sh
```

生成包名分别为 `luci-app-tgeek-panel_1.9.66-4_all.ipk` 和 `luci-app-tgeek-panel-1.9.66-r4.apk`。
