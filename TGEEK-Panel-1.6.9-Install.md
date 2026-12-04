# TGEEK 面板 1.6.9：列表刷新保留滚动位置

修复设备应用记录列表每次自动刷新后跳回顶部。刷新时保留列表和卡片的横向、纵向滚动位置；切换设备、数据来源或“查看全部/前8台”时重置位置。数据减少时，浏览器会把位置限制在新的有效范围内。

OpenWrt 25：上传 APK 到 /tmp 后执行：

```sh
apk add --allow-untrusted /tmp/luci-app-tgeek-panel-1.6.9-r1.apk
/etc/init.d/rpcd restart
```

OpenWrt 24：上传 IPK 到 /tmp 后执行：

```sh
opkg install /tmp/luci-app-tgeek-panel_1.6.9-1_all.ipk
/etc/init.d/rpcd restart
```

安装后强制刷新浏览器页面，必要时退出 LuCI 后重新登录。

验证：向下滚动“设备应用记录”，等待超过3秒，位置应保持。已有数据刷新、设备筛选回归检查及滚动状态模拟测试通过。本次环境缺少 Chromium 实际可执行文件，尚未在真实浏览器和路由器上验证。

GitHub 公开安装包上传尚未完成，当前版本仅提供源码；1.6.9 安装包须使用本次对话提供的文件。
