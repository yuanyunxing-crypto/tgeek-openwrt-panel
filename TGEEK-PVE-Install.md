# TGEEK PVE Exporter 1.4.2 与 Panel r30 对接说明

本说明覆盖 PVE 宿主机安装 TGEEK Exporter，以及 OpenWrt 上配置 PVE 地址和监控 Token。

- LuCI 面板正式版：[TGEEK Panel 1.9.66-r31](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/tag/v1.9.66-r31)。OpenWrt 24.10 安装 IPK，OpenWrt 25.x 安装 APK。
- PVE Exporter 1.4.2 安装在 **PVE 宿主机**，不安装在 OpenWrt 虚拟机中。
- PVE 宿主 CPU、温度、NVMe 等指标由 LuCI 通过 HTTP 直连 PVE Exporter。它们不从路由器 `/tmp` 快照读取，也不写入路由器快照。OpenWrt 来宾机内存则读取本机 `/proc/meminfo`。

## 1. 在 PVE 宿主机安装 Exporter

以下命令在 **PVE 宿主机**执行。安装包带 SHA-256 校验：

```bash
cd /tmp
curl -fL --connect-timeout 10 --max-time 120 \
  -o TGEEK-PVE-Exporter-1.4.2-InstallKit.tar.gz \
  'https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/TGEEK-PVE-Exporter-1.4.2-InstallKit.tar.gz'
echo '8fd70f85cde4ca49f663f68fdf406eea9d5edb4b27175f5cd8838dcdeed9842b  TGEEK-PVE-Exporter-1.4.2-InstallKit.tar.gz' | sha256sum -c -
tar -xzf TGEEK-PVE-Exporter-1.4.2-InstallKit.tar.gz
cd tgeek-pve-exporter-1.4.2
bash setup.sh
```

首次安装向导会询问前三项，并自动生成 Token：

1. **PVE 实际内网管理 IPv4**：Exporter 绑定并监听的地址，必须是 OpenWrt 虚拟机能够路由到的 PVE 地址。
2. **OpenWrt 访问 PVE 时的实际源 IPv4**：来源白名单。在 OpenWrt 上用 `ip -4 route get "$PVE_IP"` 查询，填写结果中的 `src` 地址。
3. **监控端口**：默认 `18765`。
4. **监控 Token**：无需输入；向导自动生成一枚 TGEEK 专用 Bearer Token 并显示一次。请安全保存，稍后在 OpenWrt 配置时使用。

此 Token 是 TGEEK Exporter 的独立只读凭据，不是 PVE 登录密码，也不是 Proxmox API Token。Token 保存在 PVE 的 `/etc/default/tgeek-pve-exporter`。不要将 Token 放进 URL、仓库、截图或诊断输出。安装器不会自动更改 PVE 防火墙；若启用了防火墙，只允许上面填写的 OpenWrt 源地址访问该端口，不要映射到 WAN。

安装后在 PVE 检查服务和监听地址：

```bash
systemctl is-active tgeek-pve-exporter.service
ss -lntp 'sport = :18765'
```

## 2. 在 OpenWrt 配置 PVE 地址和 Token

先在 OpenWrt 安装 r31 面板，然后通过 SSH 登录 OpenWrt。这里的地址是 **PVE Exporter 的内网地址和端口**，不是 PVE Web/API 的 8006 端口：

```sh
PVE_IP=192.168.2.254
MONITOR_PORT=18765

# 确认 OpenWrt 到 PVE 的出口路由及实际源地址
ip -4 route get "$PVE_IP"
```

按 PVE 安装向导中显示的同一枚 Token 输入提示：

```sh
printf '输入 PVE TGEEK 监控 Token（输入会显示在终端）：'
read -r TOKEN
sh /usr/share/tgeek-panel/configure-pve.sh enable "$PVE_IP" "$MONITOR_PORT" "$TOKEN"
unset TOKEN
sh /usr/share/tgeek-panel/configure-pve.sh status
```

配置脚本会把启用状态、Exporter URL 和 Token 写入 OpenWrt 的 `/etc/config/tgeek-panel`，并将配置文件权限设为仅 root 可读。URL 形式为：

```text
http://<PVE内网IPv4>:18765/metrics
```

路由器采集程序从 UCI 配置读取地址和 Token，在 HTTP `Authorization: Bearer` 请求头中携带 Token，并直接请求 PVE Exporter。页面首个请求立即发起，之后约每 5 秒独立请求一次；请求失败时保留页面中最近一次从 PVE 成功取得的数据并显示样本状态。PVE CPU、温度和 NVMe 数据不经过路由器的 `/tmp` 快照。

## 3. 验证 OpenWrt 到 PVE 的直连采集

下面的检查只输出成功/失败状态，不打印 Token 或原始指标 JSON：

```sh
timeout 6 /usr/libexec/tgeek-panel-pve 2>/dev/null |
awk -F '\t' '
  $1 == "TGEEK_PVE" {
    if ($2 == "ERROR") print "PVE 直连接口请求失败"
    else if ($2 ~ /^\{.*"host"/) print "PVE 直连接口已返回宿主机数据"
    else print "PVE 接口返回内容格式异常"
    found=1
  }
  END { if (!found) print "没有 PVE 响应：检查启用状态、地址、路由和 Token" }
'
```

当前连接配置可用以下命令查看；Token 不会被打印：

```sh
sh /usr/share/tgeek-panel/configure-pve.sh status
```

重新登录 LuCI 面板后，PVE 硬件卡片的样本时间应随直连采集更新。手动刷新全量数据不会改为读取路由器快照。

## 常见问题

| 现象 | 检查 |
| --- | --- |
| 没有 PVE 响应 / 连接超时 | OpenWrt 的 `ip -4 route get "$PVE_IP"`；PVE 监听地址、端口及防火墙 |
| 返回 401 | OpenWrt 配置中的 Token 与 PVE 安装时生成的 Token 不一致，或配置未启用 |
| 返回 403 | 请求源地址不在 PVE 允许来源列表；核对 OpenWrt 路由实际 `src` |
| PVE 网络拓扑不可用 | 按 [PVE Exporter 1.4.2 说明](TGEEK-PVE-1.4.2-Install.md) 运行只读诊断脚本 |

升级已安装的 PVE Exporter 时，在解压目录执行 `bash install.sh upgrade`。升级会沿用现有绑定地址、来源限制和 Token；无需重新配置 OpenWrt。完整安全说明、故障排查、回滚与卸载见 [TGEEK PVE Exporter 1.4.2 安装说明](TGEEK-PVE-1.4.2-Install.md)。
