/**
 * Static assets of the local ADE panel (served from memory by panel-server.ts).
 * No build step copies asset files into lib/types/, so the page lives as
 * string constants. The browser bundle is dependency-free and renders all
 * channel/question/approval data with textContent — never innerHTML.
 */

export const PANEL_HTML = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="color-scheme" content="dark light">
<meta name="referrer" content="no-referrer">
<title>dsh-Cli · ADE</title>
<link rel="stylesheet" href="/style.css">
<script src="/app.js" defer></script>
</head>
<body>
<div id="fatal" class="fatal" hidden>
  <div class="fatal-card">
    <div class="fatal-title" id="fatal-title"></div>
    <div class="fatal-text" id="fatal-text"></div>
  </div>
</div>
<div id="app" class="app">
  <header class="topbar">
    <div class="brand">
      <span id="status-dot" class="dot idle" aria-hidden="true"></span>
      <span class="brand-name">dsh-Cli</span>
      <span id="status-label" class="status-label">…</span>
    </div>
    <div class="top-actions">
      <span id="conn" class="conn">…</span>
      <button id="lang-toggle" class="ghost" type="button" aria-label="language">EN</button>
    </div>
  </header>
  <div class="session-bar">
    <div id="session-title" class="session-title"></div>
    <div id="meta" class="meta"></div>
  </div>
  <main id="transcript" class="transcript" aria-live="polite"></main>
  <button id="jump" class="jump" type="button" hidden></button>
  <div id="toasts" class="toasts" aria-live="polite"></div>
  <footer class="composer">
    <div id="ready-hint" class="ready-hint" hidden></div>
    <textarea id="prompt" class="prompt" rows="1" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder=""></textarea>
    <div class="composer-actions">
      <button id="stop" class="danger" type="button" hidden></button>
      <button id="steer" class="secondary" type="button" hidden></button>
      <button id="send" class="primary" type="button"></button>
    </div>
  </footer>
</div>
<div id="modal-root"></div>
<noscript><div class="fatal"><div class="fatal-card">This panel needs JavaScript.</div></div></noscript>
</body>
</html>`

export const PANEL_CSS = `:root {
  --bg: #0b101b;
  --bg-soft: #121a2b;
  --bg-card: #162035;
  --bg-input: #0f1626;
  --border: #26344f;
  --text: #e8eefb;
  --muted: #8fa3c4;
  --faint: #64779a;
  --accent: #5b8cff;
  --accent-soft: rgba(91, 140, 255, 0.14);
  --green: #38c98a;
  --amber: #f0b24a;
  --red: #ff6b7a;
  --purple: #c39bff;
  --mono: ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace;
  --sans: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
}
@media (prefers-color-scheme: light) {
  :root {
    --bg: #f4f7fc;
    --bg-soft: #ffffff;
    --bg-card: #ffffff;
    --bg-input: #ffffff;
    --border: #d5dfef;
    --text: #172033;
    --muted: #5b6c89;
    --faint: #8493ad;
    --accent: #2c62f0;
    --accent-soft: rgba(44, 98, 240, 0.1);
    --green: #128a58;
    --amber: #a2680a;
    --red: #c53045;
    --purple: #6e3fc4;
  }
}
* { box-sizing: border-box; }
html, body { height: 100%; margin: 0; }
body {
  background: var(--bg);
  color: var(--text);
  font: 14px/1.55 var(--sans);
  -webkit-font-smoothing: antialiased;
}
button, textarea, input { font: inherit; color: inherit; }
button { cursor: pointer; }
button:disabled { cursor: not-allowed; opacity: 0.55; }
.app {
  height: 100dvh;
  display: flex;
  flex-direction: column;
  max-width: 960px;
  margin: 0 auto;
  min-width: 0;
}
.topbar {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 14px 6px;
  padding-top: max(10px, env(safe-area-inset-top));
}
.brand { display: flex; align-items: center; gap: 8px; min-width: 0; }
.brand-name { font-weight: 700; letter-spacing: 0.02em; }
.status-label { color: var(--muted); font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dot { width: 9px; height: 9px; border-radius: 50%; background: var(--faint); flex: 0 0 auto; }
.dot.idle { background: var(--green); }
.dot.working { background: var(--accent); animation: pulse 1.1s ease-in-out infinite; }
.dot.waiting { background: var(--amber); animation: pulse 1.1s ease-in-out infinite; }
.dot.offline { background: var(--red); }
.dot.starting { background: var(--faint); }
@keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.35; } }
.top-actions { display: flex; align-items: center; gap: 8px; flex: 0 0 auto; }
.conn { font-size: 11px; color: var(--faint); white-space: nowrap; }
.conn.online { color: var(--green); }
.conn.offline { color: var(--red); }
.ghost {
  background: transparent;
  border: 1px solid var(--border);
  border-radius: 999px;
  padding: 3px 10px;
  font-size: 12px;
  color: var(--muted);
}
.ghost:hover { color: var(--text); border-color: var(--accent); }
.session-bar { flex: 0 0 auto; padding: 0 14px 8px; border-bottom: 1px solid var(--border); }
.session-title { font-weight: 600; font-size: 14px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-height: 21px; }
.meta { display: flex; flex-wrap: wrap; gap: 4px 10px; color: var(--muted); font-size: 11px; margin-top: 2px; min-height: 17px; }
.meta span { white-space: nowrap; max-width: 100%; overflow: hidden; text-overflow: ellipsis; }
.meta .mono { font-family: var(--mono); }
.transcript {
  flex: 1 1 auto;
  overflow-y: auto;
  overflow-x: hidden;
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  scroll-behavior: auto;
  overscroll-behavior: contain;
}
.row { max-width: 100%; min-width: 0; }
.row.user { display: flex; flex-direction: column; align-items: flex-end; }
.row.user .bubble {
  background: var(--accent-soft);
  border: 1px solid color-mix(in srgb, var(--accent) 35%, transparent);
  border-radius: 14px 14px 4px 14px;
  padding: 8px 12px;
  max-width: 88%;
}
.row.assistant .text { padding: 2px 2px; }
.row .text { white-space: pre-wrap; overflow-wrap: anywhere; word-break: break-word; }
.row .who { font-size: 11px; color: var(--faint); margin-bottom: 2px; }
.row.system {
  color: var(--muted);
  font-size: 12.5px;
  border-left: 2px solid var(--border);
  padding-left: 10px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  word-break: break-word;
}
.row.notice { color: var(--muted); font-size: 12.5px; white-space: pre-wrap; }
.row.local-output { font-family: var(--mono); font-size: 12px; color: var(--muted); white-space: pre-wrap; overflow-wrap: anywhere; padding: 6px 10px; background: var(--bg-soft); border-radius: 8px; border: 1px solid var(--border); }
.row.interrupt { color: var(--amber); font-size: 12.5px; white-space: pre-wrap; }
.row.streaming .text::after { content: "▍"; color: var(--accent); margin-left: 2px; animation: pulse 1s infinite; }
details.reasoning { color: var(--muted); font-size: 12.5px; border-left: 2px solid var(--border); padding-left: 10px; }
details.reasoning summary { cursor: pointer; color: var(--faint); user-select: none; }
details.reasoning pre { white-space: pre-wrap; overflow-wrap: anywhere; font-family: var(--mono); font-size: 11.5px; margin: 6px 0 0; color: var(--muted); }
.row.tool { border: 1px solid var(--border); background: var(--bg-soft); border-radius: 10px; padding: 8px 10px; }
.tool-head { display: flex; align-items: center; gap: 7px; font-size: 12.5px; flex-wrap: wrap; }
.tool-head .tool-name { font-weight: 600; font-family: var(--mono); }
.tool-head .tool-status { font-size: 11px; border-radius: 999px; padding: 1px 7px; background: var(--accent-soft); color: var(--accent); }
.tool-head .tool-status.ok { color: var(--green); background: color-mix(in srgb, var(--green) 14%, transparent); }
.tool-head .tool-status.error { color: var(--red); background: color-mix(in srgb, var(--red) 14%, transparent); }
.tool-head .tool-meta { color: var(--faint); font-size: 11px; margin-left: auto; }
.tool-body { margin-top: 6px; display: flex; flex-direction: column; gap: 6px; }
.tool-block { font-family: var(--mono); font-size: 11.5px; white-space: pre-wrap; overflow-wrap: anywhere; word-break: break-word; margin: 0; padding: 6px 8px; background: var(--bg-input); border-radius: 6px; border: 1px solid var(--border); max-height: 240px; overflow: auto; }
.tool-label { font-size: 10px; text-transform: uppercase; letter-spacing: 0.08em; color: var(--faint); margin-bottom: 2px; }
.row.banner { align-self: stretch; text-align: center; color: var(--faint); font-size: 11px; }
.jump {
  position: absolute;
  bottom: 138px;
  left: 50%;
  transform: translateX(-50%);
  background: var(--bg-card);
  border: 1px solid var(--border);
  color: var(--muted);
  border-radius: 999px;
  padding: 4px 12px;
  font-size: 12px;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.25);
  z-index: 5;
}
.toasts { position: fixed; top: 12px; left: 50%; transform: translateX(-50%); display: flex; flex-direction: column; gap: 6px; z-index: 30; pointer-events: none; width: min(92vw, 460px); }
.toast { background: var(--bg-card); border: 1px solid var(--border); border-left: 3px solid var(--accent); border-radius: 8px; padding: 8px 10px; font-size: 12.5px; box-shadow: 0 6px 24px rgba(0, 0, 0, 0.3); pointer-events: auto; white-space: pre-wrap; }
.toast.error { border-left-color: var(--red); }
.toast.warning { border-left-color: var(--amber); }
.toast.success { border-left-color: var(--green); }
.composer {
  flex: 0 0 auto;
  padding: 8px 14px 12px;
  padding-bottom: max(12px, env(safe-area-inset-bottom));
  border-top: 1px solid var(--border);
  background: var(--bg);
  display: flex;
  flex-direction: column;
  gap: 7px;
}
.ready-hint { font-size: 12px; color: var(--amber); background: color-mix(in srgb, var(--amber) 10%, transparent); border: 1px solid color-mix(in srgb, var(--amber) 30%, transparent); border-radius: 8px; padding: 6px 9px; }
.prompt {
  resize: none;
  min-height: 42px;
  max-height: 180px;
  border: 1px solid var(--border);
  background: var(--bg-input);
  border-radius: 10px;
  padding: 9px 11px;
  outline: none;
  line-height: 1.45;
  overflow-y: auto;
}
.prompt:focus { border-color: var(--accent); box-shadow: 0 0 0 2px var(--accent-soft); }
.composer-actions { display: flex; gap: 8px; justify-content: flex-end; flex-wrap: wrap; }
.primary, .secondary, .danger {
  border-radius: 9px;
  padding: 7px 14px;
  border: 1px solid transparent;
  font-weight: 600;
  font-size: 13px;
}
.primary { background: var(--accent); color: #fff; }
.secondary { background: transparent; border-color: var(--border); color: var(--text); }
.secondary:hover { border-color: var(--accent); }
.danger { background: transparent; border-color: color-mix(in srgb, var(--red) 45%, transparent); color: var(--red); }
.danger:hover { background: color-mix(in srgb, var(--red) 12%, transparent); }
.modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 20;
  background: rgba(4, 8, 16, 0.62);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 14px;
  overflow-y: auto;
}
.modal {
  width: min(680px, 100%);
  max-height: calc(100dvh - 28px);
  overflow-y: auto;
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 14px;
  padding: 16px;
  box-shadow: 0 18px 60px rgba(0, 0, 0, 0.45);
  outline: none;
}
.modal.approval { border-top: 3px solid var(--amber); }
.modal.question { border-top: 3px solid var(--accent); }
.modal-kicker { font-size: 11px; letter-spacing: 0.08em; text-transform: uppercase; color: var(--amber); margin-bottom: 4px; }
.modal.question .modal-kicker { color: var(--accent); }
.modal-title { font-size: 16px; font-weight: 700; margin: 0 0 4px; overflow-wrap: anywhere; }
.modal-sub { font-size: 12px; color: var(--muted); margin: 0 0 10px; overflow-wrap: anywhere; }
.modal-detail { white-space: pre-wrap; overflow-wrap: anywhere; word-break: break-word; font-size: 13px; margin: 0 0 10px; max-height: 220px; overflow: auto; background: var(--bg-soft); border: 1px solid var(--border); border-radius: 8px; padding: 8px 10px; }
.modal-code { font-family: var(--mono); font-size: 12px; white-space: pre-wrap; overflow-wrap: anywhere; word-break: break-word; background: var(--bg-input); border: 1px solid var(--border); border-radius: 8px; padding: 8px 10px; margin: 0 0 10px; max-height: 180px; overflow: auto; }
.modal-list { margin: 0 0 10px; padding-left: 18px; font-size: 12.5px; color: var(--muted); overflow-wrap: anywhere; }
.modal-list li { margin: 2px 0; }
.option-list { display: flex; flex-direction: column; gap: 7px; margin: 10px 0 12px; }
.option {
  display: flex;
  gap: 9px;
  align-items: flex-start;
  text-align: left;
  width: 100%;
  border: 1px solid var(--border);
  background: var(--bg-soft);
  border-radius: 9px;
  padding: 9px 11px;
  color: var(--text);
}
.option:hover:not(:disabled) { border-color: var(--accent); }
.option.selected { border-color: var(--accent); background: var(--accent-soft); }
.option .mark { flex: 0 0 auto; width: 18px; height: 18px; border-radius: 5px; border: 1px solid var(--faint); display: inline-flex; align-items: center; justify-content: center; font-size: 12px; margin-top: 1px; }
.option.round .mark { border-radius: 50%; }
.option.selected .mark { background: var(--accent); border-color: var(--accent); color: #fff; }
.option-body { min-width: 0; }
.option-label { font-size: 13px; overflow-wrap: anywhere; }
.option-desc { font-size: 12px; color: var(--muted); margin-top: 2px; overflow-wrap: anywhere; }
.modal-input, .modal-textarea {
  width: 100%;
  border: 1px solid var(--border);
  background: var(--bg-input);
  border-radius: 9px;
  padding: 8px 10px;
  outline: none;
}
.modal-input:focus, .modal-textarea:focus { border-color: var(--accent); }
.modal-textarea { resize: vertical; min-height: 64px; }
.modal-actions { display: flex; justify-content: flex-end; gap: 8px; flex-wrap: wrap; margin-top: 12px; }
.modal-actions .spacer { flex: 1 1 auto; }
.modal-error { color: var(--red); font-size: 12px; margin-top: 8px; white-space: pre-wrap; }
.diff-list { font-size: 12px; color: var(--muted); margin: 0 0 10px; display: flex; flex-direction: column; gap: 2px; }
.diff-list span { font-family: var(--mono); overflow-wrap: anywhere; }
.fatal { position: fixed; inset: 0; z-index: 100; background: var(--bg); display: flex; align-items: center; justify-content: center; padding: 24px; }
.fatal[hidden] { display: none; }
.fatal-card { max-width: 480px; text-align: center; }
.fatal-title { font-size: 18px; font-weight: 700; margin-bottom: 8px; }
.fatal-text { color: var(--muted); font-size: 13px; overflow-wrap: anywhere; }
@media (max-width: 600px) {
  .topbar { padding: 8px 12px 5px; }
  .session-bar { padding: 0 12px 7px; }
  .transcript { padding: 12px; gap: 9px; }
  .composer { padding: 7px 12px 10px; }
  .jump { bottom: 128px; }
  .modal-backdrop { align-items: flex-end; padding: 0; }
  .modal { border-radius: 16px 16px 0 0; max-height: 88dvh; width: 100%; padding: 15px 14px max(16px, env(safe-area-inset-bottom)); border-left: 0; border-right: 0; border-bottom: 0; }
  .row.user .bubble { max-width: 94%; }
  .actions .primary, .actions .secondary, .actions .danger { padding: 8px 12px; }
}
@media (prefers-reduced-motion: reduce) {
  .dot.working, .dot.waiting, .row.streaming .text::after { animation: none; }
}`

export const PANEL_JS = String.raw`(function () {
  'use strict'

  var TOKEN_KEY = 'dsh-ade-token'
  var LANG_KEY = 'dsh-ade-lang'
  var DRAFT_PREFIX = 'dsh-ade-draft-'
  var MAX_ROWS_SHOWN = 250

  var T = {
    zh: {
      connected: '实时连接',
      connecting: '连接中…',
      reconnecting: '重新连接中…',
      offline: '连接已断开',
      langButton: 'EN',
      status_idle: '空闲',
      status_working: '工作中',
      status_waiting: '等待你处理',
      status_starting: '启动中',
      status_disposed: '已结束',
      status_offline: '离线',
      ready_false: '会话尚未就绪，暂时不能发送消息',
      startup_failure: '会话启动失败：{reason}',
      send: '发送',
      queue: '排队发送',
      steer: '注入当前轮次',
      stop: '停止',
      sendPlaceholder: '输入消息…（Enter 发送，Shift+Enter 换行）',
      promptDisabled: '当前无法发送消息',
      jump: '回到最新 ↓',
      you: '你',
      assistant: '助手',
      reasoning: '思考过程',
      toolArgs: '参数',
      toolResult: '结果',
      toolError: '错误',
      toolRunning: '运行中',
      toolOk: '完成',
      toolErrorStatus: '失败',
      approvalKicker: '需要审批',
      approvalTitle: '工具请求执行权限',
      approvalAllowOnce: '允许一次',
      approvalAllowAlways: '始终允许',
      approvalReject: '拒绝',
      approvalFeedbackPlaceholder: '拒绝原因（可选）',
      approvalStale: '这个审批已经处理或失效了，已刷新。',
      approvalPath: '受限路径：{path}',
      approvalSubagent: '来自子代理：{id}',
      approvalAgent: '会话：{id}',
      approvalLocations: '涉及文件：',
      approvalDiffs: '将修改的文件：{n} 个',
      approvalSending: '处理中…',
      questionKicker: '需要回答',
      questionProgress: '问题 {position} / {total}',
      questionSubmit: '提交答案',
      questionCancel: '取消提问',
      questionCustomPlaceholder: '输入自定义回答…',
      questionSecretPlaceholder: '输入密钥/密码…',
      questionEmpty: '请选择一个选项或填写回答',
      questionStale: '这个问题已经回答或失效了，已刷新。',
      questionLink: '打开相关链接',
      errorGeneric: '操作失败：{message}',
      errorUnauthorized: '访问令牌无效或已过期，请在终端重新运行 /ade 获取新链接。',
      errorNoToken: '链接缺少访问令牌。请复制终端里 /ade 打印的完整链接（包含 #token=…）。',
      errorNotReady: '会话尚未就绪，请稍后再试。',
      errorStale: '状态已变化，请重试。',
      rowsTrimmed: '仅显示最近 {shown} 条，共 {total} 条',
      tokens: 'Token 入 {input} / 出 {output}',
      ctx: '上下文 {pct}%',
      ctxUnknown: '上下文 —',
      branch: '分支 {name}',
      step: '步骤 {n}',
      noticeLabel: '提示',
      localLabel: '命令',
      interruptLabel: '中断',
      compactLabel: '压缩',
      summaryLabel: '轮次统计',
      subagentLabel: '子代理',
      jobLabel: '后台任务',
      fatalTitle: '无法打开 ADE 面板',
      fatalNoToken: '缺少访问令牌：请从终端里运行 /ade 并使用打印出的完整链接。',
      fatalUnauthorized: '访问令牌无效：请从终端里重新运行 /ade 获取新链接。',
      fatalDisposed: '当前 TUI 会话已结束或面板服务已停止。',
      attachLabel: '附件'
    },
    en: {
      connected: 'Live',
      connecting: 'Connecting…',
      reconnecting: 'Reconnecting…',
      offline: 'Disconnected',
      langButton: '中文',
      status_idle: 'Idle',
      status_working: 'Working',
      status_waiting: 'Needs your input',
      status_starting: 'Starting',
      status_disposed: 'Ended',
      status_offline: 'Offline',
      ready_false: 'The session is not ready yet; sending is disabled.',
      startup_failure: 'Session failed to start: {reason}',
      send: 'Send',
      queue: 'Queue',
      steer: 'Steer current turn',
      stop: 'Stop',
      sendPlaceholder: 'Message… (Enter to send, Shift+Enter for newline)',
      promptDisabled: 'Cannot send right now',
      jump: 'Jump to latest ↓',
      you: 'You',
      assistant: 'Assistant',
      reasoning: 'Thinking',
      toolArgs: 'Arguments',
      toolResult: 'Result',
      toolError: 'Error',
      toolRunning: 'running',
      toolOk: 'ok',
      toolErrorStatus: 'error',
      approvalKicker: 'Approval required',
      approvalTitle: 'Tool requests permission',
      approvalAllowOnce: 'Allow once',
      approvalAllowAlways: 'Always allow',
      approvalReject: 'Reject',
      approvalFeedbackPlaceholder: 'Reason for rejection (optional)',
      approvalStale: 'This approval was already handled or expired; refreshed.',
      approvalPath: 'Blocked path: {path}',
      approvalSubagent: 'From subagent: {id}',
      approvalAgent: 'Session: {id}',
      approvalLocations: 'Files:',
      approvalDiffs: 'Files to change: {n}',
      approvalSending: 'Working…',
      questionKicker: 'Input required',
      questionProgress: 'Question {position} / {total}',
      questionSubmit: 'Submit answer',
      questionCancel: 'Cancel question',
      questionCustomPlaceholder: 'Type a custom answer…',
      questionSecretPlaceholder: 'Enter secret / password…',
      questionEmpty: 'Select an option or enter an answer',
      questionStale: 'This question was already answered or expired; refreshed.',
      questionLink: 'Open related link',
      errorGeneric: 'Request failed: {message}',
      errorUnauthorized: 'The access token is invalid or expired. Re-run /ade in the terminal for a fresh link.',
      errorNoToken: 'The link is missing its access token. Copy the full /ade link (including #token=…).',
      errorNotReady: 'The session is not ready yet; try again shortly.',
      errorStale: 'The state changed; please try again.',
      rowsTrimmed: 'Showing the latest {shown} of {total} rows',
      tokens: 'Tokens in {input} / out {output}',
      ctx: 'Context {pct}%',
      ctxUnknown: 'Context —',
      branch: 'branch {name}',
      step: 'step {n}',
      noticeLabel: 'Notice',
      localLabel: 'Command',
      interruptLabel: 'Interrupted',
      compactLabel: 'Compacted',
      summaryLabel: 'Turn summary',
      subagentLabel: 'Subagent',
      jobLabel: 'Background job',
      fatalTitle: 'Cannot open the ADE panel',
      fatalNoToken: 'Missing access token: run /ade in the terminal and use the full printed link.',
      fatalUnauthorized: 'The access token is invalid: re-run /ade in the terminal for a fresh link.',
      fatalDisposed: 'The TUI session ended or the panel server stopped.',
      attachLabel: 'Attachments'
    }
  }

  function detectLang() {
    try {
      var saved = localStorage.getItem(LANG_KEY)
      if (saved === 'zh' || saved === 'en') return saved
    } catch (e) {}
    var nav = (navigator.language || 'zh').toLowerCase()
    return nav.indexOf('zh') === 0 ? 'zh' : 'en'
  }

  var lang = detectLang()
  function tr(key, vars) {
    var dict = T[lang] || T.en
    var value = dict[key]
    if (value === undefined) value = T.en[key]
    if (value === undefined) return key
    if (vars) {
      value = value.replace(/\{(\w+)\}/g, function (m, name) {
        return vars[name] === undefined ? m : String(vars[name])
      })
    }
    return value
  }
  function setLang(next) {
    lang = next
    try { localStorage.setItem(LANG_KEY, lang) } catch (e) {}
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en'
    updateStaticLabels()
    if (state) {
      rowCache.clear()
      modalInfo = null
      applyState(state)
      setConn(connMode)
    }
  }

  var token = ''
  var tokenError = ''
  function readToken() {
    var hash = location.hash || ''
    var match = /(?:^#|&)token=([^&]+)/.exec(hash)
    if (match) {
      try { return decodeURIComponent(match[1]) } catch (e) { return match[1] }
    }
    try { return sessionStorage.getItem(TOKEN_KEY) || '' } catch (e) { return '' }
  }
  function consumeToken() {
    token = readToken()
    if (token) {
      try { sessionStorage.setItem(TOKEN_KEY, token) } catch (e) {}
      if (location.hash) {
        try { history.replaceState(null, '', location.pathname) } catch (e) {}
      }
    } else {
      tokenError = 'no-token'
    }
  }

  function el(tag, className, text) {
    var node = document.createElement(tag)
    if (className) node.className = className
    if (text !== undefined && text !== null) node.textContent = String(text)
    return node
  }
  function clearNode(node) {
    while (node.firstChild) node.removeChild(node.firstChild)
  }

  async function api(path, options) {
    var opts = options || {}
    var headers = { 'Authorization': 'Bearer ' + token }
    var init = { method: opts.method || 'GET', headers: headers, cache: 'no-store' }
    if (opts.body !== undefined) {
      headers['Content-Type'] = 'application/json'
      init.body = JSON.stringify(opts.body)
    }
    var res
    try {
      res = await fetch(path, init)
    } catch (e) {
      var netErr = new Error('network')
      netErr.code = 'network'
      throw netErr
    }
    var data = null
    try { data = await res.json() } catch (e) {}
    if (!res.ok) {
      var err = new Error((data && data.error) || ('HTTP ' + res.status))
      err.status = res.status
      err.code = data && data.error
      throw err
    }
    return data
  }

  var state = null
  var connected = false
  var connMode = 'connecting'
  var rowCache = new Map()
  var openReasoning = new Set()
  var seenNotifications = new Set()
  var firstRender = true
  var modalInfo = null
  var questionDraft = null
  var questionSending = false
  var approvalSending = false
  var reconnectDelay = 1200
  var reconnectTimer = null
  var atBottom = true
  var draftTimer = null

  var $ = function (id) { return document.getElementById(id) }
  var app = $('app')
  var fatal = $('fatal')
  var transcript = $('transcript')
  var modalRoot = $('modal-root')
  var toasts = $('toasts')
  var promptInput = $('prompt')
  var sendButton = $('send')
  var steerButton = $('steer')
  var stopButton = $('stop')
  var jumpButton = $('jump')
  var readyHint = $('ready-hint')
  var connEl = $('conn')
  var statusDot = $('status-dot')
  var statusLabel = $('status-label')
  var sessionTitle = $('session-title')
  var metaEl = $('meta')
  var langButton = $('lang-toggle')

  function showFatal(code) {
    tokenError = code
    app.hidden = true
    fatal.hidden = false
    $('fatal-title').textContent = tr('fatalTitle')
    var text = tr('fatalNoToken')
    if (code === 'unauthorized') text = tr('fatalUnauthorized')
    else if (code === 'disposed') text = tr('fatalDisposed')
    else if (code && code !== 'no-token') text = code
    $('fatal-text').textContent = text
  }

  function updateStaticLabels() {
    langButton.textContent = tr('langButton')
    promptInput.placeholder = tr('sendPlaceholder')
    sendButton.textContent = state && state.channel && state.channel.working ? tr('queue') : tr('send')
    steerButton.textContent = tr('steer')
    stopButton.textContent = tr('stop')
    jumpButton.textContent = tr('jump')
    if (!state) {
      statusLabel.textContent = tr('connecting')
      connEl.textContent = tr(connMode === 'offline' ? 'offline' : connMode === 'reconnecting' ? 'reconnecting' : 'connecting')
    }
  }

  function setConn(mode) {
    connMode = mode
    if (mode === 'connected') {
      connected = true
      connEl.textContent = tr('connected')
      connEl.className = 'conn online'
    } else if (mode === 'connecting') {
      connEl.textContent = tr('connecting')
      connEl.className = 'conn'
    } else if (mode === 'reconnecting') {
      connEl.textContent = tr('reconnecting')
      connEl.className = 'conn'
    } else {
      connected = false
      connEl.textContent = tr('offline')
      connEl.className = 'conn offline'
    }
  }

  function toast(text, kind) {
    var node = el('div', 'toast ' + (kind || ''), text)
    toasts.appendChild(node)
    setTimeout(function () {
      if (node.parentNode) node.parentNode.removeChild(node)
    }, 4500)
  }

  function fmtNumber(n) {
    if (typeof n !== 'number' || !isFinite(n)) return '0'
    if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M'
    if (n >= 1000) return (n / 1000).toFixed(1) + 'k'
    return String(n)
  }

  function safeLink(url) {
    return typeof url === 'string' && /^(https?:|mailto:)/i.test(url)
  }

  function rowSignature(row) {
    return JSON.stringify(row)
  }

  function makeRowElement(row) {
    var wrap = el('div', 'row ' + row.kind)
    if (row.kind === 'user') {
      var who = row.sender || row.label
      if (who) wrap.appendChild(el('div', 'who', row.sender ? String(who) : String(who)))
      var bubble = el('div', 'bubble')
      bubble.appendChild(el('div', 'text', row.text || ''))
      wrap.appendChild(bubble)
      return wrap
    }
    if (row.kind === 'assistant') {
      if (row.streaming) wrap.className += ' streaming'
      wrap.appendChild(el('div', 'text', row.text || ''))
      return wrap
    }
    if (row.kind === 'reasoning') {
      var details = el('details', 'reasoning')
      details.open = openReasoning.has(row.id)
      details.addEventListener('toggle', function () {
        if (details.open) openReasoning.add(row.id)
        else openReasoning.delete(row.id)
      })
      details.appendChild(el('summary', '', tr('reasoning')))
      details.appendChild(el('pre', '', row.text || ''))
      wrap.appendChild(details)
      return wrap
    }
    if (row.kind === 'tool') {
      var tool = row.tool || {}
      var head = el('div', 'tool-head')
      head.appendChild(el('span', 'tool-name', tool.name || 'tool'))
      var st = el('span', 'tool-status ' + (tool.status || ''), tool.status === 'ok' ? tr('toolOk') : tool.status === 'error' ? tr('toolErrorStatus') : tr('toolRunning'))
      head.appendChild(st)
      if (typeof tool.durationMs === 'number') head.appendChild(el('span', 'tool-meta', Math.round(tool.durationMs) + 'ms'))
      wrap.appendChild(head)
      var body = el('div', 'tool-body')
      if (tool.args) {
        body.appendChild(el('div', 'tool-label', tr('toolArgs')))
        body.appendChild(el('pre', 'tool-block', tool.args))
      }
      if (tool.result) {
        body.appendChild(el('div', 'tool-label', tr('toolResult')))
        body.appendChild(el('pre', 'tool-block', tool.result))
      }
      if (tool.error) {
        body.appendChild(el('div', 'tool-label', tr('toolError')))
        body.appendChild(el('pre', 'tool-block', tool.error))
      }
      if (body.firstChild) wrap.appendChild(body)
      return wrap
    }
    if (row.kind === 'local') {
      wrap.className = 'row system'
      wrap.appendChild(el('div', 'who', tr('localLabel')))
      wrap.appendChild(el('div', 'text', row.text || ''))
      return wrap
    }
    if (row.kind === 'local-output') {
      wrap.className = 'row local-output'
      wrap.textContent = row.text || ''
      return wrap
    }
    if (row.kind === 'interrupt') {
      wrap.className = 'row interrupt'
      wrap.textContent = row.text || tr('interruptLabel')
      return wrap
    }
    if (row.kind === 'notice') {
      wrap.className = 'row notice'
      wrap.textContent = row.text || ''
      return wrap
    }
    if (row.kind === 'compact') {
      wrap.className = 'row system'
      wrap.appendChild(el('div', 'who', tr('compactLabel')))
      wrap.appendChild(el('div', 'text', row.compactPreview || row.text || ''))
      return wrap
    }
    if (row.kind === 'subagent') {
      wrap.className = 'row system'
      wrap.appendChild(el('div', 'who', tr('subagentLabel')))
      wrap.appendChild(el('div', 'text', row.text || ''))
      return wrap
    }
    if (row.kind === 'job') {
      wrap.className = 'row system'
      wrap.appendChild(el('div', 'who', tr('jobLabel')))
      wrap.appendChild(el('div', 'text', row.text || ''))
      return wrap
    }
    if (row.kind === 'turn-summary') {
      wrap.className = 'row system'
      wrap.appendChild(el('div', 'who', tr('summaryLabel')))
      wrap.appendChild(el('div', 'text', row.text || ''))
      return wrap
    }
    wrap.className = 'row notice'
    wrap.textContent = row.text || ''
    return wrap
  }

  function renderTranscript(channel) {
    var rows = channel.rows || []
    var els = []
    var keys = []
    var trimmed = false
    if (typeof channel.rowsTotal === 'number' && channel.rowsTotal > rows.length) {
      trimmed = true
      els.push(el('div', 'row banner', tr('rowsTrimmed', { shown: rows.length, total: channel.rowsTotal })))
    }
    for (var i = 0; i < rows.length; i++) {
      var row = rows[i]
      var id = String(row.id)
      var sig = rowSignature(row)
      var cached = rowCache.get(id)
      var node
      if (cached && cached.sig === sig) {
        node = cached.el
      } else {
        node = makeRowElement(row)
        rowCache.set(id, { sig: sig, el: node })
      }
      els.push(node)
      keys.push(id)
    }
    var live = new Set(keys)
    rowCache.forEach(function (value, key) {
      if (!live.has(key)) rowCache.delete(key)
    })
    var current = Array.prototype.slice.call(transcript.children)
    var same = current.length === els.length
    if (same) {
      for (var j = 0; j < els.length; j++) {
        if (current[j] !== els[j]) { same = false; break }
      }
    }
    if (!same) {
      var frag = document.createDocumentFragment()
      for (var k = 0; k < els.length; k++) frag.appendChild(els[k])
      transcript.replaceChildren(frag)
    }
    return trimmed
  }

  function renderMeta(channel) {
    clearNode(metaEl)
    function add(text, cls) {
      if (!text) return
      metaEl.appendChild(el('span', cls || '', text))
    }
    if (channel.modelDisplay || channel.model) add('◇ ' + (channel.modelDisplay || channel.model))
    if (channel.provider) add(channel.provider)
    if (channel.gitBranch) add(tr('branch', { name: channel.gitBranch }), 'mono')
    if (channel.displayCwd || channel.cwd) add((channel.displayCwd || channel.cwd), 'mono')
    if (channel.contextOccupancy) {
      var occ = channel.contextOccupancy
      var win = occ.contextWindow || channel.contextWindow
      if (win && occ.usedTokens !== undefined) {
        var pct = Math.min(100, Math.round((occ.usedTokens / win) * 100))
        add(tr('ctx', { pct: pct }), 'mono')
      } else {
        add(tr('ctxUnknown'), 'mono')
      }
    }
    if (channel.tokens) add(tr('tokens', { input: fmtNumber(channel.tokens.input), output: fmtNumber(channel.tokens.output) }), 'mono')
  }

  function renderComposer(channel) {
    var ready = channel.ready === true && channel.status !== 'disposed'
    promptInput.disabled = !ready
    promptInput.placeholder = ready ? tr('sendPlaceholder') : tr('promptDisabled')
    var hasText = promptInput.value.trim().length > 0
    sendButton.disabled = !ready || !hasText
    sendButton.textContent = channel.working ? tr('queue') : tr('send')
    steerButton.hidden = !channel.working
    steerButton.disabled = !ready || !hasText
    stopButton.hidden = !channel.working && channel.cancelPending !== true
    stopButton.disabled = !channel.working && channel.cancelPending !== true
    if (channel.ready !== true && channel.status !== 'disposed') {
      readyHint.hidden = false
      readyHint.textContent = channel.startupFailure ? tr('startup_failure', { reason: channel.startupFailure }) : tr('ready_false')
    } else {
      readyHint.hidden = true
    }
    sendButton.hidden = false
  }

  function renderToasts(channel) {
    var list = channel.notifications || []
    for (var i = 0; i < list.length; i++) {
      var n = list[i]
      if (seenNotifications.has(n.id)) continue
      seenNotifications.add(n.id)
      if (!state || firstRender) continue
      toast(n.text || '', n.color || '')
    }
  }

  function applyState(next) {
    if (!next || !next.channel) return
    state = next
    app.hidden = false
    fatal.hidden = true
    var ch = next.channel
    var waiting = next.approvals !== null || next.questions !== null
    var status = ch.status || 'idle'
    var dotClass = 'idle'
    var label = tr('status_idle')
    if (!ch.ready) {
      dotClass = status === 'disposed' ? 'offline' : 'starting'
      label = status === 'disposed' ? tr('status_disposed') : tr('status_starting')
    } else if (waiting) {
      dotClass = 'waiting'
      label = tr('status_waiting')
    } else if (ch.working) {
      dotClass = 'working'
      label = tr('status_working')
    } else if (status === 'disposed') {
      dotClass = 'offline'
      label = tr('status_disposed')
    }
    if (!connected) {
      dotClass = 'offline'
      label = tr('status_offline')
    }
    statusDot.className = 'dot ' + dotClass
    statusLabel.textContent = label
    sessionTitle.textContent = ch.sessionTitle || ch.sessionId || ch.agentId || 'dsh-Cli'
    document.title = (waiting ? '● ' : '') + (ch.sessionTitle || 'dsh-Cli') + ' · ADE'

    var wasAtBottom = atBottom
    var scrollBefore = transcript.scrollTop
    renderMeta(ch)
    renderTranscript(ch)
    renderComposer(ch)
    renderToasts(ch)
    renderModal(next)

    if (firstRender || wasAtBottom) {
      transcript.scrollTop = transcript.scrollHeight
      atBottom = true
      jumpButton.hidden = true
    } else {
      transcript.scrollTop = scrollBefore
      updateJump()
    }
    if (firstRender) {
      seenNotifications = new Set((ch.notifications || []).map(function (n) { return n.id }))
    }
    firstRender = false
  }

  function updateJump() {
    var distance = transcript.scrollHeight - transcript.scrollTop - transcript.clientHeight
    jumpButton.hidden = distance < 90
  }

  function currentModalData(s) {
    if (!s) return null
    if (s.approvals) return { type: 'approval', data: s.approvals }
    if (s.questions) return { type: 'question', data: s.questions }
    return null
  }

  function optionLabel(option) {
    if (option.label) return option.label
    if (option.kind === 'allow-once') return tr('approvalAllowOnce')
    if (option.kind === 'allow-always') return tr('approvalAllowAlways')
    return tr('approvalReject')
  }

  function renderModal(s) {
    var info = currentModalData(s)
    if (!info) {
      modalInfo = null
      clearNode(modalRoot)
      questionDraft = null
      questionSending = false
      approvalSending = false
      return
    }
    if (modalInfo && modalInfo.type === info.type && modalInfo.key === info.data.key && JSON.stringify(modalInfo.data) === JSON.stringify(info.data)) {
      return
    }
    modalInfo = { type: info.type, key: info.data.key, data: info.data }
    if (info.type === 'question') {
      if (!questionDraft || questionDraft.key !== info.data.key) {
        var q = info.data.question
        var initial = info.data.draft ? info.data.draft.selected.slice() : null
        if (initial === null) {
          if (q.intent && q.intent.kind === 'approval') initial = [q.intent.reject]
          else if (q.defaultSelected) initial = q.defaultSelected.slice()
          else initial = []
        }
        var hideCustom = q.intent && q.intent.kind === 'approval' ? true : (q.hideCustomInput === true && q.options && q.options.length > 0)
        questionDraft = {
          key: info.data.key,
          selected: initial,
          custom: info.data.draft && info.data.draft.custom && !hideCustom ? info.data.draft.custom : '',
          hideCustom: hideCustom
        }
      }
      questionSending = false
    } else {
      approvalSending = false
    }
    renderModalState()
  }

  function renderModalState() {
    if (!modalInfo) return
    clearNode(modalRoot)
    var backdrop = el('div', 'modal-backdrop')
    var modal = el('div', 'modal ' + modalInfo.type)
    modal.setAttribute('role', 'dialog')
    modal.setAttribute('aria-modal', 'true')
    modal.tabIndex = -1
    backdrop.appendChild(modal)
    if (modalInfo.type === 'approval') buildApprovalModal(modal, modalInfo.data)
    else buildQuestionModal(modal, modalInfo.data)
    modalRoot.appendChild(backdrop)
    modal.focus({ preventScroll: true })
  }

  function buildApprovalModal(modal, snapshot) {
    modal.appendChild(el('div', 'modal-kicker', tr('approvalKicker')))
    modal.appendChild(el('h2', 'modal-title', snapshot.title || (tr('approvalTitle') + ' · ' + snapshot.toolName)))
    var parts = []
    if (snapshot.title) parts.push(snapshot.toolName)
    if (snapshot.agentId && snapshot.agentId !== '') parts.push(tr('approvalAgent', { id: snapshot.agentId }))
    if (snapshot.subagentId) parts.push(tr('approvalSubagent', { id: snapshot.subagentId }))
    if (snapshot.external) parts.push('external')
    if (parts.length) modal.appendChild(el('div', 'modal-sub', parts.join(' · ')))
    if (snapshot.reason) modal.appendChild(el('div', 'modal-detail', snapshot.reason))
    if (snapshot.description) modal.appendChild(el('div', 'modal-detail', snapshot.description))
    if (snapshot.command) modal.appendChild(el('pre', 'modal-code', snapshot.command))
    if (snapshot.blockedPath) modal.appendChild(el('div', 'modal-sub', tr('approvalPath', { path: snapshot.blockedPath })))
    if (snapshot.locations && snapshot.locations.length) {
      var locList = el('ul', 'modal-list')
      locList.appendChild(el('li', '', tr('approvalLocations')))
      snapshot.locations.forEach(function (loc) {
        locList.appendChild(el('li', '', loc.path + (loc.line ? ':' + loc.line : '')))
      })
      modal.appendChild(locList)
    }
    if (snapshot.diffSummary && snapshot.diffSummary.length) {
      modal.appendChild(el('div', 'modal-sub', tr('approvalDiffs', { n: snapshot.diffSummary.length })))
      var diffs = el('div', 'diff-list')
      snapshot.diffSummary.forEach(function (d) {
        diffs.appendChild(el('span', '', (d.change ? d.change + '  ' : '') + d.path))
      })
      modal.appendChild(diffs)
    }
    var options = snapshot.options || []
    var optionList = el('div', 'option-list')
    options.forEach(function (option) {
      var btn = el('button', 'option round')
      btn.type = 'button'
      btn.disabled = approvalSending
      var mark = el('span', 'mark', '')
      btn.appendChild(mark)
      var body = el('span', 'option-body')
      body.appendChild(el('div', 'option-label', optionLabel(option)))
      btn.appendChild(body)
      btn.addEventListener('click', function () { submitApproval(snapshot, option) })
      optionList.appendChild(btn)
    })
    modal.appendChild(optionList)
    var feedback = null
    if (snapshot.feedback === true) {
      feedback = el('textarea', 'modal-textarea')
      feedback.placeholder = tr('approvalFeedbackPlaceholder')
      feedback.maxLength = 4000
      modal.appendChild(feedback)
    }
    var actions = el('div', 'modal-actions')
    actions.appendChild(el('div', 'spacer'))
    if (approvalSending) actions.appendChild(el('span', 'modal-sub', tr('approvalSending')))
    modal.appendChild(actions)
  }

  function submitApproval(snapshot, option) {
    if (approvalSending) return
    var feedbackEl = modalRoot.querySelector('.modal-textarea')
    var feedback = feedbackEl && option.kind === 'reject' ? feedbackEl.value.trim() : ''
    approvalSending = true
    renderModalState()
    api('/api/approvals/' + encodeURIComponent(snapshot.key), {
      method: 'POST',
      body: { outcome: option.kind === 'allow-once' ? 'allowed-once' : option.kind === 'allow-always' ? 'allowed-always' : 'rejected', optionId: option.id, feedback: feedback || undefined }
    }).then(function () {
      approvalSending = false
      modalInfo = null
      clearNode(modalRoot)
    }).catch(function (err) {
      approvalSending = false
      if (err.code === 'stale' || err.status === 404 || err.status === 409) {
        toast(tr('approvalStale'), 'warning')
        modalInfo = null
        clearNode(modalRoot)
        return
      }
      if (err.code === 'unauthorized') { showFatal('unauthorized'); return }
      toast(tr('errorGeneric', { message: err.message || String(err) }), 'error')
      renderModalState()
    })
  }

  function buildQuestionModal(modal, snapshot) {
    var q = snapshot.question
    modal.appendChild(el('div', 'modal-kicker', tr('questionKicker') + ' · ' + tr('questionProgress', { position: snapshot.position, total: snapshot.total })))
    if (q.header) modal.appendChild(el('div', 'modal-sub', q.header))
    modal.appendChild(el('h2', 'modal-title', q.question))
    if (q.detail) modal.appendChild(el('div', 'modal-detail', q.detail))
    if (q.link && safeLink(q.link)) {
      var link = el('a', 'modal-sub', tr('questionLink'))
      link.href = q.link
      link.target = '_blank'
      link.rel = 'noreferrer noopener'
      modal.appendChild(link)
    }
    var options = q.options || []
    var optionList = el('div', 'option-list')
    options.forEach(function (option) {
      var selected = questionDraft.selected.indexOf(option.label) >= 0
      var btn = el('button', 'option ' + (q.multiSelect ? '' : 'round') + (selected ? ' selected' : ''))
      btn.type = 'button'
      btn.disabled = questionSending
      btn.appendChild(el('span', 'mark', selected ? '✓' : ''))
      var body = el('span', 'option-body')
      body.appendChild(el('div', 'option-label', option.label))
      if (option.description) body.appendChild(el('div', 'option-desc', option.description))
      btn.appendChild(body)
      btn.addEventListener('click', function () {
        if (questionSending) return
        if (q.multiSelect) {
          var idx = questionDraft.selected.indexOf(option.label)
          if (idx >= 0) questionDraft.selected.splice(idx, 1)
          else questionDraft.selected.push(option.label)
        } else {
          questionDraft.selected = [option.label]
        }
        renderModalState()
      })
      optionList.appendChild(btn)
    })
    modal.appendChild(optionList)
    if (!questionDraft.hideCustom) {
      var input
      if (q.secret) {
        input = el('input', 'modal-input')
        input.type = 'password'
        input.autocomplete = 'off'
        input.placeholder = tr('questionSecretPlaceholder')
      } else {
        input = el('textarea', 'modal-textarea')
        input.placeholder = tr('questionCustomPlaceholder')
      }
      input.value = questionDraft.custom || ''
      input.disabled = questionSending
      input.addEventListener('input', function () { questionDraft.custom = input.value })
      modal.appendChild(input)
    }
    var actions = el('div', 'modal-actions')
    var cancel = el('button', 'secondary', tr('questionCancel'))
    cancel.type = 'button'
    cancel.disabled = questionSending
    cancel.addEventListener('click', function () { submitQuestionCancel(snapshot) })
    actions.appendChild(cancel)
    actions.appendChild(el('div', 'spacer'))
    if (questionSending) actions.appendChild(el('span', 'modal-sub', tr('approvalSending')))
    var submit = el('button', 'primary', tr('questionSubmit'))
    submit.type = 'button'
    submit.disabled = questionSending
    submit.addEventListener('click', function () { submitQuestion(snapshot, q) })
    actions.appendChild(submit)
    modal.appendChild(actions)
  }

  function submitQuestion(snapshot, q) {
    if (questionSending) return
    var selected = questionDraft.selected.slice()
    var custom = questionDraft.hideCustom ? '' : (questionDraft.custom || '').trim()
    if (selected.length === 0 && custom === '') {
      toast(tr('questionEmpty'), 'warning')
      return
    }
    questionSending = true
    renderModalState()
    api('/api/questions/' + encodeURIComponent(snapshot.key) + '/answer', {
      method: 'POST',
      body: { selected: selected, custom: custom || undefined }
    }).then(function () {
      questionSending = false
      questionDraft = null
      modalInfo = null
      clearNode(modalRoot)
    }).catch(function (err) {
      questionSending = false
      if (err.code === 'stale' || err.status === 404 || err.status === 409) {
        toast(tr('questionStale'), 'warning')
        questionDraft = null
        modalInfo = null
        clearNode(modalRoot)
        return
      }
      if (err.code === 'unauthorized') { showFatal('unauthorized'); return }
      toast(tr('errorGeneric', { message: err.message || String(err) }), 'error')
      renderModalState()
    })
  }

  function submitQuestionCancel(snapshot) {
    if (questionSending) return
    questionSending = true
    renderModalState()
    api('/api/questions/' + encodeURIComponent(snapshot.key) + '/cancel', { method: 'POST', body: {} }).then(function () {
      questionSending = false
      questionDraft = null
      modalInfo = null
      clearNode(modalRoot)
    }).catch(function (err) {
      questionSending = false
      if (err.code === 'stale' || err.status === 404 || err.status === 409) {
        questionDraft = null
        modalInfo = null
        clearNode(modalRoot)
        return
      }
      if (err.code === 'unauthorized') { showFatal('unauthorized'); return }
      toast(tr('errorGeneric', { message: err.message || String(err) }), 'error')
      renderModalState()
    })
  }

  function submitPrompt(mode) {
    var text = promptInput.value
    if (text.trim() === '') return
    var path = mode === 'steer' ? '/api/steer' : '/api/input'
    api(path, { method: 'POST', body: { text: text } }).then(function () {
      promptInput.value = ''
      autoGrow()
      saveDraft()
      if (state) {
        if (state.channel && typeof state.channel.version === 'number') renderComposer(state.channel)
      }
    }).catch(function (err) {
      if (err.code === 'unauthorized') { showFatal('unauthorized'); return }
      if (err.code === 'not-ready') toast(tr('errorNotReady'), 'warning')
      else if (err.code === 'stale') toast(tr('errorStale'), 'warning')
      else toast(tr('errorGeneric', { message: err.message || String(err) }), 'error')
    })
  }

  function cancelTurn() {
    api('/api/cancel', { method: 'POST', body: {} }).then(function () {}).catch(function (err) {
      if (err.code === 'unauthorized') { showFatal('unauthorized'); return }
      toast(tr('errorGeneric', { message: err.message || String(err) }), 'error')
    })
  }

  function autoGrow() {
    promptInput.style.height = 'auto'
    promptInput.style.height = Math.min(180, Math.max(42, promptInput.scrollHeight)) + 'px'
  }

  function draftKey() {
    return DRAFT_PREFIX + (state && state.channel ? (state.channel.sessionId || state.channel.agentId || 'default') : 'default')
  }
  function saveDraft() {
    try { localStorage.setItem(draftKey(), promptInput.value) } catch (e) {}
  }
  function restoreDraft() {
    try {
      var saved = localStorage.getItem(draftKey())
      if (saved && promptInput.value === '') promptInput.value = saved
      autoGrow()
    } catch (e) {}
  }

  function handleSseBlock(raw) {
    var event = 'message'
    var data = []
    raw.split('\n').forEach(function (line) {
      if (line.indexOf('event:') === 0) event = line.slice(6).trim()
      else if (line.indexOf('data:') === 0) data.push(line.slice(5).replace(/^\s/, ''))
    })
    if (event === 'state' && data.length) {
      try {
        var next = JSON.parse(data.join('\n'))
        applyState(next)
      } catch (e) {}
    }
  }

  async function connectEvents() {
    if (reconnectTimer !== null) {
      clearTimeout(reconnectTimer)
      reconnectTimer = null
    }
    if (!token) return
    setConn(reconnectDelay > 1200 ? 'reconnecting' : 'connecting')
    var controller = new AbortController()
    try {
      var res = await fetch('/api/events', {
        headers: { 'Authorization': 'Bearer ' + token },
        cache: 'no-store',
        signal: controller.signal
      })
      if (res.status === 401 || res.status === 403) {
        showFatal('unauthorized')
        return
      }
      if (res.status === 503) {
        showFatal('disposed')
        return
      }
      if (!res.ok || !res.body) throw new Error('HTTP ' + res.status)
      reconnectDelay = 1200
      setConn('connected')
      var reader = res.body.getReader()
      var decoder = new TextDecoder()
      var buffer = ''
      while (true) {
        var chunk = await reader.read()
        if (chunk.done) break
        buffer += decoder.decode(chunk.value, { stream: true })
        var idx
        while ((idx = buffer.indexOf('\n\n')) >= 0) {
          var block = buffer.slice(0, idx)
          buffer = buffer.slice(idx + 2)
          if (block.trim() !== '') handleSseBlock(block)
        }
      }
    } catch (e) {}
    if (!token) return
    if (!fatal.hidden) return
    setConn('offline')
    reconnectTimer = setTimeout(function () {
      reconnectTimer = null
      reconnectDelay = Math.min(6000, Math.round(reconnectDelay * 1.5))
      connectEvents()
    }, reconnectDelay)
    if (state) {
      api('/api/state').then(applyState).catch(function (err) {
        if (err.code === 'unauthorized') showFatal('unauthorized')
      })
    }
  }

  function bindUi() {
    langButton.addEventListener('click', function () {
      setLang(lang === 'zh' ? 'en' : 'zh')
    })
    promptInput.addEventListener('input', function () {
      autoGrow()
      if (state) renderComposer(state.channel)
      if (draftTimer !== null) clearTimeout(draftTimer)
      draftTimer = setTimeout(saveDraft, 250)
    })
    promptInput.addEventListener('keydown', function (event) {
      if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return
      event.preventDefault()
      if (state && state.channel && state.channel.working && (event.ctrlKey || event.metaKey)) submitPrompt('steer')
      else submitPrompt('submit')
    })
    sendButton.addEventListener('click', function () { submitPrompt('submit') })
    steerButton.addEventListener('click', function () { submitPrompt('steer') })
    stopButton.addEventListener('click', cancelTurn)
    jumpButton.addEventListener('click', function () {
      transcript.scrollTop = transcript.scrollHeight
      atBottom = true
      jumpButton.hidden = true
    })
    transcript.addEventListener('scroll', function () {
      var distance = transcript.scrollHeight - transcript.scrollTop - transcript.clientHeight
      atBottom = distance < 60
      updateJump()
    })
    window.addEventListener('resize', function () {
      if (state) autoGrow()
    })
  }

  consumeToken()
  updateStaticLabels()
  bindUi()
  if (!token) {
    showFatal('no-token')
    return
  }
  api('/api/state').then(function (initial) {
    applyState(initial)
    restoreDraft()
  }).catch(function (err) {
    if (err.code === 'unauthorized') showFatal('unauthorized')
    else if (err.status === 503) showFatal('disposed')
  })
  connectEvents()
})()`
