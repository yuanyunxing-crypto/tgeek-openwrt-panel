# TGEEK PVE 安装总览

本仓库当前配套版本：

- OpenWrt 面板：**TGEEK Panel 1.9.66-r10**（OpenWrt 24.10 用 IPK，OpenWrt 25.x 用 APK）。
- PVE 宿主采集器：**TGEEK PVE Exporter 1.4.2**（在 PVE 宿主机安装，不是在 OpenWrt 虚拟机里安装）。

面板包、校验和及在线安装命令见 [Panel 1.9.66-r10 安装说明](TGEEK-Panel-1.9.66-Install.md)。PVE 1.4.2 的完整安全说明、故障排查、回滚与卸载步骤见 [PVE Exporter 1.4.2 安装说明](TGEEK-PVE-1.4.2-Install.md)。

## 安装前确认

1. 确认 PVE 管理地址和 OpenWrt 能访问到的地址；下文示例地址需要替换为实际值。
2. PVE 宿主机需运行 systemd，并具备 Python 3；温度采集依赖硬件/内核暴露传感器。
3. PVE 与 OpenWrt 虚拟机之间只需可达管理网地址。安装器不会更改 PVE 网络、VM、交换机或防火墙，也不会自动开放 WAN 端口。
4. 监控 Token 是独立的只读采集凭据，不是 PVE 登录密码或 Web API Token。不要把 Token 上传到仓库、截图或聊天中。

## 一、在 PVE 宿主机安装采集器

以下命令只在 **PVE 宿主机**执行。下载包带 SHA-256 校验：

```bash
cd /tmp
curl -fL --connect-timeout 10 --max-time 120 \
  -o TGEEK-PVE-Exporter-1.4.2-InstallKit.tar.gz \
  'https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/TGEEK-PVE-Exporter-1.4.2-InstallKit.tar.gz'
echo '8fd70f85cde4ca49f663f68fdf406eea9d5edb4b27175f5cd8838dcdeed9842b  TGEEK-PVE-Exporter-1.4.2-InstallKit.tar.gz' | sha256sum -c -
tar -xzf TGEEK-PVE-Exporter-1.4.2-InstallKit.tar.gz
cd tgeek-pve-exporter-1.4.2
```

首次安装运行交互式配置，按提示填写 PVE 实际管理地址、OpenWrt 访问 PVE 时的来源地址及监控端口：

```bash
bash setup.sh
```

升级已有 TGEEK PVE Exporter 时，在解压目录运行：

```bash
bash install.sh upgrade
```

升级会沿用现有绑定地址、来源限制和 Token。已安装设备不需要重新生成 Token。

检查 PVE 服务：

```bash
bash install.sh status
systemctl is-active tgeek-pve-exporter.service
systemctl status tgeek-pve-network-snapshot.timer --no-pager
```

## 二、在 OpenWrt 安装面板并配置 PVE 地址

先按 [Panel 1.9.66-r10 安装说明](TGEEK-Panel-1.9.66-Install.md) 安装与系统版本对应的包。PVE 的 `.tar.gz` 是宿主采集器安装包，不能交给 OpenWrt 的 opkg/apk 安装。

OpenWrt 上设置的 PVE 地址必须是路由实际可达的地址；源地址应与 PVE 安装时设置的允许来源地址一致：

```sh
PVE_IP=192.168.2.254
MONITOR_PORT=18765

# 确认 OpenWrt 到 PVE 的路由及实际源地址
ip -4 route get "$PVE_IP"

# 输入 PVE 第一步配置的同一枚 Token；避免在共享终端或截图中暴露
printf '输入 PVE 监控 Token：'
read -r TOKEN
sh /usr/share/tgeek-panel/configure-pve.sh enable "$PVE_IP" "$MONITOR_PORT" "$TOKEN"
unset TOKEN

sh /usr/share/tgeek-panel/configure-pve.sh status
sh /usr/share/tgeek-panel/verify.sh
```

重新登录 LuCI 并打开面板，等待一轮采集。面板升级后若界面未刷新，可执行 `/etc/init.d/rpcd restart`，退出 LuCI 后重新登录并强制刷新浏览器缓存。更新面板不会要求重新安装 PVE 采集器或重新输入已有 Token。

## 常见检查

| 现象 | 检查 |
| --- | --- |
| 连接失败 | PVE 执行 `systemctl is-active tgeek-pve-exporter.service` 和 `ss -lntp 'sport = :18765'`；确认 PVE 管理地址已配置且 OpenWrt 可达 |
| 401 | Token 缺失或不一致；不要用不带 Token 的浏览器请求判定服务故障 |
| 403 | OpenWrt 到 PVE 的实际路由源地址与 PVE 的允许来源地址不一致 |
| PVE 网络拓扑不可用 | 按 [1.4.2 故障排查](TGEEK-PVE-1.4.2-Install.md) 运行只读诊断脚本；分享输出前确认不含 Token |

更完整的地址变化、只读诊断、回滚及卸载流程见 [PVE Exporter 1.4.2 安装说明](TGEEK-PVE-1.4.2-Install.md)。
