# TGEEK Panel 1.9.64 安装、上传与在线拉取

本版恢复确认可正常获取拓扑的 1.9.55 采集与解析文件，并修复发布文件可执行权限丢失导致的 Permission denied；构建会校验 Lua 语法及 IPK 内采集脚本权限。基于该基线，兼容 OpenWrt 24.10（IPK）和 OpenWrt 25.x（APK）。新增修订包括 ASUS 在线标记待确认、保留最后已确认链路及 AP 待定位分组、刷新 20 秒超时释放页面状态、在线状态统一绿色，以及 Xiaomi MiWiFi 只读无线设备表读取。

## 下载与校验

在电脑浏览器打开 [TGEEK Panel 1.9.64 Release](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/tag/v1.9.64)，下载适用的包和 SHA256SUMS：

- OpenWrt 24.10：luci-app-tgeek-panel_1.9.64-1_all.ipk
- OpenWrt 25.x：luci-app-tgeek-panel-1.9.64-r1.apk

## 电脑下载后上传

LuCI 中打开「系统 → 软件包 → 上传软件包」，选择安装包并安装。也可以将包上传到路由器 /tmp 后执行：

```sh
# OpenWrt 24.10
opkg install /tmp/luci-app-tgeek-panel_1.9.64-1_all.ipk
/etc/init.d/rpcd restart
```

```sh
# OpenWrt 25.x
apk add --allow-untrusted /tmp/luci-app-tgeek-panel-1.9.64-r1.apk
/etc/init.d/rpcd restart
```

## 路由器在线下载并安装

路由器需能访问 GitHub，并有 curl、sha256sum。

### OpenWrt 24.10

```sh
(
  set -eu
  cd /tmp
  pkg='luci-app-tgeek-panel_1.9.64-1_all.ipk'
  base='https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.64'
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
  pkg='luci-app-tgeek-panel-1.9.64-r1.apk'
  base='https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.64'
  curl -fL --retry 3 --connect-timeout 10 --max-time 180 -o "$pkg" "$base/$pkg"
  curl -fL --retry 3 --connect-timeout 10 --max-time 60 -o SHA256SUMS "$base/SHA256SUMS"
  grep -F "  $pkg" SHA256SUMS | sha256sum -c -
  apk add --allow-untrusted "/tmp/$pkg"
  /etc/init.d/rpcd restart
  cat /usr/share/tgeek-panel/version
)
```

## 修订说明与识别范围

- ASUS 客户端表的 online=1 单独显示为“待确认”；不会单独建立当前在线或 Wi-Fi/有线链路。ASUS 当前无线关联表可作为实时 Wi-Fi 证据。
- 离线后保留最后一次已确认的父节点、接入方式和原采集时间，包括“AP 待定位”分组。旧租约与 ASUS 重复的历史在线标记不会刷新历史时间。
- 当前有效的 DHCP/邻居、无线关联、动态交换机端口记录可以更新已记住的链路。页面读取若超过 20 秒会释放刷新状态，用户可重新刷新。
- 在线终端及在线 Mesh/AP 状态显示绿色。仅 ASUS 在线标记且没有独立活动证据时仍显示待确认。
- Xiaomi MiWiFi 通过本机只读 API 获取无线客户端与在线 Mesh 节点。不同固件/API 版本的返回结构可能不同，读取失败不会伪造连接关系。
- Xiaomi 管理型交换机用通用 SNMP v2c/v3 或 Web MAC 表配置读取；无管理型交换机没有可供路由器识别的管理 API，需在拓扑中手动添加和标注。
- 交换机在线状态与端口 MAC 表读取能力分开显示；只有新鲜动态端口记录才用于替换终端历史接入路径。

安装后检查版本：

```sh
cat /usr/share/tgeek-panel/version
```

应显示 1.9.64-r1。退出 LuCI 后重新登录并强制刷新浏览器缓存。
