# TGEEK Panel 1.9.7：页面读取、多 VLAN/WAN 与 PVE 同机拓扑

本版优化终端能取到拓扑但页面空白的读取路径，保留物理网口承载多个 VLAN/WAN 的分支，并接入 PVE 宿主当前网络资料。只修改 TGEEK 自己的文件；不改 OpenWrt/PVE 原版、LuCI、主题、网络、路由、防火墙、DNS、VM、交换机或 AP 配置，不重启网络/虚拟机，不增加菜单。

## 下载

| 环境 | 下载 |
|---|---|
| OpenWrt 24 / opkg | [1.9.7 IPK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel_1.9.7-1_all.ipk) |
| OpenWrt 25 / apk | [1.9.7 APK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel-1.9.7-r1.apk) |
| PVE 宿主增强采集 | [TGEEK PVE 1.4.0 安装包](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/TGEEK-PVE-Exporter-1.4.0-InstallKit.tar.gz) |

[校验文件](TGEEK-Panel-1.9.7-SHA256SUMS) · [面板源码](source) · [PVE 源码](pve-source) · [源码归档](TGEEK-Panel-1.9.7-Source.tar.gz) · [PVE 安装说明](TGEEK-PVE-1.4.0-Install.md)

共用 all/noarch 源码，目标 OpenWrt 24/25、x86/64 与 ARM64，实际固件依赖与主题需实测。裸机多网口/多 WAN 只更新面板；PVE 场景还需在宿主机更新 TGEEK 采集器。原有 PVE/交换机/AP 访问配置通过包管理器保留。

## 安装与升级面板

可在 LuCI 软件包页面上传对应包。升级前备份本插件设置，备份包含本机认证信息，留在自己设备上保管：

```sh
umask 077
tar -czf /tmp/tgeek-panel-settings.tar.gz -C /etc tgeek-panel
```

OpenWrt 24：

```sh
cd /tmp
curl -4 -fL --connect-timeout 10 --max-time 120 \
  -o luci-app-tgeek-panel_1.9.7-1_all.ipk \
  'https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel_1.9.7-1_all.ipk'
echo 'f7744ea76428cbb8c93d02f81dc6c4b0d9ab60ace0d3da755657cfa6591e92f5  luci-app-tgeek-panel_1.9.7-1_all.ipk' | sha256sum -c -
opkg install /tmp/luci-app-tgeek-panel_1.9.7-1_all.ipk
/etc/init.d/rpcd restart
```

OpenWrt 25：

```sh
cd /tmp
curl -4 -fL --connect-timeout 10 --max-time 120 \
  -o luci-app-tgeek-panel-1.9.7-r1.apk \
  'https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel-1.9.7-r1.apk'
echo 'c2d27f66d0714823207f106363a66584ad9f10f3a99ce9ed41e9626890dcd6ea  luci-app-tgeek-panel-1.9.7-r1.apk' | sha256sum -c -
apk add --allow-untrusted /tmp/luci-app-tgeek-panel-1.9.7-r1.apk
/etc/init.d/rpcd restart
```

APK 沿用本项目的未签名发行方式，命令显式允许此本地包，不改变系统全局策略，不忽略依赖。rpcd 重启加载插件访问权限，可能需要重新登录，不重启网络。关闭旧标签页、重新登录并强制刷新，等待一轮约 30 秒采样；PVE 元数据初次刷新可再等约 60 秒。

## 页面空白与可选依赖

优先使用 LuCI 提供、执行相同权限检查的 cgi-io 大输出读取接口；旧环境或该接口失败时退回 RPC。错误说明区分采集状态和页面收到的不完整 JSON。终端输出已在本地回放成功，但未证明用户固件上的确切 RPC 失败原因，升级后需要实机核对。

缺少 bridge 命令会使本机 FDB 读取失败，基础接口/邻居/DHCP 拓扑仍应显示；需要更精确桥端口定位时安装固件源中提供 bridge 的可选软件包。缺少 SNMP/AP/PVE 可选来源时分别降级，不通过修改网络弥补。主动联网检测默认关闭，本地运营商库与原版保持一致。

## 多网口、单口多 VLAN 与多 WAN

按内核/netifd 的实际下层接口、VLAN ID、逻辑 WAN 和地址族关联。一个物理口有多个逻辑所有者时，保留“物理口 → 各 VLAN → 对应 PPP/DHCP WAN → 各自互联网节点”，不把所有线路合成一条。独立物理网口保持各自归属，名称、数量、VLAN、路由表都不固定。WAN 接口地址、运营商库参考与可选外网检测仍区分显示。

## PVE 同机网络

复用既有 TGEEK PVE 设置，新增宿主采集器 1.4.0 后自动读取当前虚拟网桥、物理口、QEMU/LXC 网卡、VLAN 和运行成员。唯一网卡 MAC 或 VM UUID 用于对应本机 OpenWrt；有冲突或过期时保留基础拓扑。UUID 只在后端用于身份判断，不出现在 LuCI 图节点。

图中 PVE 为同机主机，OpenWrt 和其他虚拟系统属于该主机；网桥成员附加连线依据当前宿主接口。只读配置存在但没有运行成员时不画成已活动连接。同机 VM 的 DHCP/邻居重复项合并，不能按 IP 段或名称识别成外部设备。PCI 直通保留客体实际可见网口，不凭空添加宿主 vmbr；对复杂 OVS/SDN/SR-IOV 不承诺完整还原。

宿主 HTTP 服务继续以 nobody 运行；TGEEK 自有 root oneshot/60 秒 timer 只提取必要配置到自己的脱敏缓存。它不修改 PVE 网络或 VM 配置。没有 PVE 的裸机不需要部署。详见 [PVE 安装、升级和回滚](TGEEK-PVE-1.4.0-Install.md)。

## 同 LAN 临时归集及后续迁移

无 FDB/AP/PVE 归属的终端，在相同 LAN 能唯一对应一台已发现交换机时，可直接暂挂该交换机，显示虚线及“临时归集／端口待定位”。不指定物理端口、不判断有线/Wi-Fi、不默认 VLAN 1。多个候选相同则保留 LAN 归集。后续采样中的实际 FDB、AP 或同机 PVE 关系优先并自动迁移，已定位分支继续依据数据保持。

## 检查结果

```sh
cat /usr/share/tgeek-panel/version
/usr/libexec/tgeek-panel-topology > /tmp/tgeek-topology-check.json
jsonfilter -i /tmp/tgeek-topology-check.json \
  -e '@.status' -e '@.counts' -e '@.capabilities'
```

版本应为 `1.9.7-r1`。若终端返回 ok 而页面仍失败，记录新页面显示的具体读取原因；不要改 WAN/mwan3 以绕过页面问题。PVE 需要当前 metadata 和宿主快照任务正常，旧采集器只有 CPU/温度时不会冒充已有内部拓扑。

## 系统升级、卸载和回滚

固件升级可能移除额外软件包。升级前备份本插件设置；升级后重新安装匹配新系统的面板及可选依赖，恢复可信设置并核对 0600 权限。不要盲目用 .apk-new 覆盖自己的配置。PVE 宿主采集器另行保留其 TGEEK 配置/备份，不承诺任意系统升级后免重装。

卸载使用本机对应的包管理器：`opkg remove luci-app-tgeek-panel` 或 `apk del luci-app-tgeek-panel`。这会移除整个 TGEEK 面板，修改过的配置可能保留。回滚先下载 [1.9.6 对应包](TGEEK-Panel-1.9.6-Install.md)，再使用 opkg 的 --force-downgrade 或 apk 安装该旧包，之后重新登录。PVE 使用其安装器 rollback/uninstall，仅恢复 TGEEK 自己的文件和服务。

## 验证范围

已通过全部 23 个前端模拟回归、新增多 WAN/VLAN 与读取回退测试、实际 Lua PVE/交换机/归集测试、实际 Python 宿主 metadata 测试、模拟 curl/UCI 读取与原有采集测试，以及隔离双包完整载荷/权限/升级保留检查。PVE 安装器通过语法检查，未在用户 systemd/PVE 执行安装。未宣称用户路由器、交换机、浏览器、24/25 或 x86/ARM64 已全面实机验证，详见 [测试记录](source/tests/TOPOLOGY-RESULTS.md)。
