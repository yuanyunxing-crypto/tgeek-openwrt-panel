# TGEEK Panel 1.9.66-r5 热修复安装说明

本版修复无线终端已在线但未归属到配置 AP 的问题：规范化 Linksys 返回的 Wi-Fi/有线接口类型；客户端无线关联记录缺少父节点 ID 时，仅在配置的控制器地址唯一匹配时归到该控制器 AP；Mesh 节点可通过管理地址别名匹配，并可在手动上级列表中选择离线 AP。深色主题下同步修复硬件磁盘/温度模块和拓扑背景、卡片、文字、边框颜色。r4 的端口终端直挂判定、60 秒采集周期与相同快照不重复重绘也继续保留。


## 已安装 1.9.66-r1 的临时恢复方法

1.9.66-r1 的 RPC 执行权限有误。升级到 r5 前，可用 SSH 登录路由器执行：

```sh
chmod 755 /usr/libexec/rpcd/tgeek.wireless
/etc/init.d/rpcd restart
ubus -S list | grep -F tgeek.wireless
```

若最后一条命令能看到 `tgeek.wireless`，重新登录或刷新 LuCI 后，无线接入设置入口即可恢复。

## 下载与校验

在 [TGEEK Panel 1.9.66-r5 Release](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/tag/v1.9.66-r5) 下载对应包和 SHA256SUMS：

- OpenWrt 24.10：`luci-app-tgeek-panel_1.9.66-5_all.ipk`
- OpenWrt 25.x：`luci-app-tgeek-panel-1.9.66-r5.apk`

## 电脑下载后上传

LuCI 中打开“系统 → 软件包 → 上传软件包”，选择安装包并安装。也可以上传至路由器 `/tmp` 后执行：

```sh
# OpenWrt 24.10
opkg install /tmp/luci-app-tgeek-panel_1.9.66-5_all.ipk
/etc/init.d/rpcd restart
```

```sh
# OpenWrt 25.x
apk add --allow-untrusted /tmp/luci-app-tgeek-panel-1.9.66-r5.apk
/etc/init.d/rpcd restart
```

## 路由器在线下载并校验安装

路由器需能访问 GitHub，并已安装 curl、sha256sum。

### OpenWrt 24.10

```sh
(
  set -eu
  cd /tmp
  pkg='luci-app-tgeek-panel_1.9.66-5_all.ipk'
  base='https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.66-r5'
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
  pkg='luci-app-tgeek-panel-1.9.66-r5.apk'
  base='https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.66-r5'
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
tar -xzf TGEEK-Panel-1.9.66-r5-Source.tar.gz
cd source
sh build-ipk.sh /tmp
```

OpenWrt 25.x 使用 APK（需 apk-tools v3）：

```sh
tar -xzf TGEEK-Panel-1.9.66-r5-Source.tar.gz
cd source
sh build.sh
```

生成包名分别为 `luci-app-tgeek-panel_1.9.66-5_all.ipk` 和 `luci-app-tgeek-panel-1.9.66-r5.apk`。
