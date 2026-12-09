# TGEEK Panel 1.9.66-r11 安装说明

本版以 1.9.66-r10 为基线修复首屏等待、重复全量采集、快照状态、设备速率口径、无线父级和 OAF 6.17 接口兼容问题。安装前建议备份 `/etc/config/tgeek-panel`、`/etc/tgeek-panel` 与已有 AP/交换机配置。

## 构建

在源码目录执行：

```sh
# OpenWrt 24.10：生成 IPK 到 /tmp
sh build-ipk.sh /tmp

# OpenWrt 25.x：需要 apk-tools v3
sh build.sh
```

生成文件：

- 24.10：`/tmp/luci-app-tgeek-panel_1.9.66-11_all.ipk`
- 25.x：源码目录下 `luci-app-tgeek-panel-1.9.66-r11.apk`

24.10 的 IPK 使用标准 `ar` 容器格式。若目标路由器或构建环境没有 GNU `ar`，请在 OpenWrt SDK／Linux 构建环境生成，避免产出 opkg 无法识别的包。

## 安装 OpenWrt 24.10

将 IPK 上传到路由器 `/tmp` 后执行：

```sh
opkg install /tmp/luci-app-tgeek-panel_1.9.66-11_all.ipk
/etc/init.d/rpcd restart
cat /usr/share/tgeek-panel/version
```

## 安装 OpenWrt 25.x

将 APK 上传到路由器 `/tmp` 后执行：

```sh
apk add --allow-untrusted /tmp/luci-app-tgeek-panel-1.9.66-r11.apk
/etc/init.d/rpcd restart
cat /usr/share/tgeek-panel/version
```

版本文件应显示 `1.9.66-r11`。首次打开页面先显示快照或快速接口状态；后台完成采集后自动更新。也可在面板中点“手动刷新全量数据”。

## 现场核验

- 页面首屏是否先出现；缓存时间、过期状态和错误状态是否可见。
- 接口速率是否独立更新；无线终端速率来源应显示 hostapd 站点计数。没有交换机设备级计数的有线终端应显示“暂无设备级速率数据”。
- OpenWrt 25 的 hostapd 当前客户端、MX5300 当前客户端表、Mesh 节点与交换机 FDB/LLDP 需以现场当前输出核对。源码不能凭 DHCP 租约或旧 FDB 推断 AP 父级。
- OAF 6.17 是否提供 `appfilter dev_list`、返回对象字段是否匹配，需在实际安装上通过 `ubus -v list appfilter` 和只读调用确认。若没有 `dev_list`，OAF 模块报告不可用，不影响其他面板模块。

PVE 宿主机 Exporter 仍单独安装，沿用现有 TGEEK PVE 1.4.2 安装包与说明。
