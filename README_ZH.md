<h1 align="center">dsh-Cli — DeepSeek Harness 终端 TUI / CLI</h1>

<p align="center">
  <a href="README.md">English</a> · <strong>简体中文</strong> · <a href="docs/README.md">文档索引</a> · <a href="https://github.com/luomufanye-cloud/dsh-Cli/releases">下载安装</a> · <a href="https://github.com/luomufanye-cloud/dsh-Cli/issues">问题反馈</a>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/readme/hero-zh-dark.webp">
    <img src="docs/assets/readme/hero-zh-light.webp" alt="dsh-Cli（dsh-TUI 社区修改版）：让 DeepSeek Harness 在终端里更好用的 TUI 与 CLI" width="100%">
  </picture>
</p>

<p align="center">
  <a href="https://github.com/luomufanye-cloud/dsh-Cli/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/luomufanye-cloud/dsh-Cli/actions/workflows/ci.yml/badge.svg"></a>
  <a href="LICENSE"><img alt="MIT License" src="https://img.shields.io/badge/license-MIT-4b6fff?style=flat-square&labelColor=263146"></a>
  <a href="https://github.com/luomufanye-cloud/dsh-Cli/stargazers"><img alt="GitHub stars" src="https://img.shields.io/github/stars/luomufanye-cloud/dsh-Cli?style=flat-square&color=4b6fff&labelColor=263146"></a>
  <img alt="基于 dsh-TUI v0.22.2" src="https://img.shields.io/badge/based%20on-dsh--TUI%20v0.22.2-4b6fff?style=flat-square&labelColor=263146">
</p>

> **关于本项目**
>
> **dsh-Cli** 是基于 [dsh-TUI](https://github.com/ccch1mneyyy/dsh-TUI)（作者 [chimney (ccch1mneyyy)](https://github.com/ccch1mneyyy)，MIT 许可）的社区修改版，为 DeepSeek Harness（DSH）提供交互式终端界面（TUI）与自动化 CLI，并支持 Claude、Codex 与 ACP 后端；启动命令为 `dsh-cli`，替换上游的 `dsh-tui` / `dst`。
> 原项目代码与文档的版权归原作者所有，本项目保留其原始许可声明；本项目与原作者无官方关联，也不代表原作者背书。
> 第三方代码与素材的许可声明见 [THIRD_PARTY_LICENSES](THIRD_PARTY_LICENSES) 及 `vendor/*/LICENSE`。
> 相对上游的改动见 [CHANGES.md](CHANGES.md)。

## 什么是 dsh-Cli

**dsh-Cli** 是面向 DeepSeek Harness（DSH）与其他编程 Agent 的终端工作台，同时提供交互式 TUI 与无界面 CLI：

- **交互式 TUI**：流式思考与回答、工具卡、分栏 diff、可调宽侧栏、时间轴跳转、鼠标选区，以及 inline / fullscreen 渲染，全部原生运行在终端里。
- **一套界面，多个内核**：可在 DSH、Claude、Codex 与 ACP Agent 间切换，共用同一套会话、模型、审批与投影界面。
- **会话与工作区管理**：恢复、fork、回退、归档、工作区全文搜索，以及只读导入 Claude Code / Codex / OMP / zcode / Grok Build 历史。
- **可扩展**：主题、斜杠命令、状态栏字段、侧栏面板与场景/工作区插件。
- **启动与开屏**：预注册 bundled presets、按需探测内核与多条目宿主缓存带来更快的启动；全屏像素鲸鱼开屏动画由独立子进程以同步差分帧渲染，持续到 DSH 就绪（任意键跳过，`DSH_TUI_NO_SPLASH=1` 关闭）。
- **自动化 CLI 与 OpenFactory**：无界面 `dsh-cli -p "任务"` 执行、JSON 输出、`doctor`、`migrate` 与 `safe` 救援模式；已兼容 DSH `0.4.0-rc.2`，可作为 OpenFactory 自定义 worker；`/factory` 可在当前项目通过终端交接打开 OpenFactory。
- **本地 ADE 面板（M1）**：在 TUI 里运行 `/ade`（或启动时设置 `DSH_TUI_ADE=1` 自动开启）会启动仅监听 `127.0.0.1`、每次启动随机 token 鉴权的浏览器面板；复用当前会话的实时对话流、发送/注入/中断、审批与问卷应答，零额外依赖，默认不暴露到局域网。

## dsh-Cli 与上游 dsh-TUI 的区别

本分支从 dsh-TUI `v0.22.2`（commit `8f7445c0`，MIT）起步，保留上游全部功能与 npm 包名 / profile 兼容，并加入以下改动：

- **身份与入口**：项目与仓库更名为 **dsh-Cli**，补充归属与 fork 声明；命令入口改为 `dsh-cli`（替换上游的 `dsh-tui` / `dst`）。`dsh-cli shim install` 可让裸 `dsh` 默认打开本终端界面，带参数的 `dsh <args>` 仍交给官方 CLI（可随时还原）。
- **启动更快**：DSH 宿主组合期间并行预注册 bundled presets；其它内核改为按需探测；runtime resolution 与宿主定位缓存改为多条目（多 profile、多 PATH 变体均能命中，带 LRU 与针对性失效修复）。
- **干净的开屏动画**：全屏像素鲸鱼与 `DSH CLI` 流光大字由独立子进程渲染，使用 DEC 同步输出与差分重绘避免残影、撕裂和透明格背景泄漏，并持续到 DSH 就绪后才切到 Launchpad；任意键跳过，`DSH_TUI_NO_SPLASH=1` 关闭。
- **OpenFactory 集成**：自动化 CLI 兼容 DSH `0.4.0-rc.2`（`run` 与管理命令）；`/factory` 通过终端交接在当前项目打开 OpenFactory；`dsh-cli` 可配置为 OpenFactory 自定义 worker（`~/.openfactory/workers.json`，builder 与 reviewer 独立权限），见 [自动化 CLI](docs/cli.md#openfactory-worker-集成)。

npm 包名保持与上游兼容，每项改动都会记录在 [CHANGES.md](CHANGES.md)。



## 快速开始

- **从源码安装本 fork**（`main` 最新代码：`dsh-cli`、启动与开屏优化、OpenFactory 集成与 `dsh-cli shim`）——当前 DSH 需 Node `^24.22.3 || >=26.13.1`，pnpm ≥10：

```sh
git clone https://github.com/luomufanye-cloud/dsh-Cli.git
cd dsh-Cli
npm install -g @deepseek-ai/dsh
pnpm install --frozen-lockfile
pnpm build
npm install -g --legacy-peer-deps --ignore-scripts .
dsh-cli shim install   # 可选：让裸 `dsh` 默认打开本终端界面
```

上游 npm 包 `@deepseek-harness-tui/dsh-tui@0.22.2` 仍是基线版本，安装的是 `dsh-tui`，不包含本 fork 的改动。较早打包的发布产物可在 [dsh-Cli Releases](https://github.com/luomufanye-cloud/dsh-Cli/releases) 获取（沿用 `dsh-tui-*` 文件名）。

运行 `dsh-cli shim install` 后，裸 `dsh` 会启动本终端界面，带参数的 `dsh <参数>` 仍交给官方 CLI（如果升级官方 dsh 覆盖了包装器，重新运行一次即可）。`dsh-cli shim status` 查看状态，`dsh-cli shim uninstall` 还原原始命令文件。

从源码构建：见[贡献指南](docs/contributing.md)（`pnpm install --frozen-lockfile && pnpm build`）。

> **升级 DSH `0.4.0-rc.1` 前**，请备份 `<DSH_HOME>/storages/` 下的 `workspace.json` 和 `schedule.json`，共享该目录的进程请一起升级。首次启动会把这两个文件单向升级到 v3，DSH 0.3 无法读取升级后的文件。从 TUI 0.22 起，`/update` 跨过这一版本时会先询问。旧版更新器没有这一步。

DSH 0.4 下，`/preset chat` 支持日常对话、搜索和读取网页，`/preset minimal` 提供持久 Shell 和 `read_image`。两者都支持 `/compact`。恢复或分支 Chat 会话要求当前宿主提供可用的 Chat 预设。

启动后通过 `/auth`、`/provider` 登录账号（或配置 `DEEPSEEK_API_KEY`），有更新时输入 `/update` 一键对齐整套版本。详见 [安装与快速开始](docs/getting-started.md)。

> **Windows 安全提示**：Windows 默认 profile 策略为 `danger-full-access` 且免审批，操作敏感凭证或不可信仓库前请先收紧权限。详见 [权限与安全边界](docs/architecture.md#权限与安全边界)。

## 常见问题（FAQ）

**dsh-Cli 是 DeepSeek 或 dsh-TUI 的官方项目吗？**
不是。它是基于 [dsh-TUI](https://github.com/ccch1mneyyy/dsh-TUI) 的独立社区修改版，采用 MIT 许可；与原作者及 DeepSeek Harness 项目均无官方关联，也不代表其背书。

**dsh-Cli 和 dsh-TUI 有什么区别？**
本分支从上游 `v0.22.2` 基线起步，dsh-Cli 变更了项目与仓库身份、归属声明，将命令入口改为 `dsh-cli`，并增加 `dsh-cli shim` 让裸 `dsh` 可以打开本终端界面，同时加入 fork 专属改进：启动优化（bundled presets 预注册、内核按需探测、多条目 runtime resolution 与宿主定位缓存）、由独立子进程同步差分绘制的无残影开屏动画，以及 OpenFactory 集成（`/factory` 终端交接与 OpenFactory 自定义 worker 配置）。全部改动记录在 [CHANGES.md](CHANGES.md)，详见 [dsh-cli 与上游 dsh-TUI 的区别](#dsh-cli-与上游-dsh-tui-的区别)。

**支持哪些后端？**
主后端为 DeepSeek Harness（DSH）；同时支持 Claude、Codex 与 ACP Agent（`acp-agy`、`acp-opencode`、`acp-gemini`、`acp-qwen`、`acp-pi`）。

**启动命令是什么？**
`dsh-cli`，替换上游的 `dsh-tui` / `dst`。npm 包名与 profile 名保持与上游兼容，以保持整套 profile 操作可用。

**怎么安装 dsh-Cli？**
从本仓库 [Releases](https://github.com/luomufanye-cloud/dsh-Cli/releases) 下载构建产物，或[从源码构建](docs/contributing.md)。`npm install -g @deepseek-harness-tui/dsh-tui` 目前安装的是上游包（同为 `v0.22.2` 基线），因为本 fork 尚未发布到 npm。

<br>

<h3 align="center">分屏工作台、分栏 Diff 与 Agent Teams</h3>

<p align="center">流式思考、双栏代码对比、<code>Ctrl+B</code> 可调宽侧栏（9 个内置面板，开启 DSH timeline 插件后另有任务时间线）、时间轴跳转、分段上下文条与实时 TPS 仪表，全部原生渲染在终端里。</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/readme/f-workspace-zh-dark.webp">
    <img src="docs/assets/readme/f-workspace-zh-light.webp" alt="dsh-TUI 实机渲染分屏工作台：像素鲸鱼、流式思考、分栏 Diff、Agent Team 侧栏与状态栏" width="100%">
  </picture>
</p>

<br>

<h3 align="center">一套终端界面，连接多种编程内核</h3>

<p align="center"><code>/kernel</code> 随时切换 <strong>DSH</strong>、<strong>Claude</strong> 与 <strong>Codex</strong>，自带专属品牌主题与像素陪伴；<code>dsh-cli migrate</code> 只读无损导入多代理历史会话。</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/readme/f-kernels-zh-dark.webp">
    <img src="docs/assets/readme/f-kernels-zh-light.webp" alt="dsh-TUI 三大内核实机渲染：DeepSeek 雾蓝、Claude 陶土橙、Codex 薰衣草紫与启动落地页" width="100%">
  </picture>
</p>

ACP agent 也共用这套界面：`acp-agy`、`acp-opencode`、`acp-gemini`、`acp-qwen`、`acp-pi`。先安装对应 CLI，再通过 `/kernel` 或 `dsh-cli --backend <id>` 选择；具体功能取决于 agent 声明的能力，Pi 使用社区 `pi-acp` 桥接。见 [ACP 架构与限制](docs/agent-backend-design.md#acp)。

agy 已打开会话中的 `/login` 可列出声明的登录方法，并通过主机凭据库保存 Gemini Key。无界面主机可用 `openAgyAuthentication` 在打开聊天会话前认证。首次 TUI 启动登录、Google 登录链接传往远程设备仍有边界，见 [Antigravity 登录](docs/agent-backend-design.md#antigravity-登录与主机入口)。

<br>

<h3 align="center">两族六套主题：雾蓝与樱</h3>

<p align="center"><code>/theme</code> 打开带实时预览的选择器。两族各有浅色、深色和 16 色 ANSI 回退，<code>auto</code> 跟随终端背景；在 <code>~/.dsh-tui/themes/</code> 放 JSON 文件即可自定义。</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/readme/f-themes-zh-dark.webp">
    <img src="docs/assets/readme/f-themes-zh-light.webp" alt="dsh-TUI 樱族主题示意：后面是 pink-day，前面是 pink-night" width="100%">
  </picture>
</p>

<p align="center">
  <sub>详见：<a href="docs/claude-backend.md">Claude 后端</a> · <a href="docs/codex-backend.md">Codex 原生后端</a> · <a href="docs/migrate.md">会话迁移</a> · <a href="docs/agent-teams-design.md">Agent Teams</a> · <a href="docs/themes.md">主题系统</a></sub>
</p>

<br>

## 常用入口

| 入口 | 作用 |
| --- | --- |
| `dsh-cli` · `dsh-cli -p "任务"` | 启动 TUI · 无界面自动化 CLI（[自动化 CLI](docs/cli.md)） |
| `dsh-cli shim install` · `uninstall` · `status` | 让裸 `dsh` 启动本界面；带参数的 `dsh` 仍交给官方 CLI（可还原） |
| `dsh-cli 路径1 路径2 ...` | 以多个目录打开工作区（DSH 0.4+；同步该工作区的目录列表） |
| `dsh-cli update` · `doctor` · `safe` | 一键对齐版本 · 环境体检 · 只读诊断与救援 profile |
| `dsh-cli migrate [agent]` | 只读导入 Claude Code / Codex / OMP / zcode / Grok Build 对话 |
| `/model` `/kernel` `/resume` `/team` `/settings` | 模型与推理强度 · 切内核 · 统一会话管理（DSH 0.4+ 工作区内全文搜索）· Agent Teams · 设置 |
| `/factory [参数...]` | 通过终端交接在当前项目打开 [OpenFactory](https://github.com/AgentlyLabs/OpenFactory)；OpenFactory worker 配置见 [自动化 CLI](docs/cli.md#openfactory-worker-集成) |
| `/ade` · `/ade start` · `/ade stop` · `/ade status` | 当前会话的本机浏览器面板（轻量 ADE：查看对话、发送/注入/中断、审批与问卷应答） |
| `Ctrl+B` · `Ctrl+O` · `Ctrl+R` · `Esc×2` · `?` | 侧栏面板 · 展开详情 · 项目历史搜索 · 时间回溯 · 全部快捷键 |

在 DSH 0.4+ 宿主上，会话管理界面的输入框还会搜索当前已选工作区里的历史会话正文（标题、提问、回复、思考、工具调用与结果），并在行内高亮命中片段，首次建索引时会自动退避续查刷新；搜索严格限定在该工作区内，旧宿主与其他后端保持本地元数据筛选。

在 DSH 0.4+ 上，`/settings` 还提供独立的**辅助模型**页：统一管理宿主共享辅助模型、活跃任务槽（会话标题、时间线报告、翻译、自动审查及插件槽）与 TUI 会话回顾（Recap）的独立模型和推理强度。切换模型会在同一次保存中原子清空不兼容的推理强度，Recap 独立路由不会继承主会话的采样参数。DSH ≤0.3.0 仍可为 Recap 指定模型（隐藏 `auxiliary` 与宿主槽）；Claude / Codex 等非 DSH 后端不挂载该页、忽略其中的 DSH 路由。详见[配置参考](docs/configuration.md#辅助模型与会话回顾dsh-04)。

在 DSH 0.4+ 上，工作区持有一组有序目录（首项是主目录）。`dsh-cli 路径1 路径2 ...` 会把 `路径1` 作为主目录，并将工作区目录同步为恰好该列表（只传一个目录或不传目录则保留已有附加目录）；附加目录从会话首轮起即可用。目录参数必须是已存在目录：绝对路径、以 `~/`、`./`、`../` 开头或包含 `/` 或 `\` 且不含空白的参数按显式路径校验，不存在或不是目录会在启动前报错；其他不是已存在目录的参数（包括含空白的提示词句，如 `"fix src/index.ts"`）开始作为提示词，`--` 之后的全部内容作为字面提示词。可在会话管理界面的「管理目录」弹层或 `/workspace dirs` / `add-dir` / `remove-dir` 中管理；`/resume` 会把主目录相同的登记合并为一行，同时仍按会话自身的 `cwd` 保证每个会话只出现一次（若历史会话自身 `cwd` 恰为附加目录，它只在对应「仅历史」行出现一次，不会并入或重复到主工作区行）。旧宿主与非 DSH 后端仍让 `路径1` 作为工作目录生效，仅对忽略的附加目录给出提示，不阻塞启动。

在 DSH 0.4+ 上，`/team on` / `/team off` 还会在宿主提供 `agent-team` 设置命名空间时同步保存 `agent-team.defaultEnabled`，新根会话会沿用该选择；报告会注明「新会话将沿用此状态」，保存失败只记警告且不影响当前会话已生效的切换，旧宿主保持原有会话级文案。后台任务卡、`/jobs` 面板、状态栏悬停摘要与 `jobs-toast-*` 通知优先显示任务的人类可读 `description`，原始命令退到展开详情或次行（描述缺失或空白时回退 `label`）；前台 `attached` 任务在转入后台前不出现在名册与转录卡中。永久会话删除在 0.4+ 接入 `workspaceRegistry.deleteSession`（级联删除子代理/side 会话，经 `workspace/session-stop` 停止并释放运行中的句柄，同时清理每个被删会话的本地缓存、MRU 与 resume 目标），0.3 及更旧宿主继续回退本地日志删除。0.4+ 上普通取消仅在正在中断运行中回合且确有排队消息时经形状探测的 `Agent.wake()` 保持排队消息继续进入下一回合，`Esc` 仍会把队列停靠到停机 dock，外部 `keepInbox` 取消保持停放直到显式唤醒。

完整命令、Mermaid / LaTeX / Kitty 与 Sixel 图像渲染（无图形协议时对话缩略图自动回退为彩色半块字符）、通知与鼠标交互见 [交互与命令](docs/interaction.md) · [使用说明](docs/user-guide.md)。

## 插件生态

在 TUI 内直接安装与管理扩展（社区目录 [dsh-tui-ecosystem](https://github.com/dsh-tui-ecosystem)，开发见 [插件速览](docs/plugins.md) 与 [准入与开发指南](tui-profile/docs/plugin-admission-and-development.md)）：

```sh
/plugin install /path/to/repo
/plugin install https://github.com/exam/ple.git
/plugin install @scope/package@1.2.3
```

## 文档导航

| 主题 | 文档 |
| --- | --- |
| 上手与环境 | [安装与快速开始](docs/getting-started.md) · [VS Code](docs/vscode.md) · [会话迁移](docs/migrate.md) |
| 使用与定制 | [使用说明](docs/user-guide.md) · [交互与命令](docs/interaction.md) · [配置参考](docs/configuration.md) · [主题系统](docs/themes.md) |
| 多内核与 CLI | [Claude 后端](docs/claude-backend.md) · [Codex 后端](docs/codex-backend.md) · [自动化 CLI](docs/cli.md) |
| 架构与参与 | [架构与限制](docs/architecture.md) · [贡献指南](docs/contributing.md) · [路线图](docs/roadmap.md) · [全量文档索引](docs/README.md) |

## 上游收录

以下收录与荣誉属于上游 **dsh-TUI** 项目：**DeepSeek Harness 官方负责人**推荐的首个社区插件，获官方公众号推文收录、入选 [dshfind](https://dshfind.com/ccch1mneyyy/dsh-TUI) 插件目录，并登上 [GitHub Trending](https://trendshift.io/repositories/146168) 日榜 #7（TypeScript）。这些不构成对本修改版 dsh-Cli 的背书。

<div align="center">
  <table>
    <tr>
      <td align="center" valign="middle" width="50%">
        <img src="screenshots/wechat-official.png" alt="DeepSeek Harness 官方公众号推文收录 dsh-TUI" width="440">
      </td>
      <td align="center" valign="middle" width="50%">
        <a href="https://dshfind.com/ccch1mneyyy/dsh-TUI"><img src="https://dshfind.com/api/card/ccch1mneyyy/dsh-TUI?lang=zh" alt="dsh-TUI on dshfind" width="380"></a>
        <br><br>
        <a href="https://trendshift.io/repositories/146168" title="GitHub Trending 日榜 #7 · TypeScript"><img alt="Trendshift" src="https://trendshift.io/api/badge/trendshift/repositories/146168/daily?language=TypeScript"></a>
      </td>
    </tr>
  </table>
</div>

## 社区与致谢

- 欢迎加入生态组织 [dsh-tui-ecosystem](https://github.com/dsh-tui-ecosystem) 与交流群（参与前请阅 [行为准则](CODE_OF_CONDUCT.md)）；周边项目见 [友情链接](docs/links.md)。
- 像素鲸鱼 22 帧手绘原图与闲置动画移植自 [@lhh010](https://github.com/lhh010) 的 **[dsh-ui-whale](https://github.com/lhh010/dsh-ui-whale)**（BSD-3-Clause），感谢作者与灵感 🐋💜

| 微信交流 4 群（7 天更新，失效请走 QQ 群） | QQ 交流群（572549239） |
| :---: | :---: |
| <img src="screenshots/wechat-group.jpg" alt="dsh-TUI 社区交流 4 群微信群二维码" width="170"> | <img src="screenshots/qq-group.png" alt="dsh-TUI 社区交流群 QQ 群二维码" width="170"> |

## 维护团队与贡献者

<table>
  <tbody>
    <tr>
      <td align="center" width="150"><a href="https://github.com/ccch1mneyyy"><img src="https://github.com/ccch1mneyyy.png?size=160" width="84" height="84" alt="ccch1mneyyy"></a><br><a href="https://github.com/ccch1mneyyy"><b>ccch1mneyyy</b></a><br><sub>核心开发与维护</sub></td>
      <td align="center" width="150"><a href="https://github.com/CikeSeven"><img src="https://github.com/CikeSeven.png?size=160" width="84" height="84" alt="CikeSeven"></a><br><a href="https://github.com/CikeSeven"><b>CikeSeven / 柒月</b></a><br><sub>性能与稳定性</sub></td>
      <td align="center" width="150"><a href="https://github.com/T-Auto"><img src="https://github.com/T-Auto.png?size=160" width="84" height="84" alt="T-Auto"></a><br><a href="https://github.com/T-Auto"><b>T-Auto / 风雪</b></a><br><sub>架构与生态适配</sub></td>
      <td align="center" width="150"><a href="https://github.com/AdamPlatin123"><img src="https://github.com/AdamPlatin123.png?size=160" width="84" height="84" alt="AdamPlatin123"></a><br><a href="https://github.com/AdamPlatin123"><b>AdamPlatin123</b></a><br><sub>安全与交互体验</sub></td>
      <td align="center" width="150"><a href="https://github.com/Nagi-ovo"><img src="https://github.com/Nagi-ovo.png?size=160" width="84" height="84" alt="Nagi-ovo"></a><br><a href="https://github.com/Nagi-ovo"><b>Nagi-ovo</b></a><br><sub>测试基建与终端渲染</sub></td>
    </tr>
  </tbody>
</table>

<sub>※ 排名不分先后</sub>

[![Contributors](https://contrib.rocks/image?repo=ccch1mneyyy/dsh-TUI)](https://github.com/ccch1mneyyy/dsh-TUI)

<!-- star-history:start -->
[![Star History](https://raw.githubusercontent.com/ccch1mneyyy/dsh-TUI/bot-star-history/assets/star-history/star-history.png)](https://star-history.com/#ccch1mneyyy/dsh-TUI&Date)
<!-- star-history:end -->

## License

[MIT](LICENSE)
