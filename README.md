<h1 align="center">dsh-Cli — Terminal TUI & CLI for DeepSeek Harness</h1>

<p align="center">
  <strong>English</strong> · <a href="README_ZH.md">简体中文</a> · <a href="docs/README.md">Docs</a> · <a href="https://github.com/luomufanye-cloud/dsh-Cli/releases">Releases</a> · <a href="https://github.com/luomufanye-cloud/dsh-Cli/issues">Issues</a>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/readme/hero-en-dark.webp">
    <img src="docs/assets/readme/hero-en-light.webp" alt="dsh-Cli (community fork of dsh-TUI): terminal TUI and CLI for DeepSeek Harness" width="100%">
  </picture>
</p>

<p align="center">
  <a href="https://github.com/luomufanye-cloud/dsh-Cli/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/luomufanye-cloud/dsh-Cli/actions/workflows/ci.yml/badge.svg"></a>
  <a href="LICENSE"><img alt="MIT License" src="https://img.shields.io/badge/license-MIT-4b6fff?style=flat-square&labelColor=263146"></a>
  <a href="https://github.com/luomufanye-cloud/dsh-Cli/stargazers"><img alt="GitHub stars" src="https://img.shields.io/github/stars/luomufanye-cloud/dsh-Cli?style=flat-square&color=4b6fff&labelColor=263146"></a>
  <img alt="Based on dsh-TUI v0.22.2" src="https://img.shields.io/badge/based%20on-dsh--TUI%20v0.22.2-4b6fff?style=flat-square&labelColor=263146">
</p>

> **About this project**
>
> **dsh-Cli** is a community fork of [dsh-TUI](https://github.com/ccch1mneyyy/dsh-TUI) by [chimney (ccch1mneyyy)](https://github.com/ccch1mneyyy), licensed under MIT. It provides an interactive terminal UI (TUI) and automation CLI for DeepSeek Harness (dsh), with Claude, Codex and ACP backends; the launch command is `dsh-cli`, replacing upstream's `dsh-tui` / `dst`.
> Copyright of the original code and docs remains with the original author; the original license notices are kept intact.
> This project is not affiliated with, nor endorsed by, the original author.
> Third-party code and asset licenses are listed in [THIRD_PARTY_LICENSES](THIRD_PARTY_LICENSES) and `vendor/*/LICENSE`.
> See [CHANGES.md](CHANGES.md) for the modifications relative to upstream.

## What is dsh-Cli

**dsh-Cli** is a terminal workbench for DeepSeek Harness (DSH) and other coding agents, shipped as an interactive TUI and a headless CLI:

- **Interactive TUI**: streaming thinking and responses, tool cards, split-pane diffs, resizable side panels, timeline jumps, mouse selection, and inline/fullscreen rendering — all native in the terminal.
- **One interface, multiple kernels**: switch between DSH, Claude, Codex and ACP agents, sharing the same session, model, approval and projection UI.
- **Session and workspace management**: resume, fork, rewind, archive, workspace full-text search, and read-only migration of Claude Code / Codex / OMP / zcode / Grok Build histories.
- **Extensible**: themes, slash commands, status-bar fields, side panels, and scenario/workspace plugins.
- **Startup & boot splash**: faster startup with pre-registered bundled presets, on-demand kernel probing and multi-entry host caches; a full-screen pixel-whale boot splash rendered by a dedicated process with synchronized differential frames until DSH is ready (any key skips, `DSH_TUI_NO_SPLASH=1` disables).
- **Automation CLI & OpenFactory**: headless `dsh-cli -p "task"` runs, JSON output, `doctor`, `migrate`, and `safe` rescue mode; DSH `0.4.0-rc.2` is validated and `dsh-cli` can act as an OpenFactory custom worker. `/factory` opens OpenFactory for the current project via terminal handoff.
- **Local ADE panel (M1)**: `/ade` in the TUI (or `DSH_TUI_ADE=1` at launch) starts an opt-in browser panel bound to `127.0.0.1` with a per-start token; it reuses the live channel for transcript streaming, sending/steering/stopping, approvals and questionnaires, with no extra dependencies and no LAN exposure by default.

## dsh-Cli vs upstream dsh-TUI

This fork starts from dsh-TUI `v0.22.2` (commit `8f7445c0`, MIT), keeps upstream's features and npm package / profile compatibility, and adds:

- **Identity & entry**: renamed to **dsh-Cli** with fork attribution and notices; command entry is `dsh-cli` (replacing upstream's `dsh-tui` / `dst`). `dsh-cli shim install` makes bare `dsh` open this TUI while `dsh <args>` still runs the official CLI (reversible).
- **Faster startup**: bundled presets pre-register while the DSH host composes; optional kernels probe on demand; runtime-resolution and host-lookup caches keep multiple entries so alternating profiles and PATH variants hit (LRU + targeted invalidation).
- **Clean boot splash**: full-screen pixel whale and shimmering `DSH CLI` wordmark rendered by a dedicated child process with synchronized output and differential repainting (no ghosting or tearing), staying on screen until DSH is ready; any key skips, `DSH_TUI_NO_SPLASH=1` disables.
- **OpenFactory integration**: the automation CLI validates DSH `0.4.0-rc.2` (`run` and management commands); `/factory` opens OpenFactory for the current project via terminal handoff; `dsh-cli` works as an OpenFactory custom worker configured in `~/.openfactory/workers.json` (separate permissions for builder and reviewer), see [Automation CLI](docs/cli.en.md#openfactory-worker-integration).

The npm package name stays compatible with upstream, and every modification is recorded in [CHANGES.md](CHANGES.md).



## Quick Start

- **Install this fork from source** (latest code on `main`: `dsh-cli`, startup/splash optimizations, OpenFactory integration and `dsh-cli shim`) — Node `^24.22.3 || >=26.13.1` for current DSH, pnpm ≥10:

```sh
git clone https://github.com/luomufanye-cloud/dsh-Cli.git
cd dsh-Cli
npm install -g @deepseek-ai/dsh
pnpm install --frozen-lockfile
pnpm build
npm install -g --legacy-peer-deps --ignore-scripts .
dsh-cli shim install   # optional: make bare `dsh` open this terminal UI
```

The upstream npm package `@deepseek-harness-tui/dsh-tui@0.22.2` is still the baseline and installs `dsh-tui` without this fork's changes. Release builds from earlier packaging are available on [dsh-Cli Releases](https://github.com/luomufanye-cloud/dsh-Cli/releases) (`dsh-tui-*` names).

To make bare `dsh` launch this terminal UI while keeping `dsh <args>` for the official CLI, run `dsh-cli shim install` (re-run it if upgrading official dsh overwrote the wrapper). `dsh-cli shim status` checks the wrapper, and `dsh-cli shim uninstall` restores the original command files.

Building from source: see [Contributing](docs/contributing.md) (`pnpm install --frozen-lockfile && pnpm build`).

> **Before upgrading to DSH `0.4.0-rc.1`**, back up `<DSH_HOME>/storages/workspace.json` and `schedule.json` and upgrade all processes sharing that directory together. The first launch migrates both files to v3. DSH 0.3 cannot read them after migration. Starting with TUI 0.22, `/update` asks before upgrading the engine across this boundary. Older updaters cannot show this prompt.

On DSH 0.4, use `/preset chat` for conversation with web search and page fetching, or `/preset minimal` for a persistent shell and `read_image`. Both support `/compact`. Resuming or branching a Chat session requires a working Chat preset on the receiving host.

Sign in via `/auth` or `/provider` (or set `DEEPSEEK_API_KEY`), and run `/update` anytime for a one-shot aligned upgrade. Full setup and troubleshooting: [Getting started](docs/getting-started.en.md).

> **Windows security note**: the default Windows profile runs with `danger-full-access` and `never` approval. Tighten it before launching near sensitive credentials or untrusted repos — see [Permissions and security boundary](docs/architecture.en.md#permissions-and-security-boundary).

## FAQ

**Is dsh-Cli an official DeepSeek or dsh-TUI project?**
No. It is an independent community fork of [dsh-TUI](https://github.com/ccch1mneyyy/dsh-TUI), distributed under MIT. It is not affiliated with or endorsed by the original author or the DeepSeek Harness project.

**What is the difference between dsh-Cli and dsh-TUI?**
Starting from the `v0.22.2` upstream baseline, dsh-Cli changes the repository/project identity and attribution, renames the command to `dsh-cli`, adds `dsh-cli shim` so bare `dsh` can open this terminal UI, and layers fork-specific improvements on top: startup optimizations (bundled preset pre-registration, on-demand kernel probing, multi-entry runtime-resolution and host-lookup caches), a dedicated-process boot splash with synchronized differential frames and no ghosting, and OpenFactory integration (`/factory` terminal handoff plus an OpenFactory custom-worker configuration). All changes are tracked in [CHANGES.md](CHANGES.md) — see [dsh-Cli vs upstream dsh-TUI](#dsh-cli-vs-upstream-dsh-tui).

**Which backends does dsh-Cli support?**
DeepSeek Harness (DSH) is the primary backend. Claude, Codex and ACP agents (`acp-agy`, `acp-opencode`, `acp-gemini`, `acp-qwen`, `acp-pi`) are also supported through the shared interface.

**What is the launch command?**
`dsh-cli`, which replaces upstream's `dsh-tui` / `dst`. The npm package name and profile name stay compatible with upstream so whole-profile operations keep working.

**How do I install dsh-Cli?**
Download a build from this repository's [Releases](https://github.com/luomufanye-cloud/dsh-Cli/releases) or [build from source](docs/contributing.md). `npm install -g @deepseek-harness-tui/dsh-tui` currently installs the upstream package (same `v0.22.2` baseline), because this fork does not publish to npm yet.

<br>

<h3 align="center">Split Workspace, Side-by-Side Diffs &amp; Agent Teams</h3>

<p align="center">Streaming thinking, split diff cards, a resizable <code>Ctrl+B</code> side panel (9 built-in panels, plus a task timeline with the DSH timeline plugin), clickable timeline rail, segmented context bar, and live TPS gauge — rendered natively in your terminal.</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/readme/f-workspace-en-dark.webp">
    <img src="docs/assets/readme/f-workspace-en-light.webp" alt="Real dsh-TUI split workspace render: pixel whale header, streaming thinking, split diff card, Agent Team side panel, and status bar" width="100%">
  </picture>
</p>

<br>

<h3 align="center">One Terminal UI, Multiple Coding Kernels</h3>

<p align="center">Switch seamlessly between <strong>DSH</strong>, <strong>Claude</strong>, and <strong>Codex</strong> via <code>/kernel</code> with native brand themes &amp; companions; import existing histories read-only with <code>dsh-cli migrate</code>.</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/readme/f-kernels-en-dark.webp">
    <img src="docs/assets/readme/f-kernels-en-light.webp" alt="Real dsh-TUI renders across three kernels: DeepSeek Mist Blue, Claude Terracotta, Codex Lavender, and Launchpad" width="100%">
  </picture>
</p>

ACP agents also use the shared UI: `acp-agy`, `acp-opencode`, `acp-gemini`, `acp-qwen`, and `acp-pi`. Install the corresponding CLI first, then choose it with `/kernel` or `dsh-cli --backend <id>`. Available features depend on the agent's advertised capabilities; Pi uses the community `pi-acp` bridge. See [ACP architecture and limits](docs/agent-backend-design.en.md).

For agy, an open session's `/login` offers advertised methods and saves Gemini keys through the host credential store. Headless hosts can authenticate before opening a conversation with `openAgyAuthentication`. First-start TUI login and delivery of Google sign-in links to remote devices still have the limits described in [Antigravity login](docs/agent-backend-design.en.md#antigravity-login-and-the-host-entry).

<br>

<h3 align="center">Two Theme Families: Mist Blue &amp; Sakura Pink</h3>

<p align="center"><code>/theme</code> opens a picker with a live preview. Each family ships a light, a dark, and a 16-color ANSI theme; <code>auto</code> follows your terminal background, and JSON files under <code>~/.dsh-tui/themes/</code> add your own.</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/readme/f-themes-en-dark.webp">
    <img src="docs/assets/readme/f-themes-en-light.webp" alt="The dsh-TUI Sakura Pink family, illustrated: pink-day behind, pink-night in front" width="100%">
  </picture>
</p>

<p align="center">
  <sub>Guides: <a href="docs/claude-backend.en.md">Claude backend</a> · <a href="docs/codex-backend.en.md">Codex backend</a> · <a href="docs/migrate.en.md">Session migration</a> · <a href="docs/agent-teams-design.md">Agent Teams</a> · <a href="docs/themes.en.md">Themes</a></sub>
</p>

<br>

## Quick Reference

| Entry | Purpose |
| --- | --- |
| `dsh-cli` · `dsh-cli -p "task"` | Launch TUI · headless automation CLI ([Automation CLI](docs/cli.en.md)) |
| `dsh-cli shim install` · `uninstall` · `status` | Make bare `dsh` open this TUI; `dsh <args>` still passes to the official CLI (reversible) |
| `dsh-cli path1 path2 ...` | Open a workspace with additional folders (DSH 0.4+; syncs the workspace folder list) |
| `dsh-cli update` · `doctor` · `safe` | One-shot aligned upgrade · pre-flight checks · diagnostics & rescue |
| `dsh-cli migrate [agent]` | Read-only import from Claude Code, Codex, OMP, zcode, or Grok Build |
| `/model` `/kernel` `/resume` `/team` `/settings` | Model & effort · switch kernel · session manager (workspace full-text search on DSH 0.4+) · Agent Teams · settings |
| `/factory [args...]` | Open [OpenFactory](https://github.com/AgentlyLabs/OpenFactory) for this project via terminal handoff; see [OpenFactory worker integration](docs/cli.en.md#openfactory-worker-integration) |
| `/ade` · `/ade start` · `/ade stop` · `/ade status` | Local browser panel for the current session (lightweight ADE: transcript, input/steer/stop, approvals and questionnaires) |
| `Ctrl+B` · `Ctrl+O` · `Ctrl+R` · `Esc×2` · `?` | Side panel · toggle details · project history search · rewind · all shortcuts |

On DSH 0.4+ hosts, the session manager's filter also searches the selected workspace's stored conversation content (title, prompts, replies, thinking, tool calls/results) and highlights matches inline, with bounded backoff refresh while the first index builds; search stays inside that workspace, and legacy hosts or other backends keep the local metadata filter.

On DSH 0.4+, `/settings` also provides a dedicated **Auxiliary models** page for the host's shared auxiliary model, active task slots (session titles, timeline reports, translation, auto review, and plugin slots) and the TUI's own **session recap** model and reasoning effort. Model changes atomically clear an incompatible effort, and an independent recap route never inherits the main session's sampling controls. DSH ≤0.3.0 still lets you pick a recap model (with `auxiliary` and host slots hidden); Claude / Codex and other non-DSH backends do not mount the page and ignore its DSH routes. See [Configuration](docs/configuration.en.md#auxiliary-models-and-session-recap-dsh-04).

On DSH 0.4+, workspaces carry an ordered folder list whose first entry is the main folder. `dsh-cli path1 path2 ...` makes `path1` the main folder and syncs the workspace to exactly that list (a single folder or no folder keeps stored additional folders); extra folders are available to sessions from their first turn. Folder arguments must be existing directories: tokens that are absolute, start with `~/`, `./`, or `../`, or contain `/` or `\` without whitespace are treated as explicit paths and missing/non-directory ones are rejected before launch; any other token that is not an existing directory — including a prompt phrase containing whitespace such as `"fix src/index.ts"` — starts the prompt, and everything after `--` is literal prompt text. Manage folders from the session manager's **Manage folders** editor or with `/workspace dirs` / `add-dir` / `remove-dir`; `/resume` merges registrations sharing a main folder and still lists each session once under its own `cwd` (a session whose own `cwd` is an additional folder appears only in its `History only` row, never duplicated under the main workspace). Legacy hosts and non-DSH backends keep `path1` as the working folder and report ignored extras without blocking launch.

On DSH 0.4+, `/team on` / `/team off` also saves `agent-team.defaultEnabled` when the host exposes that settings namespace, so new root sessions inherit the choice; the report notes that new sessions will inherit this state, and a failed default save only warns while the current session's switch stays in effect. Older hosts keep the original per-session report. Background-job cards, the `/jobs` panel, the status-line hover summary and `jobs-toast-*` notifications prefer a job's human-readable `description` when present, moving the raw command to the expanded detail or secondary line (blank or missing descriptions fall back to the label); foreground `attached` jobs stay out of the roster and transcript cards until promoted. Permanent session deletion uses `workspaceRegistry.deleteSession` on 0.4+ (cascading subagent/side sessions, releasing stopped live handles via `workspace/session-stop`, and clearing local cache/MRU/resume markers for every deleted id), falling back to the local log delete on 0.3 and older. On 0.4+, plain turn cancellation keeps queued input flowing to the next turn via the shape-probed `Agent.wake()` (called only when a running turn with queued work was interrupted), while `Esc` still parks it in the stop dock and external `keepInbox` cancels stay parked until explicitly resumed.

Full commands, Mermaid / LaTeX / Kitty & Sixel images (with colored half-block transcript thumbnails when graphics are unavailable), notifications, and mouse controls: [Interaction and commands](docs/interaction.en.md) · [User guide](docs/user-guide.en.md).

## Plugin Ecosystem

Install and manage extensions directly inside the TUI (community directory at [dsh-tui-ecosystem](https://github.com/dsh-tui-ecosystem); guides at [Plugin overview](docs/plugins.en.md) and [Admission & development](tui-profile/docs/plugin-admission-and-development.md)):

```sh
/plugin install /path/to/repo
/plugin install https://github.com/exam/ple.git
/plugin install @scope/package@1.2.3
```

## Documentation

| Topic | Guides |
| --- | --- |
| Get started | [Getting started](docs/getting-started.en.md) · [VS Code](docs/vscode.en.md) · [Session migration](docs/migrate.en.md) |
| Use & customize | [User guide](docs/user-guide.en.md) · [Keys and commands](docs/interaction.en.md) · [Configuration](docs/configuration.en.md) · [Themes](docs/themes.en.md) |
| Backends & CLI | [Claude backend](docs/claude-backend.en.md) · [Codex backend](docs/codex-backend.en.md) · [Automation CLI](docs/cli.en.md) |
| Internals & contribute | [Architecture](docs/architecture.en.md) · [Contributing](docs/contributing.en.md) · [Roadmap](docs/roadmap.en.md) · [All docs (bilingual)](docs/README.md) |

## Upstream Recognition

The following recognition belongs to the upstream **dsh-TUI** project: first community plugin recommended by the **official lead of DeepSeek Harness**, featured on the **official WeChat account**, listed on [dshfind](https://dshfind.com/en/plugins/ccch1mneyyy/dsh-TUI), and ranked **#7 on [GitHub Trending](https://trendshift.io/repositories/146168) daily** (TypeScript). It does not imply endorsement of this fork, dsh-Cli.

<div align="center">
  <table>
    <tr>
      <td align="center" valign="middle" width="50%">
        <img src="screenshots/wechat-official.png" alt="dsh-TUI featured by the DeepSeek Harness official WeChat account" width="440">
      </td>
      <td align="center" valign="middle" width="50%">
        <a href="https://dshfind.com/en/plugins/ccch1mneyyy/dsh-TUI"><img src="https://dshfind.com/api/card/ccch1mneyyy/dsh-TUI?lang=en" alt="dsh-TUI on dshfind" width="380"></a>
        <br><br>
        <a href="https://trendshift.io/repositories/146168" title="GitHub Trending Daily #7 · TypeScript"><img alt="Trendshift" src="https://trendshift.io/api/badge/trendshift/repositories/146168/daily?language=TypeScript"></a>
      </td>
    </tr>
  </table>
</div>

## Community & Acknowledgments

- Join [dsh-tui-ecosystem](https://github.com/dsh-tui-ecosystem) and our Chinese-language chat groups (please read the [Code of Conduct](CODE_OF_CONDUCT.en.md)); companion projects live on [Friends' Links](docs/links.md).
- The pixel whale's 22 hand-drawn frames and idle behaviors are ported from **[dsh-ui-whale](https://github.com/lhh010/dsh-ui-whale)** by [@lhh010](https://github.com/lhh010) (BSD-3-Clause). Thank you for the art and inspiration 🐋💜

| WeChat group 4 (refreshes every ~7 days) | QQ group (572549239) |
| :---: | :---: |
| <img src="screenshots/wechat-group.jpg" alt="dsh-TUI community WeChat group 4 QR code" width="170"> | <img src="screenshots/qq-group.png" alt="dsh-TUI community QQ group QR code" width="170"> |

## Maintainers & Contributors

<table>
  <tbody>
    <tr>
      <td align="center" width="150"><a href="https://github.com/ccch1mneyyy"><img src="https://github.com/ccch1mneyyy.png?size=160" width="84" height="84" alt="ccch1mneyyy"></a><br><a href="https://github.com/ccch1mneyyy"><b>ccch1mneyyy</b></a><br><sub>Core development &amp; maintenance</sub></td>
      <td align="center" width="150"><a href="https://github.com/CikeSeven"><img src="https://github.com/CikeSeven.png?size=160" width="84" height="84" alt="CikeSeven"></a><br><a href="https://github.com/CikeSeven"><b>CikeSeven</b></a><br><sub>Performance &amp; stability</sub></td>
      <td align="center" width="150"><a href="https://github.com/T-Auto"><img src="https://github.com/T-Auto.png?size=160" width="84" height="84" alt="T-Auto"></a><br><a href="https://github.com/T-Auto"><b>T-Auto</b></a><br><sub>Architecture &amp; ecosystem adaptation</sub></td>
      <td align="center" width="150"><a href="https://github.com/AdamPlatin123"><img src="https://github.com/AdamPlatin123.png?size=160" width="84" height="84" alt="AdamPlatin123"></a><br><a href="https://github.com/AdamPlatin123"><b>AdamPlatin123</b></a><br><sub>Security &amp; interaction</sub></td>
      <td align="center" width="150"><a href="https://github.com/Nagi-ovo"><img src="https://github.com/Nagi-ovo.png?size=160" width="84" height="84" alt="Nagi-ovo"></a><br><a href="https://github.com/Nagi-ovo"><b>Nagi-ovo</b></a><br><sub>Test infrastructure &amp; terminal rendering</sub></td>
    </tr>
  </tbody>
</table>

<sub>※ In no particular order</sub>

[![Contributors](https://contrib.rocks/image?repo=ccch1mneyyy/dsh-TUI)](https://github.com/ccch1mneyyy/dsh-TUI)

<!-- star-history:start -->
[![Star History](https://raw.githubusercontent.com/ccch1mneyyy/dsh-TUI/bot-star-history/assets/star-history/star-history.png)](https://star-history.com/#ccch1mneyyy/dsh-TUI&Date)
<!-- star-history:end -->

## License

[MIT](LICENSE)
