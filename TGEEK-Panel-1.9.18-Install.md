# TGEEK Panel 1.9.18 安装与升级

可直接从 1.9.16 或 1.9.17 安装本版。1.9.18 缩短拓扑卡片间距和连线留白，预览和全屏均按可用宽度重排，自动布局保留 100% 卡片尺寸。包含 1.9.17 的 PVE 管理端点去重及 DHCP 租约终端归集。 PVE Exporter 继续使用 1.4.2。

## 下载

| 环境 | 下载 |
|---|---|
| OpenWrt 24 / opkg | [面板 1.9.18 IPK](luci-app-tgeek-panel_1.9.18-1_all.ipk) |
| OpenWrt 25 / apk | [面板 1.9.18 APK](luci-app-tgeek-panel-1.9.18-r1.apk) |
| PVE 宿主增强（沿用） | [TGEEK PVE 1.4.2](TGEEK-PVE-1.4.2-Install.md) |

[校验](TGEEK-Panel-1.9.18-SHA256SUMS) · [源码归档](TGEEK-Panel-1.9.18-Source.tar.gz) · [面板源码](source) · [PVE 源码](pve-source) · [四品牌接入与边界](TGEEK-WiFi-Identification-Plan.md)

同一 all/noarch 源码面向 OpenWrt 24/25、x86/64 与 ARM64。PVE 增强依赖宿主采集器资料可读；本次无需改动已安装的 1.4.2。裸机不安装 PVE 组件。

## 安装或升级

先在本机备份 TGEEK 设置，备份包含认证信息，请自己保管，不要贴到公开日志

```sh
umask 077
tar -czf /tmp/tgeek-panel-settings.tar.gz -C /etc tgeek-panel
```

可在 LuCI 软件包页上传对应安装包，也可执行以下命令。缺少依赖时使用当前固件匹配的软件源安装，不强制忽略依赖。

OpenWrt 24

```sh
cd /tmp &&
curl -4 -fL --connect-timeout 10 --max-time 120 \
  -o luci-app-tgeek-panel_1.9.18-1_all.ipk \
  'https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel_1.9.18-1_all.ipk' &&
echo '98abc3d18370c1dc5ab5726e1b0bc100a0f761e71963f0db9ae077d8e6007eaa  luci-app-tgeek-panel_1.9.18-1_all.ipk' | sha256sum -c - &&
opkg install /tmp/luci-app-tgeek-panel_1.9.18-1_all.ipk &&
/etc/init.d/rpcd restart
```

OpenWrt 25

```sh
cd /tmp &&
curl -4 -fL --connect-timeout 10 --max-time 120 \
  -o luci-app-tgeek-panel-1.9.18-r1.apk \
  'https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel-1.9.18-r1.apk' &&
echo '6e87a0be7f153e2cb3dbc2b85d4706c85ee1a4da69ba34588e69ef1b9e560521  luci-app-tgeek-panel-1.9.18-r1.apk' | sha256sum -c - &&
apk add --allow-untrusted /tmp/luci-app-tgeek-panel-1.9.18-r1.apk &&
/etc/init.d/rpcd restart
```


APK 沿用未签名发行方式，命令中的 `--allow-untrusted` 只用于本次安装。通过 LuCI 上传软件包后，也需要重启 rpcd、重新登录并强制刷新。重启 rpcd 不需要重启网络。可用 `cat /usr/share/tgeek-panel/version` 确认版本为 `1.9.18-r1`。

## 标记摄像头

1. 打开「监控面板 → 网络拓扑」，点选已识别到 MAC 的终端。
2. 在节点详情点击「标为摄像头」。节点会显示摄像头图标和手动标记，可搜索「摄像头」定位。
3. 再次点选终端并点击「取消摄像头标记」，恢复自动识别结果。

标记按 MAC 存在 OpenWrt 的 `/etc/tgeek-panel/cameras/`。设备更换 IP 或从其他浏览器查看时仍可识别。MAC 变化后需要重新标记。编辑需要当前 LuCI 账号具有 `tgeek-device-labels` 写权限。备份 `/etc/tgeek-panel/` 时会一并备份标记。

## 查看 PVE 管理地址

当 PVE 采集地址可唯一对应当前宿主接口时，主机卡片显示「管理」和 IP，详情列出接口。仅承担管理地址展示的独立接口可折叠到主机卡片。有桥接或下游关系的网桥及物理口继续展示。宿主接口归属未确认时，卡片显示「采集」和 IP。

[PVE 接入设置](TGEEK-PVE-1.4.2-Install.md) · [PVE 网卡对应与拓扑布局](TGEEK-Panel-1.9.11-Install.md)

## 验证与回滚

安装后可标记一台摄像头，再刷新页面检查图标和搜索结果。PVE 环境可选择主机节点核对 IP 和接口。

回滚前备份 `/etc/tgeek-panel/`。下载 [1.9.16 安装包](TGEEK-Panel-1.9.16-Install.md#下载) 后，用 `opkg install --force-downgrade 旧包.ipk` 或 `apk add --allow-untrusted 旧包.apk` 安装对应版本，再重启 rpcd、重新登录并强制刷新。保留备份可供恢复到新版时使用。

实机验证时，在普通视图和全屏分别点一次「适应窗口」，检查节点保持 100%，LAN 仍独占一行。确认已匹配的 PVE 管理地址只在宿主节点展示。仍有有效 DHCP 租约但缺少在线证据的终端显示「DHCP 保留 · 在线未确认」。

本地已通过前端、Lua 拓扑回归和从 1.9.17 的隔离升级检查。实机尚未验证。
