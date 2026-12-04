# TGEEK Panel 1.9.2：只恢复桌面宽度与原有分栏

本版保留 **1.9.1 已正常的拓扑全屏和手机显示**，只回退桌面监控页的两项样式：

- 恢复监控页最大宽度 **1440 CSS 像素**并居中；小于这个宽度时仍占用可用宽度。
- 去掉宽屏四列卡片和应用图表横向平铺，恢复原来的桌面分栏。

拓扑渲染文件 `topology.js`、手机样式、缩放/滚动/全屏/Esc、采集器和配置均与 1.9.1 相同。不会把整套功能回退至旧版本，不修改网络、交换机、AP、Docker、Nikki/Mihomo、mwan3、MosDNS 或原生 LuCI/主题文件。

## 下载

| 系统 | 安装包 |
|---|---|
| OpenWrt 24 / opkg | [luci-app-tgeek-panel_1.9.2-1_all.ipk](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel_1.9.2-1_all.ipk) |
| OpenWrt 25 / apk | [luci-app-tgeek-panel-1.9.2-r1.apk](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel-1.9.2-r1.apk) |

[校验文件](TGEEK-Panel-1.9.2-SHA256SUMS) · [当前源码](source) · [本版源码归档](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/TGEEK-Panel-1.9.2-Source.tar.gz) · [测试说明](source/tests/TOPOLOGY-RESULTS.md)

同一份源码构建 all/noarch IPK 和 APK，目标 OpenWrt 24/25 的 x86/64 与 ARM64。无架构专用二进制，实际固件依赖和设备兼容仍需实机验证。

## 安装或从 1.9.1 升级

可在 LuCI“系统 → 软件包 → 上传软件包”安装对应包；也可用下方命令。三份本插件配置文件升级时保留，不需要重新填写交换机认证或 AP 认证。APK 可能生成 `.apk-new`，不要用默认文件覆盖自己的配置。

建议先备份自己的配置（含私密认证，妥善保管）：

```sh
umask 077
tar -czf /tmp/tgeek-panel-settings.tar.gz -C /etc tgeek-panel
```

OpenWrt 24：

```sh
(
    set -eu
    cd /tmp
    curl -4 -fL --connect-timeout 10 --max-time 120 \
      'https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel_1.9.2-1_all.ipk' \
      -o 'luci-app-tgeek-panel_1.9.2-1_all.ipk'
    printf '%s\n' '334f8218205210664730ae13b70fc4c11606bffff1188c323b8650d775ff5a95  luci-app-tgeek-panel_1.9.2-1_all.ipk' | sha256sum -c -
    opkg install '/tmp/luci-app-tgeek-panel_1.9.2-1_all.ipk'
    /etc/init.d/rpcd restart
)
```

OpenWrt 25：

```sh
(
    set -eu
    cd /tmp
    curl -4 -fL --connect-timeout 10 --max-time 120 \
      'https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel-1.9.2-r1.apk' \
      -o 'luci-app-tgeek-panel-1.9.2-r1.apk'
    printf '%s\n' '813a5defc0edb049fc308bfb2bc4ee11791680e6b10b2a1dec32c7b894c3b3bb  luci-app-tgeek-panel-1.9.2-r1.apk' | sha256sum -c -
    apk add --allow-untrusted '/tmp/luci-app-tgeek-panel-1.9.2-r1.apk'
    /etc/init.d/rpcd restart
)
```


本次 APK 延续此前的未签名发行方式，仅为该次安装显式使用 `--allow-untrusted`；没有修改全局签名校验策略。依赖缺失时使用对应固件软件源，不强制覆盖或忽略依赖。`rpcd restart` 用于重新加载本插件权限，可能需要重新登录，不重启网络。

**安装后关闭旧面板标签页，重新登录 LuCI 并强制刷新**，以加载回退后的桌面样式。可核对：

```sh
cat /usr/share/tgeek-panel/version
```

应显示 `1.9.2-r1`。桌面恢复居中宽度与原分栏；拓扑“全屏查看”和手机模式保持 1.9.1 的行为。全屏画布仍可缩放，超出的部分仍可横向、纵向滚动。

## 原有可选功能与配置

交换机、AP 与公网地址归属查询的配置、只读边界和限制均未改变，继续参考 [1.9.1 的详细接入说明](TGEEK-Panel-1.9.1-Install.md#switch)。拓扑帮助链接保留该版本的通用接入说明；安装升级请使用本页的 1.9.2 包。

- `/etc/tgeek-panel/switches.json`：可选只读 SNMP 管理目标，恢复 `[]` 可停用。
- `/etc/tgeek-panel/access-points.json`：可选实验性 AP 本机读取，恢复 `[]` 可停用。
- `/etc/tgeek-panel/topology.json`：公网地址归属参考默认关闭。

不新增菜单或采集，不恢复已取消的 Egress。保留原有 OAF、Mihomo、MosDNS、PVE 监控及设备筛选、刷新位置保持。

## 系统升级后恢复

本插件的标准 sysupgrade 保留清单申请保留 `/etc/tgeek-panel/`，但不同固件或清空配置升级可能不保留，系统升级也可能移除额外安装的软件包。

先为新系统重新安装对应 IPK/APK 及所需的可选客户端，再恢复自己的配置备份并确认权限：

```sh
chmod 600 /etc/tgeek-panel/*.json
/etc/init.d/rpcd restart
```

只恢复自己的可信备份；不承诺任何固件升级后都无需重装。PVE 已正常采集无需重装。

## 卸载与回滚

卸载会移除整个 TGEEK 面板，修改后的配置可能保留；先备份。

```sh
# 按实际系统选择一个
opkg remove luci-app-tgeek-panel
apk del luci-app-tgeek-panel
```

需要回到 1.9.1，可从 [该版本说明](TGEEK-Panel-1.9.1-Install.md) 下载历史包，再执行对应命令：

```sh
# OpenWrt 24
opkg install --force-downgrade /tmp/luci-app-tgeek-panel_1.9.1-1_all.ipk
# OpenWrt 25
apk add --allow-untrusted /tmp/luci-app-tgeek-panel-1.9.1-r1.apk
/etc/init.d/rpcd restart
```

历史安装包不在本次修改中删除。回滚不修改网络、AP 或交换机设置。

## 验证范围

已检查拓扑渲染文件和采集文件与 1.9.1 字节一致；18 组前端回归覆盖原有页面、拓扑、设备筛选、缩放/滚动、全屏/Esc 和桌面宽度回退。隔离安装升级检查包含 IPK/APK 载荷一致、root 所有权、配置 0600、升级保留修改后的配置及卸载。

这些是自动化/模拟与隔离包检查；没有在用户实际 LuCI 主题、OpenWrt 24/25 或 ARM64 设备上完成视觉验证。本次不重新尝试先前被浏览器安全策略禁止的本地预览操作，也不把模拟测试说成实机通过。
