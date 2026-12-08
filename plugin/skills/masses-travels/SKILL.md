---
name: masses-travels
description: ZCode 的《众生行记》主题（移植自 FriksD/masses-travels-codex-theme）。当用户说「换众生行记主题」「圣堂星盘」「纸页/钴蓝主题」「关掉主题动画」「主题没生效」时使用。
---

# 众生行记主题（ZCode 移植）

原项目是 Codex 桌面端的主题（`theme.css` + `renderer.js` + 代码生成的 SVG 星盘）。ZCode 没有 DSH/Codex 的 DOM 钩子，所以这里保留**原版主题文件不改**，额外加了一层宿主适配器，把 ZCode 的真实节点映射成 Codex 的钩子：

- 侧栏：`aside` / 新建任务 / 项目行（六边形节点）/ 会话行 / 分区标题（§ 编号，项目与分组视图共用）
- 主区：`main` / 消息（`data-message-author-role`）/ 内容层（`_WorkspaceContent_`）
- 顶栏：chrome（品牌 LATERANO、项目说明、RECORD·06 / ZCode）+ 标题行 + OPERATION 行迹带（三段式，116px）
- 输入框：`data-composer-body` / location rail（只放真实的「选择项目」按钮）
- 设置页：`group/settings` / `data-settings-panel-slug` / `§ LATERANO · CONFIGURATION` 眉标

## 状态与开关

- `zmt_status`：补丁是否写入 `app.asar`、boot 是否匹配、备份版本/哈希、ZCode 版本是否一致。
- `zmt_config_get` / `zmt_config_set`：
  - `enabled`：总开关；切换后 renderer 自动刷新一次，回到原生界面。
  - `motion`：圣堂星盘 20 秒黄金分割动画；保存后约 1.5 秒内生效。
  - `motionOnThread`：保留字段，当前不生效（历史会话固定静态）。
- 未打补丁时：让用户**完全退出 ZCode（托盘退出）**，运行
  `node "<插件目录>/bin/zcode-mt.mjs" apply`，再打开 ZCode。
- 还原：完全退出后运行 `restore`。备份按 ZCode 版本 + asar 哈希保存，版本不匹配时 restore 会拒绝，避免降级。
- `zmt_apply` / `zmt_restore` 不在运行中的 MCP 里提供（ZCode 运行时无法安全改写 `app.asar`）。

## 已知边界

- 顶栏是 ZCode 的一条 48px header 撑成三段：原生返回/前进与窗口按钮保留；Codex 的「文件/编辑/视图/帮助」菜单没有移植（ZCode 没有对应原生菜单）。
- 主题按 ZCode 的浅/深色类（`theme-zai-light/dark`）自动切纸页 / 夜曲。
- 极窄窗口 <1100px 隐藏顶栏项目说明，<900px 隐藏右侧 Y 标尺。
- ZCode 升级会覆盖 `app.asar`，重新 `apply` 一次即可（会为新版本新建备份）。

原项目：https://github.com/FriksD/masses-travels-codex-theme （MIT）
