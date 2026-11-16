## 最新版 V1.3.4 LuCI 采集超限修复版

- [下载 TAR 安装包](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.3.4/tgeek-panel-v1.3.4-secure.tar.gz)
- [下载完整安装手册](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.3.4/TGEEK-Panel-V1.3.4-INSTALL.md)
- [查看 V1.3.4 发布说明](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/tag/v1.3.4)

使用 `tar -xzf tgeek-panel-v1.3.4-secure.tar.gz` 解压，按手册选择全新安装或升级。

## 旧版安装说明

# TGEEK OpenWrt 网络与温度监控面板

在 OpenWrt LuCI「状态 → 概况」显示 CPU 与磁盘温度、WAN/LAN 实时带宽和曲线、局域网设备及可选的逐设备速率。实体机和 PVE 虚拟机使用同一份脚本。脚本通过独立的 LuCI 模块接入原版概况页。

适用环境为 OpenWrt 24.10 / LuCI。PVE 采集功能需要宿主机上的 Python 3 和 `sensors`。

## 先准备脚本

将仓库里的 `tgeek-openwrt-panel.sh` 上传到相应机器的 `/tmp/tgeek-openwrt-panel.sh`。以下命令以 root 执行。实体机只做第一节。PVE 部署按第二节的 A、B 两步执行。

## 一、实体 OpenWrt

在 **OpenWrt 实体机**运行：

```sh
sh /tmp/tgeek-openwrt-panel.sh install
sh /tmp/tgeek-openwrt-panel.sh audit
```

重新登录 LuCI，打开「状态 → 概况」。如仍看到旧界面，强制刷新浏览器。温度卡片按可读的硬件测点显示。CPU 没有封装测点时可用核心平均温度。SATA SSD 温度需要磁盘提供可读的 SMART 温度，并且 OpenWrt 已安装 `smartctl`。

## 二、PVE 部署

默认地址如下：

| 项目 | 默认值 |
|---|---|
| PVE 宿主机管理 IPv4 | `192.168.2.254` |
| OpenWrt 虚拟机访问 PVE 时的源 IPv4 | `192.168.2.1` |
| PVE 采集端口 | `18765/TCP` |
| 采集路径 | `/metrics` |

### A. PVE 宿主机：安装采集服务

在 **PVE 宿主机的 SSH 或 Shell** 执行。服务读取宿主机温度和物理网卡信息。

```sh
command -v sensors
test -x /usr/bin/python3
sh /tmp/tgeek-openwrt-panel.sh pve-install
sh /tmp/tgeek-openwrt-panel.sh pve-status
ss -lntp 'sport = :18765'
```

若前两条检查失败，在 PVE 安装缺少的 `lm-sensors` 或 `python3` 后再执行安装。正常状态为 `active (running)`，默认监听 `192.168.2.254:18765`。

### B. OpenWrt 虚拟机：安装 LuCI 客户端

在 **OpenWrt 虚拟机的 SSH** 执行：

```sh
sh /tmp/tgeek-openwrt-panel.sh install-pve-client
sh /tmp/tgeek-openwrt-panel.sh audit
sh /tmp/tgeek-openwrt-panel.sh status 2>/dev/null | grep '^TGEEK_PVE'
```

客户端需要 `wget` 和 `timeout`。OpenWrt 24.10 若缺 `timeout`，可通过 `opkg` 安装 `coreutils-timeout`。返回带宿主机名称的 JSON 后，重新登录 LuCI 查看概况页。虚拟机本地提示 `No sensors found` 时，仍可使用 PVE 提供的宿主机温度。

### 非默认地址与迁移

安装前，在两台机器各自的脚本副本中，把 `192.168.2.254` 换成实际 PVE IP，把 `192.168.2.1` 换成实际 OpenWrt 源 IP。例如 PVE 是 `192.168.10.2`，OpenWrt 是 `192.168.10.1`：

```sh
sed -i \
  -e 's/192\.168\.2\.254/192.168.10.2/g' \
  -e 's/192\.168\.2\.1/192.168.10.1/g' \
  /tmp/tgeek-openwrt-panel.sh
```

在 OpenWrt 用 `ip -4 route get 192.168.10.2` 核对输出中的 `src`。它必须匹配 PVE 服务允许的地址。PVE 监听 IP 必须已经配置到宿主机。若已有 PVE 采集服务，修改脚本后重复运行 `pve-install` 会沿用原服务配置。先备份 `/etc/systemd/system/tgeek-pve-monitor.service`，再修改其中 `ExecStart` 最后三个参数，顺序为 PVE IP、端口、OpenWrt 源 IP。执行 `systemctl daemon-reload` 和 `systemctl restart tgeek-pve-monitor.service` 使修改生效。OpenWrt 侧用改好地址的脚本重新运行 `install-pve-client`。

## 三、局域网设备与逐设备速率

设备列表读取 `lan` 接口的邻居表、IPv4 ARP 和主 IPv4 网段的 DHCP 租约，可能包含离线记录。外置 AP 的无线关联表和其他 VLAN 不在当前采集范围。

网口总带宽和设备列表安装后可用。**逐设备实时速率是可选项**。仅当需要且设备支持连接计数时，在 OpenWrt 运行：

```sh
sh /tmp/tgeek-openwrt-panel.sh enable-device-rates
```

该命令启用本次开机的连接计数。速率由两个采样间隔内的连接字节差估算，短连接、代理、流量分载或局域网内直交换流量可能漏计。采样会扫描连接表，低功耗设备建议先只用总带宽和设备列表。

## 四、权限与排查

- 面板使用现有 LuCI RPC，只授权执行固定的采集脚本。安装时检查匿名会话权限，失败会回滚。
- 安装后可在 OpenWrt 运行 `sh /tmp/tgeek-openwrt-panel.sh audit` 复查。审计检查匿名会话，已登录且有权限的外部会话也能查看。LuCI 若需限制为内网访问，请在现有访问边界上限制。
- OpenWrt 面板数据在本地采集。可选的 PVE 端提供内网只读 HTTP 服务，按 OpenWrt 源 IP 限制访问。请将 `18765/TCP` 保留在管理内网，避免配置公网映射。
- 在 OpenWrt 运行 `sh /tmp/tgeek-openwrt-panel.sh status` 查看采集结果。输出可包含内网设备地址，分享日志前请脱敏。

## 五、卸载

在 **OpenWrt** 移除面板：

```sh
sh /tmp/tgeek-openwrt-panel.sh uninstall
```

在 **PVE 宿主机** 移除采集服务：

```sh
sh /tmp/tgeek-openwrt-panel.sh pve-uninstall
```
