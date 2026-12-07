# TGEEK Panel 1.9.59 安装、上传与在线拉取

本版面向 OpenWrt 24.10（IPK）和 OpenWrt 25.x（APK），以 1.9.52 的拓扑布局为基线。终端离线后保留最后一次确认的父节点和接入方式，包括“AP 待定位”分组；ASUS 客户端表的在线标记只显示为待确认信息，不能单独改变在线状态或接入方式。只有新的近期关联、邻居或动态端口证据才替换历史链路。拓扑读取超过 20 秒会解除页面刷新锁，显示最近一次资料并允许再次刷新。IPK 使用 GNU tar 构建为 gzip 压缩 tar，符合 OpenWrt 24.10 的 opkg 格式；发布流程会校验外层与内层归档。

## Web 管理交换机说明

本版将 Web 管理页的 HTTP 探测与 MAC 表读取分开：登录重定向、401/403 等 HTTP 响应也会显示为 Web 页面可访问；这不代表已读取端口或 MAC 表。交换机详情中可直接打开 Web 管理页。首次登录后，是否能保持登录由交换机的 Cookie/session 机制和当前浏览器决定。

不同厂商的登录接口、令牌和页面实现不同，面板暂不通用自动提交账号密码。若要自动登录或读取交换机端口/MAC 表，请提供交换机品牌、具体型号、固件版本，以及登录页截图（遮住账号、密码和敏感信息）。

## Mesh AP 识别与有线回程

本版读取本地控制器/主路由当前 AP 状态。设置在「无线识别」中添加主 Mesh 或 AC 的管理地址和授权：

- **华硕 AiMesh**：选择 HTTP、本机 API、华硕。在线节点从 AiMesh 当前节点表确认；节点型号和固件一起采集。修复了“API 已报在线、已有拓扑卡片仍显示灰色”的状态合并问题。
- **小米 MiWiFi**：选择 HTTP、本机 API、小米。使用管理账号（用户名为 `admin`）和密码，通过路由器本机登录接口读取当前设备/AP 列表。接口随机型和固件变化，无法完成登录或字段不匹配时会显示本轮读取失败，不会凭终端在线推断节点在线。
- **锐捷 AC**：选择 SSH，只读密钥方式。读取 `show ap-config summary` 当前 AP 汇总及无线客户端表。
- **H3C AC**：选择 SSH，只读密钥方式。读取 `display wlan ap all address`、`display wlan ap all` 与当前无线客户端表。H3C SNMP 方式仍用于当前无线关联 MAC 采集；要显示 AP 节点状态和管理地址，请配置 AC 的 SSH 只读账号和密钥。

本版不会调用设置/重启/加入 Mesh 等写接口，也不会使用云端账号。Mesh AP 使用有线回程时，必须能获得 AP 管理 MAC 的当前交换机动态 MAC 转发表记录；MAC 唯一映射到端口后，AP 卡片挂到该交换机端口下。若是非管理交换机、未开启/未授权 MAC 表读取，节点仍能按控制器数据显示在线，但具体端口无法确认。不会把这类有线节点画成无线回程。

各厂商产品线、控制器型号和固件命令输出不同。若采集诊断显示读取失败，请提供 AP/AC 的具体型号、固件版本、所选采集方式和隐藏敏感信息后的只读命令输出；不要发送密码、私钥或 SNMP 团体名。

## 下载文件

打开 [TGEEK Panel 1.9.59 GitHub Release](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/tag/v1.9.59)，下载：

- OpenWrt 24.10：`luci-app-tgeek-panel_1.9.59-1_all.ipk`
- OpenWrt 25.x：`luci-app-tgeek-panel-1.9.59-r1.apk`
- 可选：`SHA256SUMS` 和 `TGEEK-Panel-1.9.59-Source.tar.gz`

安装前请按设备系统选择正确的软件包。不要把 APK 装到 OpenWrt 24，也不要把 IPK 装到 OpenWrt 25。

## 方法一：下载到电脑，再上传到路由器

### OpenWrt 24.10 / IPK

1. 在电脑浏览器打开上面的 Release 页面，下载 IPK。
2. 登录 LuCI，进入「系统 → 软件包」，选择「上传软件包」，上传该 IPK 并安装。
3. 安装后从 LuCI 退出并重新登录，强制刷新浏览器页面。

也可以先把 IPK 上传到路由器的 `/tmp`，再通过 SSH 安装：

```sh
opkg install /tmp/luci-app-tgeek-panel_1.9.59-1_all.ipk
/etc/init.d/rpcd restart
```

### OpenWrt 25.x / APK

1. 在电脑浏览器打开 Release 页面，下载 APK。
2. 可在 LuCI「系统 → 软件包」上传 APK 到路由器的临时目录；如果页面直接安装提示签名不受信任，请改用下面的 SSH 命令。
3. 通过 SSH 执行本地安装命令：

```sh
apk add --allow-untrusted /tmp/luci-app-tgeek-panel-1.9.59-r1.apk
/etc/init.d/rpcd restart
```

本版 APK 沿用未签名发行方式。上面的 `--allow-untrusted` 只适用于本地安装此 APK；建议先按「校验下载文件」章节核对 SHA256。

## 方法二：在路由器上在线拉取并安装

路由器需要能访问 GitHub，且已安装 `curl` 和 `sha256sum`。下面的命令先下载安装包与校验清单，校验通过后才安装。OpenWrt 24 与 OpenWrt 25 请分别运行对应命令。

### OpenWrt 24.10 / IPK

```sh
(
  set -eu
  cd /tmp
  pkg='luci-app-tgeek-panel_1.9.59-1_all.ipk'
  base='https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.59'
  curl -fL --retry 3 --connect-timeout 10 --max-time 180 -o "$pkg" "$base/$pkg"
  curl -fL --retry 3 --connect-timeout 10 --max-time 60 -o SHA256SUMS "$base/SHA256SUMS"
  grep -F "  $pkg" SHA256SUMS | sha256sum -c -
  opkg install "/tmp/$pkg"
  /etc/init.d/rpcd restart
  cat /usr/share/tgeek-panel/version
)
```

### OpenWrt 25.x / APK

```sh
(
  set -eu
  cd /tmp
  pkg='luci-app-tgeek-panel-1.9.59-r1.apk'
  base='https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.59'
  curl -fL --retry 3 --connect-timeout 10 --max-time 180 -o "$pkg" "$base/$pkg"
  curl -fL --retry 3 --connect-timeout 10 --max-time 60 -o SHA256SUMS "$base/SHA256SUMS"
  grep -F "  $pkg" SHA256SUMS | sha256sum -c -
  apk add --allow-untrusted "/tmp/$pkg"
  /etc/init.d/rpcd restart
  cat /usr/share/tgeek-panel/version
)
```

如果提示没有 `curl`，先用当前固件配置的软件源安装 `curl`，或使用方法一从电脑下载并上传。在线安装不会要求关闭依赖检查。

## 校验下载文件

把安装包与 `SHA256SUMS` 放在同一目录，在该目录运行：

```sh
sha256sum -c SHA256SUMS
```

如只下载了其中一个安装包，可运行：

```sh
grep -F '  luci-app-tgeek-panel_1.9.59-1_all.ipk' SHA256SUMS | sha256sum -c -
# 或
grep -F '  luci-app-tgeek-panel-1.9.59-r1.apk' SHA256SUMS | sha256sum -c -
```

## 安装后确认

```sh
cat /usr/share/tgeek-panel/version
/etc/init.d/rpcd restart
```

版本应显示 `1.9.59-r1`。退出 LuCI 后重新登录并强制刷新。此操作不重启网络，也不需要卸载 1.9.52。已有无线识别、交换机识别和终端标注配置会保留。

## 回滚

如需回到 1.9.52，请从仓库的 `main` 分支下载原包。OpenWrt 24 使用 `opkg install --force-downgrade`；OpenWrt 25 使用 `apk add --allow-untrusted`。安装后重启 rpcd、重新登录 LuCI 并强制刷新。