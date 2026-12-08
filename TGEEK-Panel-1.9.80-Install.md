# TGEEK Panel 1.9.80 正式版安装说明

## 本版采集策略

仪表盘仍使用现有 5 秒刷新周期读取轻量系统数据；逐终端流量不再在每次页面 RPC 中同步遍历连接表。页面活跃期间，脚本读取最近一次完整快照，并按需启动后台单实例扫描，扫描启动间隔至少 25 秒，流量显示目标约 30 秒更新。

每次连接表采集最多运行 8 秒、处理 100,000 条记录；状态文件上限 8 MiB，RPC 报告上限 48 KiB。采集失败或超限时不发布部分结果，继续保留上次完整快照。没有常驻事件监听器或后台守护进程。事件监听需等目标路由器支持、内存边界和事件丢失后的全量校准经过验证后再启用。

## 下载与校验

Release：[TGEEK Panel 1.9.80](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/tag/v1.9.80)

- OpenWrt 24.10：`luci-app-tgeek-panel_1.9.80-1_all.ipk`
- OpenWrt 25.x：`luci-app-tgeek-panel-1.9.80-r1.apk`

下载对应安装包与 `SHA256SUMS` 后，在安装包所在目录执行相应校验：

```sh
grep -F '  luci-app-tgeek-panel_1.9.80-1_all.ipk' SHA256SUMS | sha256sum -c -
```

```sh
grep -F '  luci-app-tgeek-panel-1.9.80-r1.apk' SHA256SUMS | sha256sum -c -
```

## OpenWrt 24.10（IPK）

LuCI 上传软件包或 SSH 安装均可：

```sh
cd /tmp
pkg='luci-app-tgeek-panel_1.9.80-1_all.ipk'
base='https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.80'
curl -fL --retry 3 --connect-timeout 10 --max-time 180 -o "$pkg" "$base/$pkg"
curl -fL --retry 3 --connect-timeout 10 --max-time 60 -o SHA256SUMS "$base/SHA256SUMS"
grep -F "  $pkg" SHA256SUMS | sha256sum -c -
opkg install "/tmp/$pkg"
/etc/init.d/rpcd restart
cat /usr/share/tgeek-panel/version
```

## OpenWrt 25.x（APK）

LuCI 上传软件包或 SSH 安装均可：

```sh
cd /tmp
pkg='luci-app-tgeek-panel-1.9.80-r1.apk'
base='https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.9.80'
curl -fL --retry 3 --connect-timeout 10 --max-time 180 -o "$pkg" "$base/$pkg"
curl -fL --retry 3 --connect-timeout 10 --max-time 60 -o SHA256SUMS "$base/SHA256SUMS"
grep -F "  $pkg" SHA256SUMS | sha256sum -c -
apk add --allow-untrusted "/tmp/$pkg"
/etc/init.d/rpcd restart
cat /usr/share/tgeek-panel/version
```

## 源码构建

下载 Release 中的 `TGEEK-Panel-1.9.80-Source.tar.gz` 后，在解压的 `source` 目录中：

```sh
# OpenWrt 24.10
sh build-ipk.sh /tmp

# OpenWrt 25.x（需 apk-tools v3）
sh build.sh
```

## 升级后

关闭旧 LuCI 标签页，重新登录并强制刷新浏览器缓存。PVE Exporter 与 OpenWrt 面板分开安装；安装 PVE 宿主采集器请参阅 [PVE 安装总览](TGEEK-PVE-Install.md)。
