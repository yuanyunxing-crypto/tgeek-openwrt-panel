# TGEEK Panel 1.9.10 source

修复旧版无线模块返回普通对象造成的 LuCI `factory yields invalid constructor`：使用 baseclass.extend 导出，只在点击无线识别时加载。设置模块异常不再阻止基础监控页依赖加载。增加上游 24.10/25.12/master 实际类加载器回归，旧错误作为负例可复现。

保留无线识别采集与面板展示：终端分为无线接入、有线接入和接入待辨。无线身份与拓扑父级分别判断，AP 暂时未定位也保留当前无线身份。FDB 决定可确认的交换机端口/下游；没有关联表时不凭多个 MAC 或同网段反推 Wi-Fi。

在原拓扑卡片内加入“无线识别”窗口，接入 ASUS/Linksys 本机 API、H3C 当前无线关联 SNMP 表、锐捷/H3C 固定只读 SSH 查询。型号不必填写，管理地址与既有授权需首次配置。HTTP 自动检测可选，固件差异和产品支持仍需实机验证；不是所有型号通用协议的承诺。

配置只写本项目 access-points.json，密码/团体名不返回页面、不放命令参数，SSH 仅使用 TGEEK 专用密钥与已核对主机密钥。最多四个来源，限时并行采集、60 秒缓存、防重入；旧数据和冲突降级。未新增菜单，不改系统或其他插件配置。

沿用 1.9.8 的 PVE 当前配置匹配、多物理口/单口多 VLAN/多 WAN、LLDP/FDB 层级、LAN 临时归集。PVE 宿主增强使用 1.4.2；虚拟 PCI 网卡不冒充宿主物理口。主监控、overview 和 panel 布局脚本与 1.9.8 完全相同，保留全屏、手机、筛选及滚动行为。

[面板安装、升级与回滚](../TGEEK-Panel-1.9.10-Install.md) · [PVE 宿主采集器](../TGEEK-PVE-1.4.2-Install.md) · [测试范围](tests/TOPOLOGY-RESULTS.md)

```sh
sh build-ipk.sh
sh build.sh  # apk-tools v3
```

OpenWrt 24/IPK、25/APK 共用 all/noarch 源码，目标 x86/64、ARM64。只有本地合成数据、实际解析器与模拟网络命令、隔离包验证；路由器/PVE/systemd、真实浏览器及各品牌设备、ARM64 仍待部署验证。
