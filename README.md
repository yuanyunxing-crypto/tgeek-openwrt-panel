# TGEEK OpenWrt + PVE 监控面板

当前已发布安装包版本 **1.6.8**：独立监控页面、响应式布局，支持 OpenWrt 24.10 IPK 和 25.12 APK。已有深层页面书签仍按书签进入；从 LuCI 默认入口登录后优先进入监控面板。

## 1.7.0 滚动修复（OpenWrt 24 / 25）

1.6.9 的滚动修复未覆盖外层每 5 秒的硬件刷新。1.7.0 将应用模块保持挂载，硬件刷新不再移动或重建该模块；内部每 3 秒的采集刷新继续保留滚动位置。24 版 IPK 和 25 版 APK 使用同一源码。

已安装 1.6.8 / 1.6.9，可使用带固定源码提交、SHA256 校验及备份回滚的[前端补丁](fixes/tgeek-scroll-fix-1.7.0.sh)。完整步骤见 [1.7.0 安装与修复说明](TGEEK-Panel-1.7.0-Install.md)。已通过内部与外层刷新模拟回归检查；真实浏览器与路由器仍需验收。

源码位于 [source](source)。1.7.0 完整安装包已生成，尚未发布到 GitHub；以下保留 1.6.8 旧包下载入口，旧包不包含本次修复。

## 安装文件直接下载

| 安装位置 | 文件 |
| --- | --- |
| OpenWrt 24.10 | [IPK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.6.8/luci-app-tgeek-panel_1.6.8-1_all.ipk) |
| OpenWrt 25.12 | [APK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.6.8/luci-app-tgeek-panel-1.6.8-r1.apk) |
| PVE 宿主机 | [独立采集端安装包](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.6.8/TGEEK-PVE-Exporter-1.3.8-6-InstallKit.tar.gz) |
| 源码与双版本安装包 | [完整包](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.6.8/TGEEK-Panel-1.6.8-Dual-OpenWrt24-25.tar.gz) |

也可在本仓库文件列表直接下载 IPK、APK 和 PVE 安装包。

## OpenWrt 24.10（只在 OpenWrt 执行）

```sh
cd /tmp
curl -4 -fL --connect-timeout 10 --max-time 120 \
  -o luci-app-tgeek-panel_1.6.8-1_all.ipk \
  'https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.6.8/luci-app-tgeek-panel_1.6.8-1_all.ipk'
ls -lh luci-app-tgeek-panel_1.6.8-1_all.ipk
opkg install /tmp/luci-app-tgeek-panel_1.6.8-1_all.ipk
/etc/init.d/rpcd restart
```

## OpenWrt 25.12（只在 OpenWrt 执行）

```sh
cd /tmp
curl -4 -fL --connect-timeout 10 --max-time 120 \
  -o luci-app-tgeek-panel-1.6.8-r1.apk \
  'https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.6.8/luci-app-tgeek-panel-1.6.8-r1.apk'
ls -lh luci-app-tgeek-panel-1.6.8-r1.apk
apk add --allow-untrusted /tmp/luci-app-tgeek-panel-1.6.8-r1.apk
/etc/init.d/rpcd restart
```

APK 未以此前 DiskMan 的私钥签名，使用上述本地安装参数；不修改系统全局签名策略。安装后退出登录，从 `/cgi-bin/luci/` 重新登录并强制刷新浏览器。

已经安装旧的 `luci-app-tgeek-flowmap` 扩展时，先确认主包安装成功，再用对应包管理器移除旧扩展，避免重复展示。完整步骤见 [面板安装/升级/卸载文档](TGEEK-Panel-1.6.8-Install.md)。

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

1.6.7 页面已由用户确认正常；1.6.8 增加滚动位置保持，已通过本地检查，滚动效果需设备验收。24/25 共用同一源码与排版；保留 OAF6 dev_list 兼容、返回全部设备、网卡信息和原采集逻辑。PVE 采集程序仍为 1.3.8-6，无需因面板升级重装。


