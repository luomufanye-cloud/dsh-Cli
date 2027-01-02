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

## 2026-12-31 · 全屏启动开屏动画

- 新增 `src/startupSplash.ts`：交互式 TTY 启动时在入口早期接管物理终端（进入备用屏、清屏、隐藏光标、关闭回显），隐藏启动终端内容，同时播放像素鲸鱼（尾摆、鳍动、喷水、眨眼）+ `DSH CLI` 渐变大字流光 + 副标题与加载指示的全屏开屏动画；动画与 DSH Host 组合同步进行，首个 TUI 帧前还原终端并交还给正常界面。
- 跳过矩阵：非 TTY、`DSH_TUI_NO_SPLASH=1`、`TERM=dumb`、内核切换 handoff 与 `/restart` 替换；播放中任意键跳过，`Ctrl+C` 还原终端后以 130 退出；`NO_COLOR` / `FORCE_COLOR=0` 时无彩色。窄/矮终端自动降级为紧凑字标或单行标题，保持行列不溢出。
- 在 `src/dsh-adapter/host-entry.ts` 与 `src/dsh-adapter/plugin.ts` 接入生命周期（`ensureStartupSplash` / `finishStartupSplash`），失败/委托/退出路径均会还原终端。
- 新增 `scripts/verify-startup-splash.ts`（`pnpm verify:startup-splash`）；`scripts/verify-terminal-size-source.mjs` 登记开屏对物理终端尺寸的读取；配置文档（中英）补充 `DSH_TUI_NO_SPLASH`。
- 启动加载优化：`src/dsh-adapter/host-dsh.ts` 将 `createRuntimeResolution` 的结果缓存到 `~/.dsh-tui/host-resolution-cache.json`，按安装清单、profile/lockfile、bundle 补丁与包目录存在性校验失效；缓存按指纹保留最近 8 条，多 profile 或升级前后交替启动时各自命中（兼容读取旧版单条缓存，LRU 淘汰）。`findHostDsh` 的 `host-dsh-cache.json` 同样保留最近 8 个 PATH 变体，按候选/清单 mtime 与更早 PATH 目录是否新出现 `dsh` 候选校验，无关目录 mtime 变化或尾部 PATH 变化不再误失效。两处命中/未命中通过 `DSH_TUI_BOOT_TRACE` 的 `host-resolution-cache-hit/miss`、`host-dsh-cache-hit/miss` 标记可观测。本地热启动的 runtime resolution 阶段由约 0.44s 降到缓存命中校验，`entry-hijacked` 约缩短 0.5–0.8s（可用 `DSH_TUI_DISABLE_HOST_CACHE=1` 关闭缓存）。
- 新增 `src/components/StartupBootScreen.tsx`：首帧后若 DSH 基础插件仍在组合（`channel.ready === false`），由 `Chat` 继续显示同一套鲸鱼/字标/流光开屏动画，直到会话就绪后再进入 Launchpad，不再中途露出主页的“正在启动 DSH…”占位页；只在本次进程实际显示过原生开屏时启用，不影响非 TTY/测试路径。
- 新增 `scripts/verify-host-resolution-cache.ts`（缓存命中、多 profile 交替命中/隔离失效、旧版单条缓存兼容、LRU 上限、损坏重建、目录缺失/补丁变更失效、禁用开关、旧宿主回退）；`verify-startup-perf-compose.ts` 补充多 PATH 变体交替命中、尾部 PATH/无关 mtime 不误失效与 boot trace 标记断言；`verify-startup-splash.ts` 补充进程级 shown/finish 断言。
- 开屏质感升级：帧率提升到约 30 fps，鲸鱼与字标按同色段合并写入 ANSI 降低闪屏；鲸鱼加入蓝青渐变、斜向扫光、呼吸光晕与爱心动画；原生开屏与 React 续播共用同一套 whale runs 渲染和共享计时，交接时动画位置连续不重置。
- 开屏动画改为独立子进程渲染（`src/dsh-adapter/splash-worker.ts`），不再被 DSH 模块加载与 122 个基础插件组合阻塞主线程；原生开屏一直保持到启动会话就绪（或失败/用户跳过）后才停止并挂载 Ink 界面，Launchpad 出现即可用，不再中途切到卡顿的加载页。

## 2027-01-01 · OpenFactory 集成与 `/factory`

- 自动化 CLI adapter 增加 DSH `0.4.0-rc.2` 验证版本（与 0.2.x 同一 headless 事件/管理协议；本地 live run、`session list` 与文件写入验证通过），`docs/cli.md` / `docs/cli.en.md` 同步。
- 新增 `/factory [参数...]` 本地命令（全后端可用）：挂起 Ink 做终端交接并在当前项目目录打开 OpenFactory，退出后恢复 TUI；未安装 `openfactory` 时回退 `npx --yes @agentlylabs/openfactory`，失败或非零退出给出提示。实现位于 `src/utils/openFactory.ts`。
- 文档补充 OpenFactory 自定义 worker 配置示例（`~/.openfactory/workers.json`：`node` + dsh-cli JS 入口，builder `workspace-write`、reviewer `read-only`；headless 凭据库可用 profile patch 显式启用，或在启动 shell 导出 provider key）。
- 新增 `scripts/verify-openfactory-integration.ts`（`pnpm verify:openfactory`）：PATH 解析（POSIX 可执行位 / Windows PATHEXT）、安装与 npx 回退、交接调用与结果透传、`/factory` 命令目录/可见性/中文描述。

## 2027-01-01 · 开屏动画防残影与流畅度修复

- `src/startupSplash.ts` 新增有状态差分绘制器 `StartupSplashPainter`：首帧/窗口尺寸变化时清屏重绘，后续只重画发生变化的行，使用绝对光标定位（不依赖 `\r\n` 与自动换行）、每行 `\x1b[0m\x1b[K` 清除到行尾，并用 DEC 同步输出（`\x1b[?2026h`/`\x1b[?2026l`）包住每次更新；恢复序列先退出同步模式，避免窗口/终端慢时旧帧叠加与撕裂残影。
- 独立开屏子进程 `src/dsh-adapter/splash-worker.ts` 改为递归定时调度并尊重 stdout 背压（未 drain 时跳帧、drain 后按当前时间绘制），动态读取窗口尺寸响应 resize；父进程停止等待超时时先强制结束子进程，避免它继续写帧覆盖 Ink 界面。
- `scripts/verify-startup-splash.ts` 补充差分绘制、同步输出、未变化帧跳过与 resize 清屏断言。
- 修复鲸鱼行内“彩色段之后的透明段”未先 `\x1b[0m` 重置 SGR 的问题：透明空格会继承上一格背景色，在动画里形成拖尾/残影色块；`verify-startup-splash.ts` 增加全尺寸/多时刻背景泄漏断言。

## 2027-01-02 · 本地 ADE 面板（M1，attach 模式）

- 新增 `src/ade/`（零核心改动、仅 Node 内建）：`panel-server.ts` 在当前 TUI 进程内提供仅监听 `127.0.0.1` 的 HTTP + SSE 面板服务，复用当前 `ChannelUi`、`QuestionStore` 与审批 store（同一事实源），提供 `GET /api/state`、`GET /api/events`、`POST /api/input|steer|cancel`、`POST /api/approvals/:key`、`POST /api/questions/:key/answer|cancel`；每次启动随机 256-bit token（URL `#fragment` + Bearer 鉴权），校验 `Host`/`Origin`，请求体上限与字段/选项校验，不向页面暴露凭据/环境变量，审批与问卷仅按当前快照 key 显式结算（`suppressAlwaysAllow` 等被抑制选项 fail-closed）。
- 新增 `src/ade/panel-page.ts`：极简单页响应式 Web 面板（无第三方依赖、严格 CSP 外链脚本/样式、全部 `textContent` 渲染、中英文切换）；实时对话/工具卡、模型/目录/分支/token/上下文、发送/排队/注入/停止、审批弹层（含拒绝原因与 diff 摘要）与问卷弹层（多问进度、多选、自定义、密码、取消）。
- 新增 `/ade [start|stop|status]` 本地命令（全后端可用，中英描述）与环境变量 `DSH_TUI_ADE=1` 自动开启（兼容旧写法 `DSH_TUI_PANEL=1`，且 `DSH_TUI_ADE` 优先）；`src/dsh-adapter/plugin.ts` 仅在非 shadow 模式挂载并用 `ctx.effect` 随进程/会话清理，状态变更以 110ms 节流合并后经 SSE 广播。
- 新增 `scripts/verify-ade-panel.ts`（`pnpm verify:ade`，93 项检查，已加入 `verify:build`）：生命周期/重启换 token、静态页面与 CSP、鉴权/Host/Origin/请求体校验、状态投影与行数上限、输入动作、SSE 初始帧与合并广播、真实 `QuestionStore` 与 `PermissionStore` 的问卷/审批桥接（过期 key、fail-closed、反馈、diff 摘要）以及退出 fail-closed。
- 新增 `scripts/verify-ade-chat.tsx`（17 项检查，随 `verify:ade` 运行）：真实 Chat 屏幕下验证 `/ade` 启动并打印 URL、`/ade status` 复用地址、`/ade stop` 成功/未运行提示、非法参数用法以及无面板宿主时的不可用提示。真实 TUI（本机覆盖安装构建）验证 `DSH_TUI_ADE=1` 自动启动以及 `/api/state`、SSE 正常；真实浏览器验证实时对话、发送、审批拒绝并携带原因、问卷选择/自定义提交与取消、中英切换（期间修复切换语言后连接状态文案未更新）。
- 文档同步：`README.md` / `README_ZH.md`、`docs/user-guide*.md`（§4.10）、`docs/configuration*.md`（环境变量表），`guide/` 已重新生成。
