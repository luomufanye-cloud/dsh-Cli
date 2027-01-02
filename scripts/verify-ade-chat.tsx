/**
 * verify-ade-chat.tsx — `/ade` command dispatch through the real Chat screen.
 *
 * Uses the same fake-session harness as verify-kernel-commands: proves the
 * plugin-owned AdePanelHandle prop reaches Chat, `/ade` starts the panel and
 * prints its tokenized URL, `/ade stop` reports success, `/ade status` reuses
 * the running URL, bad arguments show usage, and a host without the handle
 * reports it unavailable. No real HTTP server is started.
 *
 * Run: node --import tsx/esm scripts/verify-ade-chat.tsx
 */
import './lib/fake-home.mjs'
import assert from 'node:assert/strict'
import type { AgentEvent, AgentEventMeta } from '../src/agent/events.js'
import type { AgentSession } from '../src/agent/session.js'
import type { AdePanelHandle, AdePanelStatus } from '../src/ade/types.js'
import type { PromptController } from '../src/components/PromptInput.js'

process.env.FORCE_COLOR = '3'
process.env.DSH_TUI_LANG = 'en'

const [{ Writable, PassThrough }, React, { Terminal: XTerm }, ui, { Chat }, { QuestionStore }, { PermissionStore }, { createChannel }, { createStartingSession }, { setLang, t }, { settled, sleep, viewportLines }] = await Promise.all([
  import('node:stream'), import('react'), import('@xterm/headless'), import('../src/ui.js'),
  import('../src/screens/Chat.js'), import('../src/channel/questions.js'), import('../src/channel/permissions.js'),
  import('../src/dsh-adapter/channel.js'), import('../src/agent/starting-session.js'), import('../src/i18n.js'),
  import('./lib/term-test.mjs'),
])
setLang('en')

let passed = 0
function check(label: string, condition: boolean, detail?: unknown): void {
  assert.ok(condition, detail === undefined ? label : `${label}: ${JSON.stringify(detail)}`)
  passed += 1
  console.log(`PASS ${label}`)
}

const url = 'http://127.0.0.1:45678/#token=test-token-fragment'

function fakePanel(): AdePanelHandle & { startCalls: number; stopCalls: number; running: boolean } {
  const handle = {
    startCalls: 0,
    stopCalls: 0,
    running: false,
    start(): Promise<{ ok: boolean; url?: string; error?: string }> {
      handle.startCalls += 1
      handle.running = true
      return Promise.resolve({ ok: true, url })
    },
    stop(): Promise<boolean> {
      handle.stopCalls += 1
      if (!handle.running) return Promise.resolve(false)
      handle.running = false
      return Promise.resolve(true)
    },
    status(): AdePanelStatus | null {
      return handle.running ? { url, port: 45678, startedAt: 1 } : null
    },
    dispose(): Promise<void> {
      handle.running = false
      return Promise.resolve()
    },
  }
  return handle
}

async function boot(adePanel?: AdePanelHandle) {
  const term = new XTerm({ cols: 200, rows: 40, scrollback: 400, allowProposedApi: true })
  class Out extends Writable {
    columns = 200
    rows = 40
    isTTY = true
    _write(chunk: unknown, _encoding: BufferEncoding, callback: () => void): void { term.write(String(chunk), callback) }
  }
  class In extends PassThrough {
    isTTY = true
    setRawMode() { return this }
    ref() { return this }
    unref() { return this }
  }
  const stdin = new In()
  const listeners = new Set<(events: readonly AgentEvent[], meta: AgentEventMeta) => void>()
  const session: AgentSession = {
    ...createStartingSession('dsh', process.cwd()),
    ref: { backendId: 'dsh', sessionId: '55555555-5555-4555-8555-555555555555' },
    status: 'idle',
    subscribe: listener => { listeners.add(listener); return () => { listeners.delete(listener) } },
    submit: () => Promise.resolve({ accepted: true }),
  }
  const ctx = { on: () => () => undefined, get: () => undefined, logger: { warn: () => undefined, info: () => undefined, debug: () => undefined } } as never
  const channel = createChannel(ctx, session, { model: 'fixture', provider: '', cwd: process.cwd(), activity: false })
  const controller: { current: PromptController | null } = { current: null }
  const view = (): string => viewportLines(term).join('\n')
  const node = React.createElement(Chat, {
    channel: channel as never,
    questionStore: new QuestionStore(),
    approvalStore: new PermissionStore(),
    onExit: () => undefined,
    fullscreen: false,
    trajectorySeen: true,
    launchpadOnBoot: false,
    promptControllerRef: controller,
    ...(adePanel === undefined ? {} : { adePanel }),
  })
  const stdout = new Out()
  const app = await ui.render(node, {
    stdout: stdout as never,
    stdin: stdin as never,
    stderr: stdout as never,
    exitOnCtrlC: false,
    patchConsole: false,
  })
  await sleep(150)
  const command = async (line: string): Promise<void> => {
    if (controller.current !== null) controller.current.clear()
    stdin.write(`\x1b[200~/${line}\x1b[201~`)
    check(`/${line} enters the prompt`, await settled(() => view().includes(`/${line}`)), view())
    await sleep(90)
    stdin.write('\r')
  }
  return {
    channel,
    command,
    view,
    close: () => { app.unmount(); channel.releaseContributions(); term.dispose() },
  }
}

{
  const panel = fakePanel()
  const h = await boot(panel)
  try {
    await h.command('ade')
    check('/ade calls start on the panel handle', await settled(() => panel.startCalls === 1), panel.startCalls)
    check('/ade prints the tokenized URL in the transcript',
      await settled(() => h.channel.rows.some(row => row.kind === 'local-output' && row.text.includes(url))),
      h.channel.rows.filter(row => row.kind === 'local-output').map(row => row.text))

    await h.command('ade status')
    check('/ade status reuses the running URL without restarting',
      await settled(() => h.channel.rows.filter(row => row.kind === 'local-output' && row.text.includes(url)).length >= 2 && panel.startCalls === 1))

    await h.command('ade stop')
    check('/ade stop calls stop and confirms', await settled(() => panel.stopCalls === 1
      && h.channel.notifications.some(item => item.text === t('ade-panel-stopped'))))

    await h.command('ade stop')
    check('/ade stop when not running reports not running', await settled(() => panel.stopCalls === 2
      && h.channel.notifications.some(item => item.text === t('ade-panel-not-running'))))

    await h.command('ade status')
    check('/ade status when stopped reports not running', await settled(() => h.channel.notifications.filter(item => item.text === t('ade-panel-not-running')).length >= 1))

    await h.command('ade bogus')
    check('/ade rejects unknown arguments with usage', await settled(() => h.channel.notifications.some(item => item.text === t('ade-panel-usage'))))

    await h.command('ade')
    check('/ade after stop starts a fresh panel', await settled(() => panel.startCalls === 2 && panel.running))
  } finally {
    h.close()
  }
}

{
  const h = await boot(undefined)
  try {
    await h.command('ade')
    check('/ade without a panel handle reports unavailable', await settled(() =>
      h.channel.rows.some(row => row.kind === 'local-output' && row.text === t('ade-panel-unavailable'))))
  } finally {
    h.close()
  }
}

console.log(`\nALL PASS (${passed} checks)`)
