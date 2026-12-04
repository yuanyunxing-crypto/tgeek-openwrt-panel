# TGEEK PVE Exporter 1.4.0

为 TGEEK Panel 1.9.7 提供同机网络拓扑。保留原 CPU、温度、物理网口和旧 vm_links 接口。只修改 TGEEK 自己的程序、缓存和服务文件，不修改 PVE 网络、虚拟机配置、交换机配置或防火墙，不重启网络或虚拟机。

## 下载安装包（只在 PVE 宿主机执行）

```bash
cd /tmp
curl -fL --connect-timeout 10 --max-time 120 \
  -o TGEEK-PVE-Exporter-1.4.0-InstallKit.tar.gz \
  'https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/TGEEK-PVE-Exporter-1.4.0-InstallKit.tar.gz'
echo '61f5b5ef661542ac9452e29083a6bac067b3565444bd50475b2e9dbb3bcb11f7  TGEEK-PVE-Exporter-1.4.0-InstallKit.tar.gz' | sha256sum -c -
tar -xzf TGEEK-PVE-Exporter-1.4.0-InstallKit.tar.gz
cd tgeek-pve-exporter-1.4.0
```

已有 1.3.8-6 的宿主机，在解压目录执行：

```bash
bash install.sh upgrade
```

升级复用本机已有绑定地址、访问来源和鉴权配置，并备份旧版。不要在 OpenWrt 虚拟机中执行宿主安装器。

首次安装在 PVE 宿主机执行：

```bash
bash setup.sh
```

按提示填写实际管理地址、OpenWrt 访问源地址和端口。生成的鉴权信息只在本地保存并用于原有面板 PVE 接入，公开安装包不包含设备配置。OpenWrt 的现有 PVE 配置无需重填；此前未启用时，沿用面板的 PVE 接入流程。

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

已用合成 PVE 配置/sysfs 运行实际解析器，验证 QEMU/LXC、当前桥成员、VLAN、UUID、鉴权字段排除、配置过期和可选命令缺失。安装脚本通过语法检查；未在用户 PVE/systemd、网口和虚拟机上执行安装验证。
