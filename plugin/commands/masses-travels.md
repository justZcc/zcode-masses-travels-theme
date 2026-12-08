---
description: 切换/开关众生行记主题
---

用户想操作《众生行记》主题。先调用 `zmt_status`：

- `patched` 为 false，或 `bootMatches` / `versionMatches` 为 false：告诉用户需要**完全退出 ZCode（托盘退出）**，在终端运行
  `node "<插件目录>/bin/zcode-mt.mjs" apply`，再打开 ZCode。
- 已打补丁：按用户意思调用 `zmt_config_set`：
  - `enabled`：主题总开关；界面会自动刷新一次。
  - `motion`：圣堂星盘 20 秒黄金分割拆分动画；约 1.5 秒内生效。

`zmt_apply` / `zmt_restore` 不在运行中的 MCP 里提供；如果用户要撤销，先退出 ZCode，再运行 `restore`。
