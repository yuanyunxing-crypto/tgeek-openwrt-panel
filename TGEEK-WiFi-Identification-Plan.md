# TGEEK 无线身份识别：1.9.10 已实现范围

更新日期：2026-12-05。本页对应面板 1.9.10 的运行代码，不再只是一份可行性计划。[安装与升级](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/blob/3d3810809f55d01ee6b83d84c29a70fa38687a50/TGEEK-Panel-1.9.10-Install.md)。

1.9.10 修复了 1.9.9-r1 的 LuCI 无线模块加载错误。已经安装 1.9.9-r1 的设备请升级后再使用本页入口，无需清空已有接入配置。

## 接入来源

| 来源 | 当前读取内容 | 能确认的结果 | 限制 |
|---|---|---|---|
| OpenWrt 本机 hostapd | 当前关联 MAC | 本机无线终端 | hostapd 必须可读 |
| 华硕 ASUS / AiMesh | 当前 get_allclientlist 频段表及显式在线、isWL/wireless 的 get_clientlist；节点信息可选 | 无线或有线；AP 可唯一关联时展开到 AP | 本机 API 属实验适配；3.0.0.6.102 等用户固件需验证，不能把官方界面说明当成稳定 API 保证 |
| 领势 Linksys / Velop | 当前 JNAP connections 与相同 MAC 的 Wireless/Wired 接口类型；节点和回程可选 | 无线或有线；AP 未定位不丢弃无线身份 | JNAP/固件差异需验证，历史 knownInterfaces 单独不足以证明在线 |
| H3C AC/AP SNMP | HH3C-DOT11-STATION-MIB 当前关联时长只读列，以六字节 MAC 为索引 | 当前无线终端，不要求 AP 父级可读 | 表可能不支持/为空/权限受限；不读取用户名，不查询写操作 |
| 锐捷 AC SSH | 固定 show ac-config client 当前表 | 当前无线终端 | 需 OpenSSH、预先授权只读密钥和已核对 known_hosts，命令/表结构差异会降级 |
| H3C AC/AP SSH | 固定 display wlan client 当前在线行 | 当前无线终端 | 同上；不读取历史记录或运行任意用户命令 |

这些是已实现的适配路径，尚未完成各品牌真实硬件兼容验证。H3C SNMP 当前列 OID 为 `.1.3.6.1.4.1.25506.2.75.3.1.1.1.5`；没有把锐捷不同产品的 SNMP 私有 OID 混为一个统一接口。

## 页面使用

打开监控页“网络拓扑”卡片内的“无线识别”。首次填写主 Mesh/AC 管理地址、读取方式及设备已有的授权信息；型号无需填写。华硕/领势可选择自动检测 API，也可指定品牌；首次验证后无需每次重填。读取对象限定显式配置的 RFC1918 IPv4 管理地址，最多四个来源，不扫描整个网段、不猜密码或团体名，不开启设备原本关闭的服务。

设置写入 TGEEK 自有 `/etc/tgeek-panel/access-points.json`，原文件按升级配置保留，权限 0600。已保存密码、团体名和私钥内容不返回页面；修改时秘密字段留空保留。SSH 私钥与已核对主机密钥由设备管理员预先放入 TGEEK 专用目录，页面只接受密钥文件名。配置修改仅刷新本插件采样，不修改远端设备。

## 判断与层级

- 当前无线表明确存在 MAC：显示 Wi-Fi；AP 暂时无法定位时仍保留已知交换机/端口路径，并加入逻辑分组“无线终端 · AP待定位”。它不是一个虚构 AP。
- 当前接口明确报告 Wired：显示有线；仅因无线表中没出现不能反推有线。
- 只有 FDB/ARP/DHCP、设备名、厂商 OUI 或同网段：接入待辨。FDB 下游多个 MAC 可以提示共享下游，不能证明这些 MAC 全部通过 Wi-Fi。
- 唯一 AP 当前关联优先于临时 LAN 归集、VLAN 投影和 FDB 展示父级；没有 AP 证据时不会指定某个普通管理 IP 为 AP。
- Mesh 回程与终端自身接入分别显示。有线接到无线 Mesh 节点的终端仍是有线，详情另外说明路径包含无线回程。
- 保留来源和采样时间。无线来源最多缓存 60 秒；关联超过 90 秒或有线/无线来源冲突时降级待辨。数据缺失不长期沿用旧身份。

## 性能、权限与验证

四个来源并行且各自设置超时、输入/输出数量上限。优先复用现有页面采样，遵循原来的暂停、隐藏页面和防重入行为。HTTP、SNMP 原始认证只写私有临时文件；SSH 固定只读查询且核验主机密钥。来源失败只影响识别，不影响网络。

通过实际解析器、模拟 curl/SNMP/SSH/RPC、96 终端/四来源输出预算和前端 DOM/几何测试。未在用户的华硕、领势、H3C、锐捷、路由器或真实浏览器上验证，不承诺所有型号/固件或未授权设备均可识别。

## 官方参考

- [ASUS 当前客户端与有线/无线分类](https://www.asus.com/support/faq/1005513/)
- [ASUS AiMesh 节点与客户端](https://www.asus.com/support/faq/1046957/)
- [Linksys Mesh 当前设备分类](https://support.linksys.com/kb/article/169-en/)
- [Linksys MX5300 官方手册](https://downloads.linksys.com/support/assets/userguide/Velop_MX5300_USERGUIDE_INTL_RevA01.pdf)
- [H3C 只读无线关联 MIB](https://www.h3c.com/cn/d_202512/2729437_30005_0.htm)
- [锐捷当前无线用户查询](https://www.ruijie.com.cn/fw/wt/40791/)
