# TGEEK PVE 数据采集端：独立安装说明（面板 1.6.5）

采集程序沿用原 1.3.8-6，兼容新版统一面板。安装器补齐网卡映射/CPU 检查工具的部署，并增加保留 Token 的地址修改工具。发行包不包含任何真实 Token 或用户配置。

## 两端职责

- **PVE 宿主机**运行 Python exporter，提供真实宿主机温度、CPU 和网口信息。
- **OpenWrt 虚拟机**安装面板 IPK/APK，并配置采集地址和同一枚监控 Token。
- 这是独立监控 Token，不是 PVE 管理账号密码，也不是 PVE Web API Token。
- 沿用安全版本：绑定明确内网地址、来源 IP 限制、Bearer Token、只读请求；服务以 nobody 运行。没有 WAN 端口转发或防火墙自动开放功能。

## A. PVE 首次安装（只在 PVE 执行）

先在 **PVE 宿主机**下载安装包。下载失败时可由电脑下载后上传至 `/tmp`；不要在 OpenWrt 虚拟机执行下面的 PVE 命令。

```bash
cd /tmp
curl -4 -fL --connect-timeout 10 --max-time 120 \
  -o TGEEK-PVE-Exporter-1.3.8-6-InstallKit.tar.gz \
  'https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/releases/download/v1.6.5/TGEEK-PVE-Exporter-1.3.8-6-InstallKit.tar.gz'
ls -lh TGEEK-PVE-Exporter-1.3.8-6-InstallKit.tar.gz
```

确认下载成功后解压并安装：

```bash
cd /tmp
tar -xzf TGEEK-PVE-Exporter-1.3.8-6-InstallKit.tar.gz
cd tgeek-pve-exporter-1.3.8-6

# 只需按实际网络修改下面两个地址和端口。
PVE_IP=192.168.2.254       # 这台 PVE 实际配置的管理地址
OPENWRT_IP=192.168.2.1    # OpenWrt 访问 PVE 时的实际源地址
MONITOR_PORT=18765

# 必须先确认 PVE_IP 已出现在本机地址列表中。
ip -4 -br addr

# 首次安装时生成随机监控 Token，并显示一次供 OpenWrt 配置。
# 请仅在自己的终端查看，不要把 Token 发到 GitHub/截图/聊天。
TOKEN=$(python3 -c 'import secrets; print(secrets.token_urlsafe(32))')
printf '请将此监控 Token 安全填入 OpenWrt：%s\n' "$TOKEN"
bash setup.sh "$PVE_IP" "$OPENWRT_IP" "$MONITOR_PORT" "$TOKEN"
unset TOKEN
```

如果尚未安装 Python3 或 sensors，可在 PVE 上执行 `apt update && apt install -y python3 lm-sensors`。不要在 OpenWrt 上执行 apt 命令。温度依赖内核暴露传感器，安装工具不保证所有硬件有测点。

检查：

```bash
bash install.sh status
bash verify.sh
systemctl is-active tgeek-pve-exporter.service
ss -lntp 'sport = :18765'
```

配置在 `/etc/default/tgeek-pve-exporter`，权限 600；包含 BIND、ALLOW、PORT、TOKEN。status 不打印 Token。

如果仍有早期 `tgeek-pve-monitor.service` 占用端口，先确认是旧监控服务，可停止它后再安装：

```bash
systemctl disable --now tgeek-pve-monitor.service
```

这条仅处理已确认的旧 TGEEK 服务，不要停止其它占用同一端口的未知服务。

## B. OpenWrt 配置（只在 OpenWrt 执行）

先按 [面板 1.6.5 安装说明](TGEEK-Panel-1.6.5-Install.md) 安装对应 IPK/APK。24 用 IPK，25 用 APK，不要把 PVE 压缩包当作 opkg/apk 包。然后：

```sh
# 更换地址时只修改 PVE_IP。这里不填写 OpenWrt 自己的地址。
PVE_IP=192.168.2.254
MONITOR_PORT=18765

ip -4 route get "$PVE_IP"
# 输出 src 应与 PVE 配置中的 ALLOW 相同。

# 输入 A 步骤生成的同一枚 Token。read 的输入不会成为命令历史。
# 当前终端会显示输入，不要在共享终端操作或截图。
printf '输入 PVE 监控 Token：'
read -r TOKEN
sh /usr/share/tgeek-panel/configure-pve.sh enable "$PVE_IP" "$MONITOR_PORT" "$TOKEN"
unset TOKEN

sh /usr/share/tgeek-panel/configure-pve.sh status
sh /usr/share/tgeek-panel/verify.sh
```

重新登录 LuCI，进入监控面板。原先直接 `wget /metrics` 不带 Token 收到 401 是预期行为，不能据此判断采集故障；使用面板自检。

## C. 已正常采集的设备

不需要重装。只升级 OpenWrt 面板会保留 PVE 地址与 Token。

如需使用本包更新同版 PVE 安装工具，在解压目录执行：

```bash
bash install.sh upgrade
```

会沿用已有 BIND/ALLOW/PORT/TOKEN，不重新生成 Token。

## D. 地址变化（保留原 Token）

先在 PVE 正常完成网络地址调整，再在 PVE 执行：

```bash
# 示例：PVE 改为 192.168.10.2，OpenWrt 改为 192.168.10.1。
# 只修改下面两个地址；第三个参数是监控端口。
bash /usr/local/share/tgeek-pve-exporter/change-address.sh \
    192.168.10.2 192.168.10.1 18765
```

旧版尚未安装该工具时，在本压缩包解压目录运行 `bash change-address.sh 192.168.10.2 192.168.10.1 18765`。工具确认 PVE 新地址已配置后，仅改 exporter 配置并重启该服务，不改变 PVE 网络。

然后在 OpenWrt 执行：

```sh
# 仅更新采集 URL，沿用已有 Token，不需要再输入。
uci set tgeek-panel.main.pve_url='http://192.168.10.2:18765/metrics'
uci commit tgeek-panel
sh /usr/share/tgeek-panel/configure-pve.sh status
sh /usr/share/tgeek-panel/verify.sh
```

如果换网卡后源 IP 不同，以 OpenWrt `ip -4 route get PVE新地址` 输出的 src 为准填写 ALLOW。

## E. VM 网卡变化、回滚与卸载

在 PVE 上添加/删除 VM 网卡或改网桥后，刷新只读映射快照：

```bash
bash /usr/local/share/tgeek-pve-exporter/refresh-vm-links.sh
```

回滚上次安装：

```bash
bash /usr/local/share/tgeek-pve-exporter/install.sh rollback
```

卸载/恢复首次安装前快照：

```bash
bash /usr/local/share/tgeek-pve-exporter/install.sh uninstall
```

如果首次安装前已有旧 exporter，会恢复它；如果原先没有，会移除服务文件。不会修改网络、VM 或防火墙。然后 OpenWrt 可禁用读取：

```sh
sh /usr/share/tgeek-panel/configure-pve.sh disable
```

## F. 常见故障

| 现象 | 检查方式 |
| --- | --- |
| 连接失败 | PVE 执行 `ss -lntp 'sport = :18765'`；核对管理地址确实在 `ip -4 -br addr` 中 |
| 401 | 请求缺少或不匹配监控 Token；不带 Token 访问不代表服务故障 |
| 403 | 核对 OpenWrt 的实际路由源地址与 ALLOW 一致 |
| 服务重启失败 | PVE 执行 `journalctl -u tgeek-pve-exporter.service -n 30 --no-pager` |
| VM 内 sensors 没有温度 | 虚拟机未暴露传感器时由 PVE 采集宿主机温度；无需在来宾盲目扫描硬件 |
| 升级后界面缺数据 | OpenWrt 执行 `/etc/init.d/rpcd restart`，退出 LuCI 重新登录并强制刷新 |

本安装包使用 `tgeek-pve-exporter.service`。早期脚本的 `tgeek-pve-monitor.service` 是另一版服务，不能混用其 ExecStart 参数或配置路径。排查截图不要包含 Token 或完整配置文件。

## 边界

HTTP Bearer Token 不提供传输加密，本方案仅适用于可信管理内网；不要映射到公网。源限制由采集服务校验，仍应遵守现有 PVE 管理网隔离策略。PVE 温度与 OpenWrt 来宾 CPU/磁盘硬件清单分开标注，不把虚拟磁盘当作宿主机真实 SSD。安装工具未在你的当前 PVE 上实跑；发行前已测试采集端 401/403/404、授权 JSON、未实现 POST 写入接口及不返回 Token。
