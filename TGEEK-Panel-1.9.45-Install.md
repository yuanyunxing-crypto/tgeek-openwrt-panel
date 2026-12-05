# TGEEK Panel 1.9.45 安装与升级

可从 1.9.44 直接升级。交换机下的同级设备会利用当前行的剩余宽度，空间足够时同排，窄屏仍自动换行。

## 下载

| 环境 | 下载 |
|---|---|
| OpenWrt 24 / opkg | [面板 1.9.45 IPK](luci-app-tgeek-panel_1.9.45-1_all.ipk) |
| OpenWrt 25 / apk | [面板 1.9.45 APK](luci-app-tgeek-panel-1.9.45-r1.apk) |
| PVE 宿主增强（沿用） | [TGEEK PVE 1.4.2](TGEEK-PVE-1.4.2-Install.md) |

[校验](TGEEK-Panel-1.9.45-SHA256SUMS) · [源码归档](TGEEK-Panel-1.9.45-Source.tar.gz) · [面板源码](source) · [PVE 源码](pve-source) · [四品牌接入与边界](TGEEK-WiFi-Identification-Plan.md)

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
  -o luci-app-tgeek-panel_1.9.45-1_all.ipk \
  'https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel_1.9.45-1_all.ipk' &&
echo 'ef4998dfba03bd1568156b8a0f8fd8b35ac7bd05b660afa8e009d8a1bc1bd790  luci-app-tgeek-panel_1.9.45-1_all.ipk' | sha256sum -c - &&
opkg install /tmp/luci-app-tgeek-panel_1.9.45-1_all.ipk &&
/etc/init.d/rpcd restart
```

OpenWrt 25

```sh
cd /tmp &&
curl -4 -fL --connect-timeout 10 --max-time 120 \
  -o luci-app-tgeek-panel-1.9.45-r1.apk \
  'https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel-1.9.45-r1.apk' &&
echo '6066546c60ee44bc788a9759528268c5f4e18353fe0d40a64eee0bb01dcc603a  luci-app-tgeek-panel-1.9.45-r1.apk' | sha256sum -c - &&
apk add --allow-untrusted /tmp/luci-app-tgeek-panel-1.9.45-r1.apk &&
/etc/init.d/rpcd restart
```


APK 沿用未签名发行方式，命令中的 `--allow-untrusted` 只用于本次安装。通过 LuCI 上传软件包后，也需要重启 rpcd、重新登录并强制刷新。重启 rpcd 不需要重启网络。可用 `cat /usr/share/tgeek-panel/version` 确认版本为 `1.9.45-r1`。

## 管理已保存的无线连接

打开「监控面板 → 网络拓扑 → 无线识别」，在「已保存连接」中选择「编辑」或「移除」。新增设备使用「添加连接」。编辑相同读取方式时，密码、团体名或 SSH 密钥文件名留空可保留原值。移除只删除面板保存的连接及关联采集设置。

在全屏拓扑点「无线识别」会退出全屏再打开管理弹窗。

## 交换机识别

打开「监控面板 → 网络拓扑 → 交换机识别」。已保存的设备可编辑、停用或移除。移除只清除 TGEEK 中该交换机的接入设置及快照。Web 与 SNMP 合计可添加四台交换机。

### Web 管理与 MAC 表

1. 添加交换机，填写管理 IPv4 和 http/https 管理网址。网址可以指定端口。选择「Web 管理 · 导入 MAC 表」。
2. 点击「打开交换机登录页」，在交换机原页面完成登录。也可以先保存管理入口，之后再导入 MAC 表。
3. 从交换机页面取得 MAC 转发表，每行填一条。VLAN 空白时省略 VLAN。缺少 MAC 或端口的记录可以跳过。

```text
02:00:00:00:01:01 7
02:00:00:00:01:02 3 7
```

第二行的 3 是 VLAN，7 是交换机页面报告的端口。每台交换机最多导入 80 条。保存会替换整份快照，补录时可保留原行再追加。快照超过 24 小时后停止用于链路判断。

多条记录可以归到同一端口。多个终端共享端口且缺少下游设备证据时，以通用图标显示「下游设备 · 类型待确认」。终端实际接入方式与 AP/Mesh 回程分别根据证据显示。Web 方式使用手动导入的快照，登录凭据只输入交换机原页面。

### SNMP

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

## 手动指定终端的上一级设备

打开「网络拓扑 → 有线终端 · LAN 口待定位」，选中终端。在「上一级设备」选择当前拓扑里的交换机、端口、AP 或 LAN 接口，再保存。下拉菜单显示设备所在路径。选择「自动定位」并保存，可清除手动关系。

## 手动指定 AP 上联

点击拓扑上的无线 AP，选择「AP 上联设备」，可绑定已配置的交换机、手动标记为交换机的设备，或已识别的交换机端口，再保存。AP 使用采集到的 MAC 或 LLDP Chassis MAC 保存绑定。无线终端继续跟随无线关联记录。若之前单独把终端手动挂到交换机，请到该终端详情选择「自动定位」并保存。

## 交换机上联与同 IP 节点

在拓扑中点击已配置的交换机，选择「交换机上联设备」并保存。绑定按交换机管理 IP 保存。选择「自动定位」可清除指定关系。同一个管理 IP 的局域网发现节点会合并到交换机卡片。普通终端手动定位后，只有唯一定位目标时才合并同 IP 的自动发现项。

## 验证与回滚

安装后可标记一台摄像头，再刷新页面检查图标和搜索结果。PVE 环境可选择主机节点核对 IP 和接口。

回滚前备份 `/etc/tgeek-panel/`。下载 [1.9.44 安装包](TGEEK-Panel-1.9.44-Install.md#下载) 后，用 `opkg install --force-downgrade 旧包.ipk` 或 `apk add --allow-untrusted 旧包.apk` 安装对应版本，再重启 rpcd、重新登录并强制刷新。保留备份可供恢复到新版时使用。

已通过交换机保存、编辑、移除确认、SNMP 回归和从 1.9.37 升级的隔离测试。已验证状态方法注册声明为 JSON 对象，并通过 LuCI 模块及配置操作测试。实机尚待验证。

已验证 Web 快照终端展示、上联未知分组与快照过期后的移除。

已通过手动归位、目标缺失时回退、恢复自动定位和从 1.9.41 升级的隔离测试。实机待验证。

已通过交换机上联保存、同 IP 合并和隔离升级测试。实机待验证。

已通过交换机四台设备同排、窄屏换行、AP 层级保留及隔离升级测试。实机待验证。
