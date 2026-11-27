
TGEEK Panel V1.3.8-4

网卡响应式布局 · PVE 网口状态修正

下载 OpenWrt IPK

下载完整分发包

下载完整源码

安装及回滚说明
# TGEEK Panel V1.3.8-4 — 网卡卡片布局修复

基于 V1.3.8-3，不变更 CPU、磁盘温度、PVE API、WAN 采集、conntrack、mwan3、防火墙及网络配置。

## 界面调整

- 4 张网卡卡片（典型 LAN、WAN、PVE nic0、nic1）在宽屏下同一排四列，不再出现第四张单独换行造成的大块空白。
- 根据卡片数量选择布局：1 张一列、2 张两列、3 张三列、4 张四列、5/6 张三列、7 张以上最多四列；屏幕宽度不大于 1450px 时变为两列，不大于 740px 时单列。
- 保持卡片信息及实际数据来源不变，保持系统 LuCI 主题颜色。
- 兼容 PVE exporter 返回的 `carrier: true`、`carrier: 1` 和 `carrier: "1"`，避免真实网卡在线却显示“未连接”。不更动 PVE 数据获取逻辑。

## 安装

将 IPK 上传到 OpenWrt /tmp，执行：

```sh
opkg install /tmp/luci-app-tgeek-panel_1.3.8-4_all.ipk
opkg status luci-app-tgeek-panel | grep -E 'Package:|Version:'
```

更新后强制刷新 LuCI（避免旧 JS 缓存）。不需要重新启动 OpenWrt、PVE、WAN 或 mwan3。

## 检查

打开 LuCI 状态页，确认四网卡在宽屏同排，缩小页面后为两列或一列。核查 PVE 网卡在线状态和 WAN 累计值未变化。若与已有 LuCI 样式冲突，先检查自定义主题 CSS；新版 IPK 不修改系统 Bootstrap CSS。

## 回滚

安装前将旧 `1.3.8-3` IPK 留存。`preinst` 会将面板文件备份至 `/root/tgeek-panel-backups/pre-ipk-1.3.8-4`（只有首次安装当前版本时写入）。如回退请使用原有 IPK 升/降级流程并保留 UCI 配置，勿强制覆盖其他插件文件。

## 测试范围

已完成 JavaScript 静态语法、四卡/两卡/三卡 CSS 配置核对、IPK 归档结构与 `control` 元数据检查。未在目标 OpenWrt 浏览器实机验证，属于布局修复候选版。
