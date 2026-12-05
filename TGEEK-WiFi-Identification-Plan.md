# TGEEK 无线身份识别：华硕、领势、H3C 与锐捷

资料核对日期：2026-12-05。目标先回答“哪些终端当前通过 Wi-Fi 接入”，不要求先精确对应 AP 型号、位置或完整 Mesh 层级。

## 资料核对与当前实现状态

| 环境 | 官方可见数据 | 接入判断 | 当前实现状态 |
|---|---|---|---|
| 华硕 ASUS / AiMesh | 当前客户端的 MAC、IP、Interface（有线或 Wi-Fi）、频段/信号、在线状态；AiMesh 节点有当前客户端列表 | 有足够信息按 MAC 标记无线；AP 对应关系可选 | 面板已有实验性本机 API 适配，不能据官方界面推断全部固件接口稳定。用户 3.0.0.6.102 需实际响应验证 |
| 领势 Linksys / Velop | Connected Devices 分 Wi-Fi 和 Ethernet，提供无线频段与节点；MX5300 官方手册有相应设备分类 | 可从当前连接类型区分无线，不以 Mesh 节点回程类型代替终端类型 | 面板已有实验性本机 JNAP 适配，Intelligent/Cognitive 等固件差异仍需能力检测与验证 |
| H3C AC/AP | HH3C-DOT11-STATION-MIB 的当前关联表：客户端 MAC 索引、IP、关联时长、无线信道、SSID 等 | 当前无线关联 MAC 是无线证据，不要求 AP MAC 同时读到 | 官方资料确认有只读接入路径；尚未加入发布面板的 H3C 私有表采集器 |
| 锐捷 AC/AP | `show ac-config client` 当前无线用户 MAC、IP、SSID/VLAN/AP 等信息 | 可先按当前无线用户 MAC 标记 Wi-Fi；AP 字段无法匹配时可保留未知 AP | 已确认公开查询能力；尚未加入发布面板的锐捷 AC 适配，不假定所有产品有统一 SNMP 私有 OID |

## 无线身份与拓扑父级分别判断

- 当前可信关联表中明确存在该 MAC：标记 Wi-Fi，即使 AP 父级暂时不唯一，也可保留现有已知交换机/端口路径并显示“AP 待定位”。
- 设备接口明确报告该当前终端为 Wired/Ethernet：可标有线；仅在无线表中没出现不能反推有线。
- 只有 FDB/ARP/DHCP、名称、厂商 OUI 或同网段关系：保持待辨；手机图标不等于当前使用 Wi-Fi。
- Mesh 回程与终端接入分别显示。例如手机 → Wi-Fi AP → 有线回程 → 交换机，手机仍是 Wi-Fi。反过来，台式机接到无线 Mesh 节点的 LAN 口，终端一跳仍是有线，但路径包含无线回程；不能将两个概念混为一谈。
- 关联记录保留来源、采样时间和过期状态；漫游、断连或采集失败不把旧关系长期当作当前事实。多网卡按 MAC 分别识别，不能只按设备名称合并后认定整台设备的接入方式。

## 自动检测与权限边界

设备型号不作为必须填写的字段，按实际返回的接口/表结构检测能力。AP/AC 的本机管理地址和只读访问授权仍是必要连接条件；自动发现不能绕过认证，不扫描团体名或尝试默认密码。只修改 TGEEK 自有文件，不开启设备原本关闭的服务，不修改 AP/AC 配置，不使用资料中的写操作、Trap 配置、RW 团体示例或网络重启步骤。

上述是可行性与接入要求，**不是本次已完成四品牌实机兼容的声明**。当前发布面板 1.9.8 沿用已有实验适配；本次 PVE 1.4.2 修复也不会自动新增这些无线采集器。

## 官方参考

- ASUS 当前客户端与有线/无线分类：https://www.asus.com/support/faq/1005513/
- ASUS AiMesh 节点与客户端：https://www.asus.com/support/faq/1046957/
- Linksys Mesh 当前设备分类：https://support.linksys.com/kb/article/169-en/
- Linksys MX5300 官方手册：https://downloads.linksys.com/support/assets/userguide/Velop_MX5300_USERGUIDE_INTL_RevA01.pdf
- H3C 只读无线关联 MIB：https://www.h3c.com/cn/d_202512/2729437_30005_0.htm
- 锐捷当前无线用户查询：https://www.ruijie.com.cn/fw/wt/40791/
