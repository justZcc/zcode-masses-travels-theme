# 众生行记 · ZCode 移植

原项目：[FriksD/masses-travels-codex-theme](https://github.com/FriksD/masses-travels-codex-theme)（MIT）
把 Codex 桌面端的《明日方舟》众生行记同人主题移植到 **ZCode 4.x**。

![新聊天页：圣堂星盘（浅色，20 秒黄金分割拆分）](docs/sanctum-split-light.gif)

## 预览

| | 浅色 · 纸页 | 深色 · 夜曲 |
| --- | --- | --- |
| 新聊天 | ![](docs/preview-chat-light.png) | ![](docs/preview-chat-dark.png) |
| 会话 | ![](docs/preview-thread-light.png) | ![](docs/preview-thread-dark.png) |
| 设置 | ![](docs/preview-settings-light.png) | ![](docs/preview-settings-dark.png) |

## 原则

`theme.css` 与 `renderer.js` **一个字节都不改**，跑的是原版主题；只额外加一层
`plugin/assets/runtime/adapter.js`（宿主适配）和 `bridge.css`（把 Codex 的 `--mt-*` 接到 ZCode 的 `--color-*`）。
原版的全部装饰都在：

- 新聊天：圣堂星盘（20 秒整幅沿黄金分割拆分）、半调网点、Y 标尺、左侧档案边、0.618/0.382 辅助线
- 顶栏：LATERANO 徽记 + 众生行记斜切标签 + 项目说明 + RECORD·06 / ZCode
- 会话：OPERATION 行迹带（MT-n / X·Y 坐标）
- 侧栏：归档式分区标题（§ 01/02，项目视图和分组视图共用）、六边形作战节点、启程铭牌、羽兽轨道（长列表自动退为水印）
- 输入框：直角裁切框 + 四角手柄 + location rail（只放 ZCode 真实的「选择项目」按钮）
- 设置页：§ LATERANO · CONFIGURATION 眉标、网点、Y 标尺
- 浅色纸页 / 深色夜曲，跟随 ZCode 的浅/深色

## 安装

需要 Node.js 18+（用于运行安装器）。

1. 完全退出 ZCode（托盘退出）。
2. 双击 `install.cmd`（或 `node plugin/bin/zcode-mt.mjs apply`）。
3. 打开 ZCode。

撤销：退出后双击 `restore.cmd`（用完整备份覆盖 `app.asar`）。

> 安装器会修改 ZCode 的 `resources/app.asar`，并在 `%LOCALAPPDATA%\zcode-mt-theme\backup`
> 保存完整备份。备份按 ZCode 版本 + `app.asar` 哈希保存；ZCode 升级后会为新版本新建备份，
> 旧备份不会被覆盖到新版上。`restore` 在版本不匹配时会拒绝执行，避免降级。

## 配置

`%LOCALAPPDATA%\zcode-mt-theme\config.json`：

```json
{ "enabled": true, "motion": true, "motionOnThread": false }
```

- `motion`：星盘 20 秒拆分动画；保存后约 1.5 秒内生效。
- `enabled`：主题总开关；切换后 renderer 会自动刷新一次，回到原生界面。
- `motionOnThread`：保留字段，当前不生效（历史会话固定静态星盘）。

也可以用插件工具：`zmt_config_get` / `zmt_config_set`（`enabled` / `motion`）。

## 作为 ZCode 插件市场

`marketplace.json` 已指向 `./plugin`。把这个仓库加为本地/远程插件市场，安装「众生行记主题」后可以：

- `zmt_status`：补丁 / boot / 备份 / 版本是否匹配
- `zmt_config_get` / `zmt_config_set`

`zmt_apply` / `zmt_restore` 需要 ZCode 完全退出，**不在运行中的 MCP 里提供**；请用
`install.cmd` / `restore.cmd` 或 `node plugin/bin/zcode-mt.mjs apply|restore`。

## 与 Codex 版的差异（结构原因，非删减）

ZCode 只有一条 48px 的 `workspace-header`，没有 Codex 的「36px chrome + 46px 标题行」两层结构。
适配器把这条 header 撑成三段：**chrome 36 / 标题 48 / 行迹带 32**，保留 ZCode 自己的返回/前进与窗口按钮。

- Codex 的「文件/编辑/视图/帮助」菜单条没有移植：ZCode 没有对应原生菜单。
- location rail 只保留 ZCode 真实的「选择项目」按钮（搬进 rail），不添加宿主没有的控件。
- 设置页使用 ZCode 自己的窗口按钮布局，不再强行 fixed 到顶栏。

ZCode 升级会覆盖 `app.asar`，重新运行 `install.cmd` 即可。

## 已知边界

- 极窄窗口（<1100px）会按原版规则隐藏顶栏项目说明；<900px 会隐藏右侧 Y 标尺，避免压住正文。
- 侧栏折叠是 ZCode 原生的 6px 收窄行为，不是主题控制的。
- 长会话的滚动/打字性能按 60fps 预算优化过；若机器更慢，可先关闭 `motion`。

## 许可

MIT。原主题与上游素材的版权声明见 [LICENSE](LICENSE) 与 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
