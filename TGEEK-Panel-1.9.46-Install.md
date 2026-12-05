# TGEEK Panel 1.9.46 安装与升级

这一版让同级中没有下游设备的终端优先同排。空间不足时，先把带下游的分支排到下一行。终端仍跟随原来的上级。

## 下载

| 系统 | 安装包 |
| --- | --- |
| OpenWrt 24 | [IPK](luci-app-tgeek-panel_1.9.46-1_all.ipk) |
| OpenWrt 25 | [APK](luci-app-tgeek-panel-1.9.46-r1.apk) |

[SHA256 校验](TGEEK-Panel-1.9.46-SHA256SUMS) · [源码归档](TGEEK-Panel-1.9.46-Source.tar.gz)

## 从 1.9.45 升级

备份 TGEEK Panel 配置，然后在 LuCI 的软件包页面上传并安装对应的包。也可在设备终端进入下载目录后安装。

OpenWrt 24

```sh
opkg install ./luci-app-tgeek-panel_1.9.46-1_all.ipk
```

OpenWrt 25

```sh
apk add --allow-untrusted ./luci-app-tgeek-panel-1.9.46-r1.apk
```

APK 为未签名发布包。安装前按校验表确认下载文件的 SHA256。

安装完成后执行以下命令重新加载 LuCI 的 RPC 接口，然后重新登录 LuCI 并刷新浏览器页面。

```sh
/etc/init.d/rpcd restart
cat /usr/share/tgeek-panel/version
```

## 验证与回滚

打开网络拓扑检查没有下游设备的同级终端是否优先同排。带下游的分支在空间不足时会排到下一行。

如需回滚，请使用 [1.9.45 安装包](TGEEK-Panel-1.9.45-Install.md#下载)及升级前的配置备份。

已通过布局回归和从 1.9.45 升级的隔离测试。实机待验证。
