# TGEEK PVE Exporter 1.4.2（适配 TGEEK Panel 1.9.66-r34 正式版）

当前面板安装请参阅 [TGEEK Panel 1.9.66-r34 正式版安装说明](TGEEK-Panel-1.9.66-r34-Install.md)；首次设置 PVE 地址、来源 IP 和 Token 请看 [PVE 与 OpenWrt 对接总览](TGEEK-PVE-Install.md)。

修复 1.4.0/1.4.1 的宿主网络采集限制遗漏。已有 OpenWrt 面板 **1.9.66-r34 不需要重装**，本次只升级 PVE 宿主的 TGEEK 采集器。

为 TGEEK Panel 1.9.66-r34 提供同机网络拓扑。保留原 CPU、温度、物理网口和旧 vm_links 接口。只修改 TGEEK 自己的程序、缓存和服务文件，不修改 PVE 网络、虚拟机配置、交换机配置或防火墙，不重启网络或虚拟机。

## 下载安装（在 PVE 宿主执行）

```bash
cd /tmp
curl -fL --connect-timeout 10 --max-time 120 \
  -o TGEEK-PVE-Exporter-1.4.2-InstallKit.tar.gz \
  'https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/TGEEK-PVE-Exporter-1.4.2-InstallKit.tar.gz'
echo '8fd70f85cde4ca49f663f68fdf406eea9d5edb4b27175f5cd8838dcdeed9842b  TGEEK-PVE-Exporter-1.4.2-InstallKit.tar.gz' | sha256sum -c -
tar -xzf TGEEK-PVE-Exporter-1.4.2-InstallKit.tar.gz
cd tgeek-pve-exporter-1.4.2
bash install.sh upgrade
```

以上升级复用已有 TGEEK 绑定地址、访问来源与认证。只重启 TGEEK 采集服务，不重启 PVE 网络或 VM。面板 1.9.66-r34 保持不变，重新打开页面等待一轮采集。已有 1.3.8-6/1.4.0/1.4.1 均按此流程升级。

解压后升级命令：

```bash
bash install.sh upgrade
```

升级复用本机已有绑定地址、访问来源和鉴权配置，并备份旧版。不要在 OpenWrt 虚拟机中执行宿主安装器。

首次安装在 PVE 宿主机执行：

```bash
bash setup.sh
```

按提示填写实际管理地址、OpenWrt 访问源地址和端口。生成的 TGEEK Bearer Token 保存在 PVE 本机配置中并用于面板直连；公开安装包不包含设备配置。首次启用时按 [PVE 与 OpenWrt 对接总览](TGEEK-PVE-Install.md) 将同一 PVE 内网地址、允许的 OpenWrt 源地址和 Token 配到面板。后续升级会沿用已有配置。

## 1.4.2 修复的采集失败

旧版 TGEEK 自有服务使用 `RestrictAddressFamilies=AF_INET AF_INET6 AF_UNIX`，未允许 `AF_NETLINK`，而新增的 `ip`/`bridge` 网络读取需要该地址族。结果可能是 root 手工诊断正常、低权限服务返回 `topology.available=false`，面板只显示“PVE 当前网络资料不可用”。这是已确认的服务配置遗漏；仅凭页面这一句话仍不能排除设备上同时存在其他问题。

本版为 TGEEK 自有服务增加 `AF_NETLINK`。仍以 nobody 运行，保留空 capability bounding set、NoNewPrivileges、ProtectSystem=strict 和原有访问来源/Token。只执行固定的 `ip ... show` / `bridge ... show`，不添加 NET_ADMIN 权限，不改宿主网络或 VM 配置。

如果 ip/bridge 缺失、超时或 Netlink 仍被环境限制，按可读的 `/sys/class/net` 目录读取当前接口、MAC、网桥成员及上下层关系，标记 `link_source=sysfs` 和 `network_partial=true`。不会因此猜接口 IP 或宿主 VLAN ID；来宾配置中的 tag 仍明确属于配置字段。sysfs 也不可读时保持 unavailable，不能虚构拓扑。

诊断增加各固定命令的状态码，区分缺命令、Netlink 被拒绝、超时、无效 JSON、模块加载失败和结果超限；不输出原始 stderr、Token、VM UUID 或完整配置。可选网络模块失败不阻断 CPU/温度等既有指标。

## 沿用的自动匹配修正

只读取当前配置，排除 PENDING 和命名快照，避免历史网卡重复或替换当前网桥。QEMU 的 `<model>=<MAC>` 与 `macaddr=<MAC>` 均按字段解析，不限定 virtio/e1000 等型号。两台 Ubuntu 或其他系统分别按真实 VMID、MAC、桥成员展开，不依赖名称。

OpenWrt Panel 1.9.66-r34 在本地记录接收时间，按宿主自身计算的快照年龄判断新鲜度，不再因两台机器时钟偏差静默忽略当前资料。不会修改任何系统时间。网卡详情区分当前桥成员、配置禁用、桥不可读和成员未观测。

更新后仍无变化，可在 **PVE 宿主** 运行以下只读诊断；不输出 Token、VM UUID、完整 VM 配置或密码：

```bash
bash /usr/local/share/tgeek-pve-exporter/diagnose-network.sh
```

输出每台虚拟系统的 VMID、网卡数、网桥/VLAN 和当前成员读取情况。OpenWrt 页面上方另显示 PVE 的未接入、请求失败、配置过期或身份未匹配原因。

## 数据与权限

HTTP 指标服务继续以 nobody 运行。新增 TGEEK 专属 oneshot 服务和 60 秒定时器，以 root 只读提取 VM/LXC 网卡、网桥、VLAN、PCI 标识和 VM UUID 的必要字段，写入 TGEEK 自己的脱敏缓存。缓存没有虚拟机完整配置、用户口令或启动参数。当前网桥成员和接口来自内核；配置超过 100 秒未更新时拒绝据此新建 VM 关系。

VM UUID 仅供 OpenWrt 后端匹配同机身份，不返回图节点或 LuCI。已配置网卡需经当前 tap/fwpr/veth 桥成员校验才产生活动连接线；未运行网卡保留配置状态。网桥和端口名称从当前数据读取，不固定 vmbr 编号。PCI 直通沿用已识别的来宾接口，不虚构宿主网桥关联。OVS/SDN、SR-IOV 和复杂隧道未提供完整映射时降级，不宣称全部支持。

页面关闭后不再请求 HTTP 指标；宿主的轻量配置快照定时器仍每 60 秒刷新。没有改动任何 PVE 原版服务文件。依赖 Python3 和 systemd；当前网络 JSON 信息使用 ip，bridge 为可选增强工具，缺少时降级。

```bash
systemctl status tgeek-pve-exporter.service --no-pager
systemctl status tgeek-pve-network-snapshot.timer --no-pager
```

## 回滚与卸载

在本目录或已部署的 TGEEK 工具目录执行：

```bash
bash install.sh rollback
# 或恢复安装前状态：
bash install.sh uninstall
```

只恢复 TGEEK 自己的备份和服务；缓存可重新生成。升级重启的是 TGEEK 指标服务，不是 PVE 网络。首次启用前后的地址与鉴权备份需要在本机妥善保管，不上传。

## 验证范围

已运行实际 Python 解析器的合成 QEMU/LXC/sysfs 测试，以及 `tests/network-readonly.py`：验证 Netlink 被拒后的桥成员/VM 关联降级、没有臆造 IP/VLAN、固定诊断码不含原始错误、服务最小地址族/权限约束，以及网络异常仍保留 CPU/温度指标。所有宿主 shell 和 Python 语法检查通过。

验证不等于用户实机测试。本地环境本身限制了 Netlink 且没有 `/sys/class/net`，未运行 PVE/systemd 服务，未宣称已在用户宿主或 ARM64 上验证。需要在 PVE 升级后确认页面结果；若仍失败，运行上述只读诊断，提供状态码即可，不需要提供 Token。

[systemd 官方地址族限制说明](https://www.freedesktop.org/software/systemd/man/latest/systemd.exec.html#RestrictAddressFamilies=)
