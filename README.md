# TGEEK OpenWrt + PVE 监控面板

当前安装包版本 **1.7.0**：独立监控页面、响应式布局，支持 OpenWrt 24.10 IPK 和 25.12 APK。已有深层页面书签仍按书签进入；从 LuCI 默认入口登录后优先进入监控面板。

## 独立出口扩展 · TGEEK Egress 0.1.0

新增自动接口／出口发现与按证据进行的连接路由推算，面向 OpenWrt 24 / 25、x86/64 / ARM64。作为独立包安装，原 TGEEK Panel 保持 1.7.0，不覆盖原面板、原生 LuCI、网络或其他插件文件。

| 内容 | 下载／说明 |
|---|---|
| OpenWrt 24 扩展 IPK | [luci-app-tgeek-egress_0.1.0-1_all.ipk](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-egress_0.1.0-1_all.ipk) |
| OpenWrt 25 扩展 APK | [luci-app-tgeek-egress-0.1.0-r1.apk](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-egress-0.1.0-r1.apk) |
| 扩展源码与测试 | [addons/egress](addons/egress) |
| 安装、备份恢复、卸载与边界 | [TGEEK-Egress-0.1.0-Install.md](TGEEK-Egress-0.1.0-Install.md) |
| 扩展校验文件 | [SHA256](TGEEK-Egress-0.1.0-SHA256SUMS) |

本版不安装包级出接口观测器，不产生“已观测”结果，只显示“路由推算／待确认”。支持动态接口、双栈、可选备注、mwan3 标记依据检查及 Mihomo 外层端点候选；歧义不强行关联。接口地址不冒充公网出口，不访问第三方运营商查询，不还原物理布线。已通过模型、采集器模拟、滚动与隔离 APK 升级检查；真实 OpenWrt 24/25、ARM64 和网络路径仍待实机验收。

## 1.7.0 滚动修复（OpenWrt 24 / 25）

1.6.9 的滚动修复未覆盖外层每 5 秒的硬件刷新。1.7.0 将应用模块保持挂载，硬件刷新不再移动或重建该模块；内部每 3 秒的采集刷新继续保留滚动位置。24 版 IPK 和 25 版 APK 使用同一源码。

已安装 1.6.8 / 1.6.9，可使用带固定源码提交、SHA256 校验及备份回滚的[前端补丁](fixes/tgeek-scroll-fix-1.7.0.sh)。完整步骤见 [1.7.0 安装与修复说明](TGEEK-Panel-1.7.0-Install.md)。已通过内部与外层刷新模拟回归检查；真实浏览器与路由器仍需验收。

源码位于 [source](source)。1.7.0 的 IPK、APK、安装说明和 SHA256 校验文件已同步至本仓库；以下链接直接下载仓库中的 1.7.0 文件。历史 Release v1.6.8 保留用于旧版本归档。

## 安装文件直接下载

| 安装位置 | 文件 |
| --- | --- |
| OpenWrt 24.10 | [IPK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel_1.7.0-1_all.ipk) |
| OpenWrt 25.12 | [APK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel-1.7.0-r1.apk) |
| PVE 宿主机 | [独立采集端安装包](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.6.8/TGEEK-PVE-Exporter-1.3.8-6-InstallKit.tar.gz) |
| 源码 | [共用源码与编译脚本](source) |
| 安装包校验 | [SHA256SUMS](SHA256SUMS) |

也可在本仓库文件列表直接下载 IPK、APK 和 PVE 安装包。

## OpenWrt 24.10（只在 OpenWrt 执行）

```sh
cd /tmp
curl -4 -fL --connect-timeout 10 --max-time 120 \
  -o luci-app-tgeek-panel_1.7.0-1_all.ipk \
  'https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel_1.7.0-1_all.ipk'
ls -lh luci-app-tgeek-panel_1.7.0-1_all.ipk
opkg install /tmp/luci-app-tgeek-panel_1.7.0-1_all.ipk
/etc/init.d/rpcd restart
```

## OpenWrt 25.12（只在 OpenWrt 执行）

```sh
cd /tmp
curl -4 -fL --connect-timeout 10 --max-time 120 \
  -o luci-app-tgeek-panel-1.7.0-r1.apk \
  'https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel-1.7.0-r1.apk'
ls -lh luci-app-tgeek-panel-1.7.0-r1.apk
apk add --allow-untrusted /tmp/luci-app-tgeek-panel-1.7.0-r1.apk
/etc/init.d/rpcd restart
```

APK 未以此前 DiskMan 的私钥签名，使用上述本地安装参数；不修改系统全局签名策略。安装后退出登录，从 `/cgi-bin/luci/` 重新登录并强制刷新浏览器。

已经安装旧的 `luci-app-tgeek-flowmap` 扩展时，先确认主包安装成功，再用对应包管理器移除旧扩展，避免重复展示。完整步骤见 [面板安装/升级说明](TGEEK-Panel-1.7.0-Install.md)。

## PVE 首次安装（只在 PVE 宿主机执行）

```bash
cd /tmp
curl -4 -fL --connect-timeout 10 --max-time 120 \
  -o TGEEK-PVE-Exporter-1.3.8-6-InstallKit.tar.gz \
  'https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.6.8/TGEEK-PVE-Exporter-1.3.8-6-InstallKit.tar.gz'
ls -lh TGEEK-PVE-Exporter-1.3.8-6-InstallKit.tar.gz
tar -xzf TGEEK-PVE-Exporter-1.3.8-6-InstallKit.tar.gz
cd tgeek-pve-exporter-1.3.8-6
bash setup.sh
```

安装器会提示输入 **PVE 实际地址、OpenWrt 访问 PVE 时的源地址、端口**，并生成监控 Token。默认文档示例为 OpenWrt `192.168.2.1`、PVE `192.168.2.254`；必须按实际网络填写。将同一枚 Token 配置到 OpenWrt，具体命令见 [PVE 专用安装、地址修改、验证与卸载文档](TGEEK-PVE-Install.md)。

**PVE 已正常采集的设备无需因为升级面板而重装。** 采集程序沿用 1.3.8-6，安装工具补齐辅助命令及保留 Token 的地址修改方式。

## 本版主要变化

- 1.6.8 保留 LAN 列表与页面滚动位置；刷新时保持现有设备顺序，新设备追加末尾，流量和在线状态继续更新。

- 24/25 共用同一套紧凑 UI，面板最大宽度 1440px 居中，窄屏自适应。
- 按内容计算高度，左右自动等高，长列表内部滚动；硬件来源说明与 LAN 统计说明贴在各自框底部。CPU 曲线使用独立绘图区并限制边界，修复横向溢出。
- 设备筛选增加“返回全部设备”，再次点击相同设备可取消筛选。
- LAN 只有一份设备列表，同列显示实时收发和累计接收/发送。
- 新增设备网卡驱动、MAC、PCI 标识与当前链路协商速率；虚拟网卡单独标注，协商速率不是测速结果。
- OAF6 使用已确认的 appfilter dev_list → devlist/applist，一次读取；OAF7 沿用其 LuCI 记录接口。旧版识别记录不冒充连接、字节数或实时速率。
- Nikki/OAF/MosDNS 各自独立处理失败；短暂失败最多保留 90 秒本页快照，旧速率暂停。
- 未添加外部监听、遥测或写入接口，保留 LuCI 登录认证。PVE 采集端不需要随面板升级。


## 安全与统计边界

保持 LuCI 登录认证与固定采集命令 ACL，不新增匿名权限，不修改原生认证、网络/防火墙配置，不上传监控数据，不附带真实 Token/密码/私钥。PVE exporter 只绑定明确内网地址，校验来源 IP 和 Bearer Token；HTTP 方案适用于可信管理内网，不应映射公网。

经交换机直接转发、未经过路由器的流量不能完整统计，分载及代理也会影响可观测范围。DNS 查询不等于网页访问；应用记录数不等于流量字节。累计值不是运营商账单。

本地已验证打包结构、两包载荷一致性、升级、去重与原采集程序一致性，以及 PVE 请求认证。真实 OpenWrt 24.10/25.12 和主题显示仍需设备验收。

钛极科技 · TGEEK · 智生活 高效率 · www.tgeektech.com · support@tgeektech.com

## 显示与验收说明

1.7.0 已通过内部刷新与连续四轮外层刷新模拟回归检查；真实浏览器与设备滚动效果仍需验收。24/25 共用同一源码与排版；保留 OAF6 dev_list 兼容、返回全部设备、网卡信息和原采集逻辑。PVE 采集程序仍为 1.3.8-6，无需因面板升级重装。


