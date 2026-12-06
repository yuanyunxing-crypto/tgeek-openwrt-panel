# TGEEK Panel 1.9.52 试用版

基于 1.9.51。首次打开拓扑时先读取 OpenWrt 本机网络，可选的 AP、交换机、PVE 等资料随后补充。只有旧链路的终端最多保留到最后有效接入证据后的 90 秒。有效租约、静态绑定、当前动态转发表等独立记录仍可显示，界面按证据标注状态。ASUS 无线关联表与客户端在线标记分别显示，明确离线的 ASUS 无线记录会被跳过。

## 在线安装或升级

在路由器的 SSH 终端运行与你的 OpenWrt 版本对应的命令。需要已安装 `curl`，以及可访问 GitHub 和本机固件对应的软件源。命令先备份 TGEEK 面板配置，再下载和校验安装包。校验通过后才安装。

### OpenWrt 24 / opkg

```sh
(
  set -eu
  umask 077
  workdir=$(mktemp -d /tmp/tgeek-panel-1.9.52.XXXXXX)
  cd "$workdir"
  if [ -d /etc/tgeek-panel ]; then
    tar -czf "$workdir/settings-backup.tar.gz" -C /etc tgeek-panel
    printf '%s\n' "配置备份保存在 $workdir/settings-backup.tar.gz"
  fi
  curl -fL --connect-timeout 10 --max-time 120 \
    -o 'luci-app-tgeek-panel_1.9.52-1_all.ipk' \
    'https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel_1.9.52-1_all.ipk'
  printf '%s\n' '46d142af4157a3189dc6f9b463e2f54254159c810e058ae165908b47bc7bfd98  luci-app-tgeek-panel_1.9.52-1_all.ipk' | sha256sum -c -
  opkg install "./luci-app-tgeek-panel_1.9.52-1_all.ipk"
  /etc/init.d/rpcd restart
  cat /usr/share/tgeek-panel/version
)
```

### OpenWrt 25 / apk

```sh
(
  set -eu
  umask 077
  workdir=$(mktemp -d /tmp/tgeek-panel-1.9.52.XXXXXX)
  cd "$workdir"
  if [ -d /etc/tgeek-panel ]; then
    tar -czf "$workdir/settings-backup.tar.gz" -C /etc tgeek-panel
    printf '%s\n' "配置备份保存在 $workdir/settings-backup.tar.gz"
  fi
  curl -fL --connect-timeout 10 --max-time 120 \
    -o 'luci-app-tgeek-panel-1.9.52-r1.apk' \
    'https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel-1.9.52-r1.apk'
  printf '%s\n' 'b708c0e42b663946f26ec520fb73abc9595b9f4f87ab4a29b548e38076768b67  luci-app-tgeek-panel-1.9.52-r1.apk' | sha256sum -c -
  apk add --allow-untrusted "./luci-app-tgeek-panel-1.9.52-r1.apk"
  /etc/init.d/rpcd restart
  cat /usr/share/tgeek-panel/version
)
```

APK 沿用 1.9.51 的未签名打包方式，命令仅为本次经过 SHA256 校验的安装启用 `--allow-untrusted`。安装后重新登录 LuCI 并强制刷新网页，版本应显示 `1.9.52-r1`。备份在 `/tmp`，如需长时间保留请另存。

[IPK](luci-app-tgeek-panel_1.9.52-1_all.ipk) · [APK](luci-app-tgeek-panel-1.9.52-r1.apk) · [SHA256](TGEEK-Panel-1.9.52-SHA256SUMS) · [源码归档](TGEEK-Panel-1.9.52-Source.tar.gz) · [无线与交换机配置](TGEEK-Panel-1.9.51-Install.md#管理已保存的无线连接)

## 实机验证

- 首次进入拓扑时，观察本机拓扑能否先出现，再补齐 AP / 交换机资料。
- 让一台已确认在 ASUS 上的无线终端下线。核对 ASUS 在线标记、OpenWrt 邻居表或转发表均已不再提供当前证据时，该终端不应继续留在拓扑里。若 ASUS 持续报告在线，先查看详情中的具体表名与接入采样。
- 检查 ASUS、交换机及设备标注原有配置是否保留。此版本已通过隔离测试，TGEEK 实机待验证。

## 回滚

从 [1.9.51 安装页](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/blob/main/TGEEK-Panel-1.9.51-Install.md#下载) 下载原包并放入路由器的 `/tmp`。OpenWrt 24 执行 `opkg install --force-downgrade /tmp/luci-app-tgeek-panel_1.9.51-1_all.ipk`。OpenWrt 25 执行 `apk add --allow-untrusted /tmp/luci-app-tgeek-panel-1.9.51-r1.apk`。安装后重启 rpcd，重新登录 LuCI 并强制刷新。
