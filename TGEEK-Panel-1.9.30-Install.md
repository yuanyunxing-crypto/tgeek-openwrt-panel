# TGEEK Panel 1.9.30 安装与升级

可从 1.9.27 直接升级。全屏默认收起工具和说明，自动按窗口缩放至 50%–70%。普通视图和全屏均缩小节点卡片和行距。终端卡片优先显示 IPv4，标题与地址相同时只显示一次。全屏点击设备可在弹窗查看详情，并按 MAC 保存终端名称、图标和摄像头标记。 PVE Exporter 沿用 1.4.2。

## 下载

| 环境 | 下载 |
|---|---|
| OpenWrt 24 / opkg | [面板 1.9.30 IPK](luci-app-tgeek-panel_1.9.30-1_all.ipk) |
| OpenWrt 25 / apk | [面板 1.9.30 APK](luci-app-tgeek-panel-1.9.30-r1.apk) |
| PVE 宿主增强（沿用） | [TGEEK PVE 1.4.2](TGEEK-PVE-1.4.2-Install.md) |

[校验](TGEEK-Panel-1.9.30-SHA256SUMS) · [源码归档](TGEEK-Panel-1.9.30-Source.tar.gz) · [面板源码](source) · [PVE 源码](pve-source) · [四品牌接入与边界](TGEEK-WiFi-Identification-Plan.md)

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
  -o luci-app-tgeek-panel_1.9.30-1_all.ipk \
  'https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel_1.9.30-1_all.ipk' &&
echo '5ee1624335fe2c5eeee873fb2dd6192c3104641c24c5047f21fd2b4f91158edf  luci-app-tgeek-panel_1.9.30-1_all.ipk' | sha256sum -c - &&
opkg install /tmp/luci-app-tgeek-panel_1.9.30-1_all.ipk &&
/etc/init.d/rpcd restart
```

OpenWrt 25

```sh
cd /tmp &&
curl -4 -fL --connect-timeout 10 --max-time 120 \
  -o luci-app-tgeek-panel-1.9.30-r1.apk \
  'https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel-1.9.30-r1.apk' &&
echo 'c247f04ae35a4055c56158bdf7b324ceb89dd5d66cb9ac1a7255d9f97063d678  luci-app-tgeek-panel-1.9.30-r1.apk' | sha256sum -c - &&
apk add --allow-untrusted /tmp/luci-app-tgeek-panel-1.9.30-r1.apk &&
/etc/init.d/rpcd restart
```


APK 沿用未签名发行方式，命令中的 `--allow-untrusted` 只用于本次安装。通过 LuCI 上传软件包后，也需要重启 rpcd、重新登录并强制刷新。重启 rpcd 不需要重启网络。可用 `cat /usr/share/tgeek-panel/version` 确认版本为 `1.9.30-r1`。

## 交换机识别

打开「监控面板 → 网络拓扑 → 交换机识别」，添加已启用只读 SNMP 的交换机。当前最多配置四台，使用管理 IPv4 和 UDP 161。路由器需要有 `snmpwalk` 或 `snmpbulkwalk`。

- SNMPv3 选择 SHA/AES，填写 SNMP 用户名、认证密码和加密密码。认证及加密密码至少 8 个字符。
- SNMPv2c 填写只读团体字。现有 v2c 配置可继续使用。
- 编辑时留空会保留同一认证方式下的原密码。密码保存在 OpenWrt 上，界面不会回显。

## 终端名称与图标

在拓扑中点选有 MAC 的终端，然后选择「编辑名称与图标」。可设置电脑、手机、NAS、打印机、电视等图标。名称留空、图标选「自动识别」可清除自定义。保留原来的摄像头快捷标记。

标注保存在 `/etc/tgeek-panel/device-labels/`。升级后重启 rpcd 并重新登录 LuCI，再编辑一个终端并刷新页面，确认名称和图标保留。

## 标记摄像头

1. 打开「监控面板 → 网络拓扑」，点选已识别到 MAC 的终端。
2. 在节点详情点击「标为摄像头」。节点会显示摄像头图标和手动标记，可搜索「摄像头」定位。
3. 再次点选终端并点击「取消摄像头标记」，恢复自动识别结果。

标记按 MAC 存在 OpenWrt 的 `/etc/tgeek-panel/cameras/`。设备更换 IP 或从其他浏览器查看时仍可识别。MAC 变化后需要重新标记。编辑需要当前 LuCI 账号具有 `tgeek-device-labels` 写权限。备份 `/etc/tgeek-panel/` 时会一并备份标记。

## 查看 PVE 管理地址

当 PVE 采集地址可唯一对应当前宿主接口时，主机卡片显示「管理」和 IP，详情列出接口。仅承担管理地址展示的独立接口可折叠到主机卡片。有桥接或下游关系的网桥及物理口继续展示。宿主接口归属未确认时，卡片显示「采集」和 IP。

[PVE 接入设置](TGEEK-PVE-1.4.2-Install.md)

## 验证与回滚

安装后可标记一台摄像头，再刷新页面检查图标和搜索结果。PVE 环境可选择主机节点核对 IP 和接口。

回滚前备份 `/etc/tgeek-panel/`。下载 [1.9.27 安装包](TGEEK-Panel-1.9.27-Install.md#下载) 后，用 `opkg install --force-downgrade 旧包.ipk` 或 `apk add --allow-untrusted 旧包.apk` 安装对应版本，再重启 rpcd、重新登录并强制刷新。保留备份可供恢复到新版时使用。

已通过前端回归、多个窗口宽度的卡片防重叠测试及从 1.9.29 的隔离升级检查。实机尚未验证。
