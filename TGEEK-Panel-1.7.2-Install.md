# TGEEK Panel 1.7.2：取消出口匹配与扩展菜单

按用户要求撤回出口匹配功能。只需升级主面板并卸载独立扩展，不再安装任何 Egress 新包。

## 取消内容

- 删除“出口接口与连接判断 · 自动发现”区块、接口卡片和设备出口汇总。
- 删除“系统连接与出口”数据来源、图谱的出口判断末端及明细中的出口依据。
- 主面板停止调用独立出口采集器，并移除相应执行权限。
- 卸载 `luci-app-tgeek-egress` 后，“出口与连接”“出口显示设置”两个二级菜单和独立采集文件一起移除。

原有 OAF 应用记录、Nikki/Mihomo 连接、MosDNS 统计、硬件与网络监控保留。沿用 1.7.0 的持续挂载及滚动位置保持，保留空数组项过滤。只改 TGEEK 自己的面板文件，不修改 OpenWrt、原生 LuCI、主题、网络、路由、防火墙、DNS 或其他插件配置。

## 下载

| 系统 | 本次只下载主面板 |
|---|---|
| OpenWrt 24 / opkg | [luci-app-tgeek-panel_1.7.2-1_all.ipk](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel_1.7.2-1_all.ipk) |
| OpenWrt 25 / apk | [luci-app-tgeek-panel-1.7.2-r1.apk](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel-1.7.2-r1.apk) |

[SHA256 校验文件](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/blob/main/TGEEK-Panel-1.7.2-SHA256SUMS)

以下命令在路由器 SSH 终端以 root 执行。先升级主面板，安装成功后再卸载出口扩展；卸载在主包安装命令结束后执行，避免在软件包安装脚本中递归调用包管理器。

### OpenWrt 24：下载、安装并取消扩展

```sh
(
    set -eu
    cd /tmp
    curl -4 -fL --connect-timeout 10 --max-time 120 \
        'https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel_1.7.2-1_all.ipk' \
        -o luci-app-tgeek-panel_1.7.2-1_all.ipk
    printf '%s\n' 'c4e491721d5db9d405864cd122e6ccec678e2f0fc27dc25e7a7bae6dcc0a517c  luci-app-tgeek-panel_1.7.2-1_all.ipk' | sha256sum -c -
    opkg install /tmp/luci-app-tgeek-panel_1.7.2-1_all.ipk
    if opkg status luci-app-tgeek-egress 2>/dev/null | grep -q '^Status:.* installed$'; then
        opkg remove luci-app-tgeek-egress
    fi
    /etc/init.d/rpcd restart
)
```

### OpenWrt 25：下载、安装并取消扩展

```sh
(
    set -eu
    cd /tmp
    curl -4 -fL --connect-timeout 10 --max-time 120 \
        'https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel-1.7.2-r1.apk' \
        -o luci-app-tgeek-panel-1.7.2-r1.apk
    printf '%s\n' 'b2b732c6c1316a5a0b819b307cb63c6089bc605acef8e907bc3a8ac39c1cb63e  luci-app-tgeek-panel-1.7.2-r1.apk' | sha256sum -c -
    apk add --allow-untrusted /tmp/luci-app-tgeek-panel-1.7.2-r1.apk
    if apk info -e luci-app-tgeek-egress >/dev/null 2>&1; then
        apk del luci-app-tgeek-egress
    fi
    /etc/init.d/rpcd restart
)
```

APK 使用单次本地 `--allow-untrusted` 参数，不要求创建新密钥，不改变全局签名策略。rpcd 是管理服务，不是网络服务。

## 如果手动上传安装包

在电脑上下载对应的一个主面板包，通过 SCP/SFTP 上传到路由器 `/tmp`。执行对应版本安装块中从 `cd /tmp` 后的校验、安装、卸载扩展和 rpcd 重启步骤，跳过 curl 下载命令。

**仅升级主面板不会自动卸载另一个软件包，因此不能省略取消扩展这一步。** 如已安装 1.7.2，只需执行以下对应的一条卸载命令，再重启 rpcd：

OpenWrt 24：

```sh
opkg remove luci-app-tgeek-egress
/etc/init.d/rpcd restart
```

OpenWrt 25：

```sh
apk del luci-app-tgeek-egress
/etc/init.d/rpcd restart
```

确认未安装过扩展时不需要执行卸载。原扩展的个人备注或独立密钥可能由包管理器保留，但不再注册菜单或运行采集，本次不主动销毁这些私有数据。

## 安装后确认

关闭旧标签页，退出并重新登录 LuCI，强制刷新浏览器（Mac：Command + Shift + R；Windows：Ctrl + F5）。

- 面板不再出现出口接口卡片、匹配区块及“系统连接与出口”选项。
- 顶部不再有“出口与连接”“出口显示设置”两个扩展菜单。
- 原有监控模块、设备筛选和列表滚动继续正常使用。

只读检查版本：

```sh
cat /usr/share/tgeek-panel/version
```

应显示 `1.7.2-r1`；IPK 包版本格式为 1.7.2-1。PVE 采集端无需重装，不需要重启网络或整机。

## 验证记录

15 组原面板 Node 回归测试通过。主监控模块与 1.7.0 基线一致，仅增加空数组项过滤；无出口采集调用或相关 ACL。两版安装包已解包核对载荷、root 所有权和文件哈希。

隔离 apk-tools v3 环境中，从 1.7.1 升级到 1.7.2 并卸载 0.1.1 扩展，确认两个菜单文件、扩展 ACL、独立采集器移除，原面板仍保留。该测试使用模拟依赖、禁用安装脚本，不等于 OpenWrt 路由器实机验证。未进行 OpenWrt 24/25 或 ARM64 实机验证。

历史安装包保留用于版本对照，但 Egress 扩展及 1.7.1 出口集成方案已取消，不再推荐安装。活动源码中的扩展实现撤下，历史源码可从 Git 提交记录查看。
