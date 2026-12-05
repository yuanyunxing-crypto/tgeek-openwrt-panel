# TGEEK Panel 1.9.10：修复无线模块导致监控页加载失败

本版修复 1.9.9-r1 的 `"tgeek.wireless" factory yields invalid constructor`。旧模块误返回普通对象，LuCI 要求返回继承 baseclass 的类，24 与 25 均会触发。现在改为合法类导出，并只在点击“无线识别”时加载；设置模块失败也不会阻止基础监控页依赖加载。

保留既有面板与采集功能。终端卡片新增 Wi-Fi / 有线 / 待辨；详情显示来源、采样时间、AP 待定位及无线回程。当前无线身份不再依赖先匹配具体 AP，转发表用于已知交换机端口与下游层级。没有无线关联记录时不把同端口多个 MAC 全部标为无线。

仅修改 TGEEK 自有文件，不修改 OpenWrt、原生 LuCI、主题、Nikki、Mihomo、mwan3、MosDNS、PVE、交换机或 AP 的源码与配置，不改变网络/路由/防火墙/DNS，不重启网络或 VM。设置入口位于原拓扑卡片内，不增加二级菜单。桌面/手机/全屏布局及筛选、滚动保持沿用。

## 下载

| 环境 | 下载 |
|---|---|
| OpenWrt 24 / opkg | [面板 1.9.10 IPK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel_1.9.10-1_all.ipk) |
| OpenWrt 25 / apk | [面板 1.9.10 APK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel-1.9.10-r1.apk) |
| PVE 宿主增强（沿用） | [TGEEK PVE 1.4.2](TGEEK-PVE-1.4.2-Install.md) |

[校验](TGEEK-Panel-1.9.10-SHA256SUMS) · [源码归档](TGEEK-Panel-1.9.10-Source.tar.gz) · [面板源码](source) · [PVE 源码](pve-source) · [四品牌接入与边界](TGEEK-WiFi-Identification-Plan.md)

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
  -o luci-app-tgeek-panel_1.9.10-1_all.ipk \
  'https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel_1.9.10-1_all.ipk'
echo '1ce4c4d9e6aa5a3c0179ad73c961952ea32ef9104a5f456e7c431c67a1f8cbdd  luci-app-tgeek-panel_1.9.10-1_all.ipk' | sha256sum -c -
opkg install /tmp/luci-app-tgeek-panel_1.9.10-1_all.ipk
/etc/init.d/rpcd restart
```

OpenWrt 25：

```sh
cd /tmp
curl -4 -fL --connect-timeout 10 --max-time 120 \
  -o luci-app-tgeek-panel-1.9.10-r1.apk \
  'https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel-1.9.10-r1.apk'
echo '240dcb81ae742df1921227c6559cf40df683a616153c9fa9a28e91d519101172  luci-app-tgeek-panel-1.9.10-r1.apk' | sha256sum -c -
apk add --allow-untrusted /tmp/luci-app-tgeek-panel-1.9.10-r1.apk
/etc/init.d/rpcd restart
```

APK 沿用本项目未签名发行方式，显式允许此本地包，不改全局信任策略。rpcd 重启用于加载新增插件接口与权限，可能需要重新登录，不重启网络。若从 1.9.9-r1 升级，直接安装新包即可，不必卸载或重填无线认证。关闭旧监控标签页、重新登录并强制刷新；版本文件应为 `1.9.10-r1`。升级包保留修改过的 switches.json、access-points.json、topology.json。

## 第一次接入无线来源

在“监控面板 → 网络拓扑 → 无线识别”中保存一次已有管理授权。它是卡片内窗口，无新菜单。不要求填写型号或手动摆层级；自动能力检测仍需要管理地址及认证，不能从普通 FDB 自动获得密码或绕过 AP 权限。

| 环境 | 选择与前提 | 可得结果 |
|---|---|---|
| OpenWrt 本机 Wi-Fi | 自动读取可用 hostapd，不需另外配置 | 当前本机无线关联 |
| 华硕 AiMesh / 领势 Velop | 本机 API；主节点的管理 IP、端口、已有登录账号/密码；API 可自动检测或指定品牌 | 当前有线/无线身份，节点可唯一对应时归到 AP |
| H3C AC/AP | SNMP；管理 IP、端口、已有只读团体名 | 当前无线关联 MAC，具体 AP 可以待定位 |
| 锐捷 / H3C AC/AP | SSH；管理 IP、端口、只读账号和 TGEEK 密钥文件名 | 固定当前无线客户端查询，自动尝试两种已有命令 |

最多接入四个 RFC1918 IPv4 本机管理来源。已有配置可点“编辑”；秘密字段留空保留旧值，内容不会回填。选择 HTTPS 时保持证书校验；自签证书不自动绕过，失败时保留待辨。设置只保存本插件的访问方式，不开启设备原本关闭的 SNMP/SSH，也不修改 AP、Mesh、AC 配置。

HTTP 使用 curl；H3C SNMP 增强需要固件源提供 `snmpwalk` 或 `snmpbulkwalk`。SSH 增强需要 OpenSSH 客户端，Dropbear 客户端不会假装兼容。SSH 仅使用 `/etc/tgeek-panel/keys/` 内管理员预先放置的专用只读私钥及 `known_hosts`；目录权限 0700、文件 0600，主机密钥需通过可信管理渠道核对。页面只接收私钥文件名，不接收私钥内容；未就绪时显示缺失原因。所有命令固定为读取当前关联，不接收任意远程命令。

这些设备协议有固件差异，目前属于待实机验证的适配路径；不能仅因属于某品牌就保证其所有产品支持。

## 三态与链路

- **无线接入**：当前关联 MAC 明确为无线。AP 未匹配时仍标 Wi-Fi，在已知端口/下游下显示逻辑分组“无线终端 · AP待定位”，不是虚构一个 AP。
- **有线接入**：当前设备接口明确报告 Wired/Ethernet。未出现在无线表里不足以推断有线。
- **接入待辨**：只有 FDB/邻居/DHCP/同网段、来源过期或有线/无线冲突。手机/电脑图标不能决定当前介质。

实际唯一 AP 关联优先；FDB 继续保留可证明的交换机端口、VLAN 与共享下游，不把一个普通管理 IP 强行选为转发 AP。同 LAN 且无其他关系的终端仍按唯一可匹配交换机临时归集，后续真实证据自动迁移，不默认 VLAN1 或固定端口。

终端自身接入和 Mesh 回程分别判断：接到无线 Mesh 节点 LAN 口的设备仍标有线，详情单独显示无线回程。来源最多缓存 60 秒，关联超过 90 秒降级待辨。断连、漫游或采集失败不将旧身份长期当成当前事实。

## 检查

```sh
cat /usr/share/tgeek-panel/version
command -v snmpwalk || command -v snmpbulkwalk
/usr/libexec/tgeek-panel-topology > /tmp/tgeek-topology-check.json
jsonfilter -i /tmp/tgeek-topology-check.json \
  -e '@.status' -e '@.counts' -e '@.wireless'
```

wireless.targets 只含管理地址、读取方式和脱敏状态原因；密码、团体名、私钥、Token 与原始 AC 表不返回面板。首次采样通常等待约 30 秒；已有来源最多缓存 60 秒。未读到关联表时检查“无线识别”窗口的具体原因，不能通过修改路由来修复认证问题。

沿用大输出 cgi-io 读取与 RPC 回退，缺少本机 bridge/SNMP/AP/PVE 依赖时降级显示。联网检测仍默认关闭；本地运营商库、WAN 在线与检测结果继续分别展示。多物理口、单口多个 VLAN 与多 WAN、PVE 当前配置匹配详情见 [上一版说明](TGEEK-Panel-1.9.8-Install.md)；PVE 请使用 [1.4.2 说明](TGEEK-PVE-1.4.2-Install.md)。

## 升级恢复、卸载与回滚

固件升级可能移除插件及可选依赖。升级前备份 `/etc/tgeek-panel/`（包括专用 keys 目录），并留存 PVE 独立配置；升级后重新安装对应 24/IPK 或 25/APK，恢复可信配置并检查目录/文件权限，再重新登录。不能保证所有固件升级后免重装。包管理器生成的 .apk-new / -opkg 文件不要盲目覆盖已有认证。

卸载面板：`opkg remove luci-app-tgeek-panel` 或 `apk del luci-app-tgeek-panel`。修改过的配置可能保留；需要彻底移除本地认证时，仅由管理员删除自己的 `/etc/tgeek-panel/`。远端网络配置不受影响。

回滚先备份本地配置，按 [1.9.8 安装说明](TGEEK-Panel-1.9.8-Install.md) 下载旧包；opkg 使用 `--force-downgrade` 安装旧 IPK，apk 显式安装旧 APK，重启 rpcd 后重新登录。旧包可能保留新增的配置条目但不使用新模块；PVE 1.4.2 无需随面板回滚。

## 验证边界

已通过 26 项既有前端模拟检查，并新增使用 OpenWrt 24.10、25.12 与 master 上游 LuCI 实际 Class/require() 代码的加载器检查：先重现旧导出错误，再验证新模块实例化、缓存、完整监控页依赖链、点击加载、重复点击和失败隔离。沿用并通过 9 项 Lua 与 96 终端/四来源完整归一化。无线采集后端与 1.9.9 相同，本次不宣称新增真实硬件验证。IPK/APK 56 个运行文件与源码逐字一致、root 所有权及配置 0600 通过；隔离 APK 从 1.9.9 升级、配置保留和卸载通过（依赖模拟，安装脚本未执行）。

尚未在用户 OpenWrt/PVE/systemd、华硕/领势/锐捷/H3C、真实浏览器及 ARM64 上部署验证。请按实际接口返回复核，不宣称当前所有环境都已识别准确。[详细测试记录](source/tests/TOPOLOGY-RESULTS.md)。
