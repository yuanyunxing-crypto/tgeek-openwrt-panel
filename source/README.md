# TGEEK Panel 1.7.0：设备应用记录滚动修复

适用于 OpenWrt 24（IPK）和 OpenWrt 25（APK），两版使用相同前端源码。

## 原因与修复

1.6.9 只在应用模块每 3 秒绘制时恢复滚动位置。外层监控面板每 5 秒刷新硬件数据时，仍会把已挂载的应用模块移动到新的 DOM 树中，影响浏览器滚动状态。1.7.0 将应用模块与品牌页脚放在持久容器内，硬件刷新只更新硬件容器；应用模块继续按原周期独立采集、更新，并保留内部滚动位置。

1.7.0 安装包已同步至仓库：[OpenWrt 24 IPK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel_1.7.0-1_all.ipk)、[OpenWrt 25 APK](https://github.com/yuanyunxing-crypto/tgeek-openwrt-panel/raw/refs/heads/main/luci-app-tgeek-panel-1.7.0-r1.apk)。校验文件：[SHA256SUMS](../SHA256SUMS)。历史 Release v1.6.8 不包含本次修复。

下载完整包后按对应系统安装。1.7.0 两包载荷已核对，与同一份 18 个源文件完全一致。

## 已安装 1.6.8 / 1.6.9：应用前端补丁

下载并检查脚本后，在路由器上以 root 执行：

```sh
curl -4 -fL --connect-timeout 10 --max-time 120 \
  'https://raw.githubusercontent.com/yuanyunxing-crypto/tgeek-openwrt-panel/main/fixes/tgeek-scroll-fix-1.7.0.sh' \
  -o /tmp/tgeek-scroll-fix-1.7.0.sh &&
sh /tmp/tgeek-scroll-fix-1.7.0.sh
```

脚本只替换三个前端 JS 文件，使用固定源码提交及 SHA256 校验；下载或校验失败时不替换文件。先备份现有三个文件，并输出回滚命令。不修改网络、防火墙、LuCI 登录认证或采集配置。补丁不会修改包管理器记录的版本，后续安装完整 1.7.0 包即可统一版本。补丁仅适配 1.6.8 / 1.6.9，其他版本需安装完整包。

## 安装完整包

OpenWrt 24：上传 IPK 到 /tmp 后执行：

```sh
opkg install /tmp/luci-app-tgeek-panel_1.7.0-1_all.ipk
/etc/init.d/rpcd restart
```

OpenWrt 25：上传 APK 到 /tmp 后执行：

```sh
apk add --allow-untrusted /tmp/luci-app-tgeek-panel-1.7.0-r1.apk
/etc/init.d/rpcd restart
```

## 刷新与验收

关闭旧监控标签页，重新打开 LuCI 并强制刷新（Mac：Command + Shift + R；Windows：Ctrl + F5）。向下滚动“设备应用记录 Top 8”，连续等待至少 15 秒，覆盖 3 秒内部刷新和 5 秒外层刷新周期；滚动位置应保留。点击设备后仍可用“返回全部设备”复位。

本地通过内部刷新、采集期间滚动、设备筛选与连续四轮外层刷新的模拟回归测试。真实浏览器与路由器滚动效果尚待验收，不能把模拟测试当作设备实测。

