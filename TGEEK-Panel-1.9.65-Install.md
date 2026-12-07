# TGEEK Panel 1.9.65 安装、上传与在线拉取

本版基于 1.9.64，修复领势 AP/Mesh 在线判定。控制器 JNAP 登录仅确认控制器可达；本轮领势节点/回程记录、映射到节点的新鲜终端关联，以及少量无凭据的管理 IP 定向探测可确认对应 Mesh 节点。仅发现但没有在线证据的节点保持待确认；控制器离线标记不会覆盖真实终端关联。采集器最多探测 2 个私有管理地址，单次 1 秒超时，不向节点发送管理账号或密码。仍兼容 OpenWrt 24.10（IPK）和 OpenWrt 25.x（APK），并保留 1.9.64 的拓扑、历史链路与在线状态修复。

## 下载与校验

在电脑浏览器打开 [TGEEK Panel 1.9.65 Release](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/tag/v1.9.65)，下载适用的包和 SHA256SUMS：

- OpenWrt 24.10：luci-app-tgeek-panel_1.9.65-1_all.ipk
- OpenWrt 25.x：luci-app-tgeek-panel-1.9.65-r1.apk

## 电脑下载后上传

LuCI 中打开「系统 → 软件包 → 上传软件包」，选择安装包并安装。也可以将包上传到路由器 /tmp 后执行：

```sh
# OpenWrt 24.10
opkg install /tmp/luci-app-tgeek-panel_1.9.65-1_all.ipk
/etc/init.d/rpcd restart
```

```sh
# OpenWrt 25.x
apk add --allow-untrusted /tmp/luci-app-tgeek-panel-1.9.65-r1.apk
/etc/init.d/rpcd restart
```

## 路由器在线下载并安装

路由器需能访问 GitHub，并有 curl、sha256sum。

### OpenWrt 24.10

```sh
(
  set -eu
  cd /tmp
  pkg='luci-app-tgeek-panel_1.9.65-1_all.ipk'
  base='https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.65'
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
  pkg='luci-app-tgeek-panel-1.9.65-r1.apk'
  base='https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.65'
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
- Linksys 控制器登录成功只代表控制器可达；不会因此把所有 Mesh 子节点判在线。新鲜的节点或回程记录、可映射到 Mesh 节点的新鲜客户端连接，或最多 2 个私有管理 IP 的无凭据定向 HTTP 响应，才可确认对应节点。控制器的离线标记不会抹掉有效子设备关联；只有发现而没有在线证据的 Mesh 节点保持待确认。
- Xiaomi MiWiFi 通过本机只读 API 获取无线客户端与在线 Mesh 节点。不同固件/API 版本的返回结构可能不同，读取失败不会伪造连接关系。
- Xiaomi 管理型交换机用通用 SNMP v2c/v3 或 Web MAC 表配置读取；无管理型交换机没有可供路由器识别的管理 API，需在拓扑中手动添加和标注。
- 交换机在线状态与端口 MAC 表读取能力分开显示；只有新鲜动态端口记录才用于替换终端历史接入路径。

安装后检查版本：

```sh
cat /usr/share/tgeek-panel/version
```

应显示 1.9.65-r1。退出 LuCI 后重新登录并强制刷新浏览器缓存。
