# TGEEK Panel 1.9.51 安装与升级

新增 TP-Link Omada 只读接入，更新 H3C 和锐捷无线客户端解析，交换机详情显示本轮 SNMP 读取结果。

确认无线接入的终端卡片显示「Wi-Fi」。沿用历史无线链路时显示「Wi-Fi · 上次」。残留的 LAN 转发表记录不会单独覆盖上次确认的无线链路。

## 下载

| 环境 | 下载 |
|---|---|
| OpenWrt 24 / opkg | [面板 1.9.51 IPK](luci-app-tgeek-panel_1.9.51-1_all.ipk) |
| OpenWrt 25 / apk | [面板 1.9.51 APK](luci-app-tgeek-panel-1.9.51-r1.apk) |
| PVE 宿主增强（沿用） | [TGEEK PVE 1.4.2](TGEEK-PVE-1.4.2-Install.md) |

[校验](TGEEK-Panel-1.9.51-SHA256SUMS) · [源码归档](TGEEK-Panel-1.9.51-Source.tar.gz) · [面板源码](source) · [PVE 源码](pve-source)

同一 all/noarch 源码面向 OpenWrt 24/25、x86/64 与 ARM64。PVE 增强依赖宿主采集器资料可读；本次无需改动已安装的 1.4.2。裸机不安装 PVE 组件。

## 安装或升级

升级前可在本机备份 TGEEK Panel 配置。备份文件请保存在自己的设备上。

```sh
umask 077
tar -czf /tmp/tgeek-panel-settings.tar.gz -C /etc tgeek-panel
```

全新安装和升级均可在 LuCI 软件包页面上传对应安装包，也可 SSH 登录 OpenWrt，按版本复制下面的命令，直接从 GitHub 下载、校验并安装。在线安装需要 `curl`。遇到依赖缺失时，从当前固件匹配的软件源安装所需依赖。

OpenWrt 24

```sh
cd /tmp &&
curl -4 -fL --connect-timeout 10 --max-time 120 \
  -o luci-app-tgeek-panel_1.9.51-1_all.ipk \
  'https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel_1.9.51-1_all.ipk' &&
echo 'b56e7c27a37eaf43a966fae07c0f4e4d7e379e97475b3ac5ca88ae4a9b5fa19c  luci-app-tgeek-panel_1.9.51-1_all.ipk' | sha256sum -c - &&
opkg install /tmp/luci-app-tgeek-panel_1.9.51-1_all.ipk &&
/etc/init.d/rpcd restart
```

OpenWrt 25

```sh
cd /tmp &&
curl -4 -fL --connect-timeout 10 --max-time 120 \
  -o luci-app-tgeek-panel-1.9.51-r1.apk \
  'https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel-1.9.51-r1.apk' &&
echo '8536e9857738e7267c17dae9e5c8b685334370dcf8b7bad6a7296ebe209d91e7  luci-app-tgeek-panel-1.9.51-r1.apk' | sha256sum -c - &&
apk add --allow-untrusted /tmp/luci-app-tgeek-panel-1.9.51-r1.apk &&
/etc/init.d/rpcd restart
```


APK 沿用未签名发行方式，命令中的 `--allow-untrusted` 只用于本次安装。通过 LuCI 上传软件包后，也需要重启 rpcd、重新登录并强制刷新。重启 rpcd 不需要重启网络。可用 `cat /usr/share/tgeek-panel/version` 确认版本为 `1.9.51-r1`。

## 管理已保存的无线连接

打开「监控面板 → 网络拓扑 → 无线识别」，在「已保存连接」中选择「编辑」或「移除」。新增设备使用「添加连接」。编辑同一种读取方式时，已有认证设置可保留。移除只删除面板保存的连接及关联采集设置。

在全屏拓扑点「无线识别」会退出全屏再打开管理弹窗。

### TP-Link Omada Open API

1. 在控制器全局视图打开「设置 → 平台集成 → Open API」，创建 Client 模式应用，并授予目标站点的客户端查看权限。
2. 在面板「无线识别 → 添加连接」选择「TP-Link Omada Open API」。填写控制器局域网 IPv4、HTTPS 端口、Omada ID、Site ID、Client ID 和 Client Secret。Site ID 填 API 返回的标识，站点名称可以在控制器内另行管理。
3. 控制器证书须由 OpenWrt 信任且匹配所填 IP。保存后查看采集状态。面板按客户端表里的接入类型区分 Wi-Fi 和有线；AP MAC 与拓扑设备唯一匹配时关联到该 AP。
4. 每站点每轮最多一次认证及两页客户端请求。同一配置一分钟内复用缓存。超时、权限不足或证书失败会显示读取状态，最近一次已确认的链路由原有历史处理逻辑保留。

H3C SSH 支持带状态列及简表格式。锐捷当前关联表若给出 AP MAC 和射频编号，面板可据此匹配已发现的 AP。型号与固件兼容性需实机验证。

## 交换机识别

打开「监控面板 → 网络拓扑 → 交换机识别」。已保存的设备可编辑、停用或移除。移除只清除 TGEEK 中该交换机的接入设置及快照。Web 与 SNMP 合计可添加四台交换机。

### Web 管理与 MAC 表

1. 添加交换机，填写设备在本地可访问的管理地址，选择「Web 管理 · 导入 MAC 表」。
2. 点击「打开交换机登录页」，在设备自己的页面完成操作。也可以先保存管理入口，之后再导入 MAC 表。
3. 从交换机页面取得 MAC 转发表，每行填一条。VLAN 空白时省略 VLAN。缺少 MAC 或端口的记录可以跳过。

填写格式为「MAC 端口」，有 VLAN 的行使用「MAC VLAN 端口」。每台交换机最多导入 80 条。保存会替换整份快照，补录时可保留原行再追加。快照超过 24 小时后停止用于链路判断。

多条记录可以归到同一端口。多个终端共享端口且缺少下游设备证据时，以通用图标显示「下游设备 · 类型待确认」。终端实际接入方式与 AP/Mesh 回程分别根据证据显示。Web 模式使用手动导入的快照。

### SNMP

设备详情显示本轮端口映射、动态 MAC、VLAN / PVID 和 LLDP 邻居读取情况。有返回时显示 sysObjectID。无数据也可能是空表、权限或固件差异。

打开「监控面板 → 网络拓扑 → 交换机识别」，添加已启用只读 SNMP 的交换机。当前最多配置四台，使用管理 IPv4 和 UDP 161。路由器需要有 `snmpwalk` 或 `snmpbulkwalk`。

面板支持 SNMPv2c 和 SNMPv3。若交换机接口编号与面板端口号不同，请先核对设备的接口映射。

## 上次确认链路

设备掉线或暂无最新接入证据时，拓扑会尝试保留上次确认的 AP 或交换机端口，并在详情中显示观测时间。路由器重启后会重新学习。

## 终端名称与图标

在拓扑中点选终端，在设备详情的「图标」菜单按分类选择并保存。可选服务器、NAS、Windows 电脑、Mac 电脑、智能手表、家电、传感器、门禁与智能插座等。拓扑搜索也支持设备类型。选择「自动识别」可清除手动图标。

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

回滚前备份 `/etc/tgeek-panel/`。下载 [1.9.48 安装包](TGEEK-Panel-1.9.48-Install.md#下载) 后，用 `opkg install --force-downgrade 旧包.ipk` 或 `apk add --allow-untrusted 旧包.apk` 安装对应版本，再重启 rpcd、重新登录并强制刷新。保留备份可供恢复到新版时使用。

已通过无线标识、历史链路、拓扑和从 1.9.49 升级的隔离测试。实机待验证。
