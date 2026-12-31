# 相对上游的改动 / Changes relative to upstream

- 上游：<https://github.com/ccch1mneyyy/dsh-TUI>（`v0.22.2`，commit `8f7445c0`，MIT）
- 本项目：**dsh-Cli** — <https://github.com/luomufanye-cloud/dsh-Cli>

## 2026-12-30 · 首次公开

- 项目改名 **dsh-Cli**（仓库名、README 标题；npm 包名与 CLI 命令保持与上游一致，暂未改动）
- 新增来源声明：`README.md` / `README_ZH.md` 顶部「关于本项目 / About this project」区块
- `LICENSE` 追加本项目版权行（原作者版权行与 MIT 原文完整保留）
- 新增 `NOTICE`（归属与第三方许可说明）与本文件 `CHANGES.md`
- 本次首次公开改动未涉及功能代码（后续启动优化见下）

## 2026-12-30 · 启动优化

- **bundled presets 预注册**：DSH 内嵌入口在宿主组合期间一旦拿到 `agentPresets` 服务就并行预注册 bundled presets，`installPresets` 后续复用该次注册，不再让启动会话在 attach 阶段重复等待优先 preset（本地实测 attach 阶段缩短约 500ms）。
- 同一 preset roster 上的重复/并发注册去重：每个 bundled preset 只注册一次，teardown effect 由首次注册方持有；失败后允许后续调用重试。
- **内核按需探测**：启动页不再自动探测其它可选内核（Claude / Codex / ACP 的可执行文件扫描）；只保留当前内核显示，用户打开内核选择器或调用内核命令时再按需探测。已有登录方式或模型商时，启动不再等待这些外部 CLI 检索。

## 2026-12-30 · 命令入口改名

- 启动命令由 `dsh-tui` / `dst` 替换为单一命令 **`dsh-cli`**（`package.json` 的 `bin` 只保留 `dsh-cli`，指向同一 `bin/dsh-tui.js` 启动器；不再提供旧命令别名）。
- 启动器帮助、`doctor` / `safe` / `update` / `migrate` 指引与相关 i18n 文案、README 同步改为 `dsh-cli`；npm 包名、profile 名与 `~/.dsh-tui` 数据目录保持不变以兼容既有安装与 profile。

## 2026-12-31 · 裸 `dsh` 默认入口

- 新增 `dsh-cli shim [install|uninstall|status]`：在当前 PATH 的 `dsh` 命令目录写入同名包装器，无参数 `dsh` 启动本终端界面，带参数的 `dsh <args>` 原样交给官方 dsh 入口；安装时把原命令文件备份到命令目录内并记录清单，`uninstall` 可完整还原（Windows 覆盖 `dsh.cmd` / `dsh.ps1` / `dsh`，POSIX 备份并还原符号链接）。升级官方 dsh 覆盖包装器后重新运行 `install` 即可修复并刷新备份。
- 新增 `scripts/verify-dsh-shim.mjs` 回归（`pnpm verify:dsh-shim`），覆盖安装/状态/卸载、包装器参数转发、幂等重装与官方升级后的备份刷新。README / README_ZH 与启动器帮助同步补充该命令。
