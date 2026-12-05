# TGEEK Panel 1.9.11 安装与升级

1.9.11 基于 1.9.11，合入手机、桌面窗口和全屏的拓扑排列补丁，并新增 PVE 与 OpenWrt 接口对应。面板继续使用 PVE Exporter 1.4.2 的当前快照。

## 在拓扑中查看 PVE 网卡

监控面板的网络拓扑上方直接显示网桥、VM 网卡、OpenWrt 设备和逻辑接口。示例为 `vmbr0 / net0 → eth0 → lan`，实际对应以本机当前快照为准。

| 显示 | 依据与层级 |
|---|---|
| 桥成员已观测 | PVE 配置与 OpenWrt 网卡 MAC 匹配，且宿主快照存在对应桥成员。直接归属 VM 的网卡分支挂到对应 PVE 网桥。 |
| 仅配置 · 桥成员未观测 | 已匹配虚拟机网卡配置，当前缺少桥成员观测，保留原层级。 |
| 宿主桥物理成员 | 显示宿主快照记录的物理成员。多成员网桥可能有多条路径，列表不说明某次流量走了哪个口。 |
| PVE VLAN | 显示 VM 网卡配置的 VLAN tag。OpenWrt 内部的 VLAN 和 WAN/LAN 逻辑接口沿用各自的采集关系。 |

OpenWrt 内部网桥关系保留。遇到多个网卡共同承载的逻辑接口，图中保留现有父级，摘要仍可查看对应关系。未匹配、过期或完全直通且没有虚拟网卡对应时，继续显示本机拓扑。搜索支持 `vmbr0` 或 `net0`。

## 下载

| 环境 | 下载 |
|---|---|
| OpenWrt 24 / opkg | [面板 1.9.11 IPK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel_1.9.11-1_all.ipk) |
| OpenWrt 25 / apk | [面板 1.9.11 APK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel-1.9.11-r1.apk) |
| PVE 宿主增强（沿用） | [TGEEK PVE 1.4.2](TGEEK-PVE-1.4.2-Install.md) |

[校验](TGEEK-Panel-1.9.11-SHA256SUMS) · [源码归档](TGEEK-Panel-1.9.11-Source.tar.gz) · [面板源码](source) · [PVE 源码](pve-source) · [四品牌接入与边界](TGEEK-WiFi-Identification-Plan.md)

同一 all/noarch 源码面向 OpenWrt 24/25、x86/64 与 ARM64。PVE 增强依赖宿主采集器资料可读；本次无需改动已安装的 1.4.2。裸机不安装 PVE 组件。

## 安装或升级

先在本机备份 TGEEK 设置，备份包含认证信息，请自己保管，不要贴到公开日志：

```sh
umask 077
tar -czf /tmp/tgeek-panel-settings.tar.gz -C /etc tgeek-panel
```

可在 LuCI 软件包页上传对应安装包，也可执行以下命令。缺少依赖时使用当前固件匹配的软件源安装，不强制忽略依赖。

OpenWrt 24：

```sh
cd /tmp
curl -4 -fL --connect-timeout 10 --max-time 120 \
  -o luci-app-tgeek-panel_1.9.11-1_all.ipk \
  'https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel_1.9.11-1_all.ipk'
echo '8fe71881eda6fe86e03c4b83fdd2029b762766921fc318c05de9cc17892e5f90  luci-app-tgeek-panel_1.9.11-1_all.ipk' | sha256sum -c -
opkg install /tmp/luci-app-tgeek-panel_1.9.11-1_all.ipk
/etc/init.d/rpcd restart
```

OpenWrt 25：

```sh
cd /tmp
curl -4 -fL --connect-timeout 10 --max-time 120 \
  -o luci-app-tgeek-panel-1.9.11-r1.apk \
  'https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel-1.9.11-r1.apk'
echo '9f91f8985afdc809c8421cadbd16835dc47db61c1b69a3a3a1cc40d2c0cdc0e7  luci-app-tgeek-panel-1.9.11-r1.apk' | sha256sum -c -
apk add --allow-untrusted /tmp/luci-app-tgeek-panel-1.9.11-r1.apk
/etc/init.d/rpcd restart
```

APK 沿用本项目未签名发行方式，显式允许此本地包，不改全局信任策略。rpcd 重启用于加载新增插件接口与权限，可能需要重新登录，不重启网络。若从 1.9.10-r1 升级，直接安装新包即可，不必卸载或重填无线认证。关闭旧监控标签页、重新登录并强制刷新；版本文件应为 `1.9.11-r1`。升级包保留修改过的 switches.json、access-points.json、topology.json。

## 验证与回滚

用 `cat /usr/share/tgeek-panel/version` 检查版本应为 `1.9.11-r1`。在普通窗口和全屏中检查两条典型路径，再使用“适应窗口”重新排布。横向空间较多时，密集分支可使用更多列，手机端保留滚动。

回滚到 [1.9.10](TGEEK-Panel-1.9.10-Install.md) 前备份本地 TGEEK 配置。OpenWrt 24 使用 `opkg install --force-downgrade` 安装 1.9.10 IPK。OpenWrt 25 显式安装 1.9.10 APK。随后重启 rpcd、重新登录并强制刷新。PVE Exporter 继续使用 1.4.2。

27 项 Node 用例通过，隔离 APK 从 1.9.10 升级、配置保留与卸载通过。隔离检查模拟依赖并禁用安装脚本。OpenWrt 和 PVE 实机尚待验证。

[无线识别和可选依赖](TGEEK-Panel-1.9.10-Install.md#第一次接入无线来源) · [PVE 接入说明](TGEEK-PVE-1.4.2-Install.md)
