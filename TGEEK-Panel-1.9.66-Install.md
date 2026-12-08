# TGEEK Panel 1.9.66 修复版源码与安装说明

本分支基于已发布的 1.9.65，提供 1.9.66 修复源码。1.9.66 的安装包尚未构建或发布；本说明先给出从源码构建和安装的方法。发布正式安装包后，再补充 GitHub Release 在线下载地址与 SHA256SUMS。

## 本版修复

- 已知交换机物理端口下的多个终端直接显示在端口下，旧版“端口下游 · 直连未确认”分组会被展开；每台终端保留自己的在线状态。
- 同一物理端口本轮有多台终端在线时，端口详情标记“存在共享接入迹象”；若多台设备是在不同时段出现、当前只有一台在线，则显示“终端曾切换/其他终端离线”。两种情况都保留每台终端直接挂在端口下，不凭 MAC 数量生成交换机、无线路由器、AP 或 Mesh 节点。
- 领势 Mesh AP 映射匹配节点公布的所有接口 MAC，减少无线终端挂到错误 AP 或 AP 在线状态未更新的情况。
- 对领势控制器本轮返回的最多两个私有节点管理地址，复用已保存账号进行只读 JNAP GetDeviceInfo 查询。可以在“无线终端识别”中关闭“Mesh 子节点认证”。认证成功、仅有 HTTP 响应和无响应会分别记录。HTTPS 证书校验失败时，只进行不携带账号的可达性探测。

## 从源码构建

将仓库切换到分支 `codex/1.9.66-topology-mesh-fix`，然后在仓库根目录执行：

```sh
cd source
```

OpenWrt 24.10 / IPK：

```sh
sh build-ipk.sh /tmp
```

生成文件名为 `luci-app-tgeek-panel_1.9.66-1_all.ipk`。

OpenWrt 25.x / APK（需安装 apk-tools v3）：

```sh
sh build.sh
```

生成文件名为 `luci-app-tgeek-panel-1.9.66-r1.apk`。

## 安装

将生成的包上传至路由器 `/tmp`。

OpenWrt 24.10：

```sh
opkg install /tmp/luci-app-tgeek-panel_1.9.66-1_all.ipk
/etc/init.d/rpcd restart
cat /usr/share/tgeek-panel/version
```

OpenWrt 25.x：

```sh
apk add --allow-untrusted /tmp/luci-app-tgeek-panel-1.9.66-r1.apk
/etc/init.d/rpcd restart
cat /usr/share/tgeek-panel/version
```

安装后重新登录 LuCI，再刷新拓扑采集。领势 Mesh 节点认证默认启用，可在无线接入设置中关闭；探测只访问控制器本轮返回的私有节点管理地址，最多两个地址，不扫描网段。
