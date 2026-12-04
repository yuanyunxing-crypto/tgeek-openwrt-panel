# TGEEK Panel 1.9.3：恢复 1.8.3 桌面显示，嵌入全屏拓扑预览

本版处理桌面监控页被挤成狭窄竖条的问题，按已正常的版本恢复显示：

- **桌面监控页采用 1.8.3 的完整样式规则**，包括原来的宽度、居中与分栏。桌面明确重置页面及模块的尺寸隔离为默认状态，避免只改 1440px 上限仍遗留收缩条件。
- 手机保留 1.9.2 的有效样式；新增响应规则仅在手机宽度条件下生效。
- **普通桌面拓扑是最新全屏画法的缩小预览**：使用相同连接与排布，再缩小适配当前画布宽高。点击“全屏查看”看详细内容。
- 全屏和手机继续使用原布局/缩放分支，保留 Esc、搜索、手动缩放、双向滚动及刷新位置保持。

采集器、交换机/AP 配置、原有 OAF/Mihomo/MosDNS/PVE 功能不变。本次不修改原生 LuCI、主题文件、网络、路由、防火墙、DNS、Docker、Nikki 或交换机/AP 设置，不增加菜单。

## 下载

| 系统 | 安装包 |
|---|---|
| OpenWrt 24 / opkg | [luci-app-tgeek-panel_1.9.3-1_all.ipk](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel_1.9.3-1_all.ipk) |
| OpenWrt 25 / apk | [luci-app-tgeek-panel-1.9.3-r1.apk](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel-1.9.3-r1.apk) |

[SHA256 校验](TGEEK-Panel-1.9.3-SHA256SUMS) · [源码](source) · [本版源码归档](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/TGEEK-Panel-1.9.3-Source.tar.gz) · [测试范围](source/tests/TOPOLOGY-RESULTS.md)

两包为同源码 all/noarch，目标 OpenWrt 24/25 的 x86/64、ARM64；实际固件依赖和实机兼容仍需核对。

## 安装或升级

可用 LuCI“系统 → 软件包 → 上传软件包”上传对应包，或者使用以下 SSH 命令。原有本插件配置保留，无需重新填写交换机或 AP 认证。

先备份自己的配置（含私密认证，请妥善保管）：

```sh
umask 077
tar -czf /tmp/tgeek-panel-settings.tar.gz -C /etc tgeek-panel
```

### OpenWrt 24 / opkg

```sh
set -eu
cd /tmp
curl -4 -fL --connect-timeout 10 --max-time 120 \
  -o luci-app-tgeek-panel_1.9.3-1_all.ipk \
  'https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel_1.9.3-1_all.ipk'
echo 'c1b6627180463fa0a4341dff515e4b44907234415dad9252ea6a5f867cd9d52a  luci-app-tgeek-panel_1.9.3-1_all.ipk' | sha256sum -c -
opkg install ./luci-app-tgeek-panel_1.9.3-1_all.ipk
/etc/init.d/rpcd restart
```

### OpenWrt 25 / apk

```sh
set -eu
cd /tmp
curl -4 -fL --connect-timeout 10 --max-time 120 \
  -o luci-app-tgeek-panel-1.9.3-r1.apk \
  'https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel-1.9.3-r1.apk'
echo '425d79a6c66f2f9ddbe9f86bfab6f698dc518392618f6112a8ccfc9293855c9a  luci-app-tgeek-panel-1.9.3-r1.apk' | sha256sum -c -
apk add --allow-untrusted ./luci-app-tgeek-panel-1.9.3-r1.apk
/etc/init.d/rpcd restart
```


APK 延续此前的未签名发行方式，仅为本次安装显式使用 `--allow-untrusted`，不修改全局签名策略。依赖缺失时从与固件匹配的软件源安装，不强制覆盖或忽略依赖。`rpcd restart` 加载本插件权限，可能需要重新登录，不重启网络。

**安装后关闭旧面板标签页，重新登录 LuCI 并强制刷新。** 这是为了加载已恢复的桌面样式，而非只更新包版本。核对：

```sh
cat /usr/share/tgeek-panel/version
```

应为 `1.9.3-r1`。普通监控页应呈现原桌面分栏，拓扑为画布内缩略预览；全屏和手机的使用方式不变。不要为了本次显示修复改网络或更换主题。

## 配置与系统升级恢复

三个配置文件不改变：

- `/etc/tgeek-panel/switches.json`：可选只读 SNMP 管理目标。
- `/etc/tgeek-panel/access-points.json`：可选实验性 AP 本机读取。
- `/etc/tgeek-panel/topology.json`：公网地址归属参考，默认关闭。

完整只读接入说明可继续参考 [1.9.1 的通用说明](TGEEK-Panel-1.9.1-Install.md#switch)，安装升级使用本页的新包。拓扑帮助链接保留旧版通用接入说明，不影响本次显示修复。

标准 sysupgrade 保留清单申请保留 `/etc/tgeek-panel/`，但固件升级可能移除额外软件包，清空配置升级也可能不保留。升级前备份；升级后先为新系统重新安装对应包与所需客户端，再恢复自己的可信配置、核对 0600 权限、重启 rpcd 并重新登录。APK 的 `.apk-new` 不要盲目覆盖自己的配置。不承诺任意固件升级后免重装，PVE 已正常采集无需重装。

## 卸载与回滚

先备份配置，按包管理器选择：

```sh
opkg remove luci-app-tgeek-panel
apk del luci-app-tgeek-panel
```

卸载移除整个 TGEEK 面板，修改过的配置可能保留。历史包保留，可按 [1.9.2 说明](TGEEK-Panel-1.9.2-Install.md) 下载原包后执行：

```sh
# OpenWrt 24
opkg install --force-downgrade /tmp/luci-app-tgeek-panel_1.9.2-1_all.ipk
# OpenWrt 25
apk add --allow-untrusted /tmp/luci-app-tgeek-panel-1.9.2-r1.apk
/etc/init.d/rpcd restart
```

回滚显示版本不会改变路由器、交换机或 AP 的转发配置。

## 验证与限制

已进行 1.8.3 桌面样式条件比对、1.9.2 手机样式比对、桌面预览宽高适配、手机/全屏布局结果一致性检查、原有前端回归，以及隔离双包载荷/权限/升级保留检查。

这些检查使用样式规则和模拟数据，不等同于实际 LuCI 主题的浏览器视觉验证。用户实际设备、OpenWrt 24/25/ARM64 实机显示仍需确认。

技术背景：[CSS Containment 规范的尺寸隔离说明](https://www.w3.org/TR/css-contain-2/#size-containment)。尺寸隔离会改变基于内容的固有尺寸计算；它与自动宽度宿主组合时可能导致收缩。本文不声称已远程读取用户主题的实际计算样式。
