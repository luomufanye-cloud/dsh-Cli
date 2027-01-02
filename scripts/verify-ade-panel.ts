/**
 * verify-ade-panel.ts — local ADE panel (attach mode) API, security and store
 * bridge regression.
 *
 * Covers:
 *   1. `/ade` local command registration/visibility/localization and the
 *      DSH_TUI_ADE / DSH_TUI_PANEL auto-start switches;
 *   2. start/stop/status/dispose lifecycle, tokenized URL, idempotent start,
 *      restart with a fresh token;
 *   3. static page/CSP (no inline script, no token embedded) and auth/Host/
 *      Origin rejection, request body validation and size limits;
 *   4. state DTO projection (rows, tokens, context, questions/approvals) with
 *      row/text caps, and that environment secrets never leak;
 *   5. input/steer/cancel dispatch to the attached channel, plus not-ready;
 *   6. SSE initial snapshot, coalesced broadcast after mutations, and
 *      disconnect cleanup;
 *   7. QuestionStore bridge: answer/custom/multi-question/cancel/stale keys,
 *      option validation and hideCustomInput;
 *   8. PermissionStore bridge: explicit decisions, feedback, fail-closed
 *      always-allow suppression, stale keys and diff summaries;
 *   9. teardown closes the listener and fails closed afterwards.
 *
 * Run: node --import tsx/esm scripts/verify-ade-panel.ts
 */
import assert from 'node:assert/strict'
import { request as httpRequest, type IncomingHttpHeaders, type IncomingMessage } from 'node:http'
import { adePanelAutoStart, createAdePanel, type AdePanelChannel } from '../src/ade/panel-server.js'
import { QuestionStore } from '../src/channel/questions.js'
import { PermissionStore } from '../src/channel/permissions.js'
import { LOCAL_COMMANDS, localCommandRequirement, localizedDescription } from '../src/commands.js'
import { setLang } from '../src/i18n.js'
import type { ChatRow } from '../src/adapter/ports/channel-view.js'
import type { PermissionOutcome, PermissionRequestView } from '../src/agent/events.js'
import type { PermissionDecision } from '../src/agent/capabilities.js'

let passed = 0
function check(label: string, condition: boolean, detail?: unknown): void {
  assert.ok(condition, detail === undefined ? label : `${label}: ${JSON.stringify(detail)}`)
  passed += 1
  console.log(`PASS ${label}`)
}

interface ApiResponse {
  status: number
  headers: Headers
  json: unknown
  text: string
}

interface StateApproval {
  key: string
  toolName: string
  agentId: string
  title?: string
  command?: string
  reason?: string
  description?: string
  blockedPath?: string
  subagentId?: string
  external?: true
  defaultToNo?: boolean
  suppressAlwaysAllow?: boolean
  feedback?: boolean
  locations?: { path: string; line?: number }[]
  diffSummary?: { path: string; change?: string }[]
  options: { id: string; kind: string; label?: string }[]
}

interface StateQuestionItem {
  id: string
  question: string
  header?: string
  detail?: string
  options?: { label: string; description?: string }[]
  multiSelect?: boolean
  hideCustomInput?: boolean
  secret?: true
  purpose?: string
}

interface StateQuestion {
  key: string
  position: number
  total: number
  answered: number
  draft?: { selected: string[]; custom?: string }
  question: StateQuestionItem
}

interface StateRow {
  id: number
  kind: string
  text: string
  label?: string
  sender?: string
  streaming?: boolean
  tool?: { name: string; status: string; args?: string; result?: string; error?: string; durationMs?: number }
}

interface PanelState {
  protocol: number
  server: { startedAt: number }
  channel: {
    ready: boolean
    startupFailure: string | null
    status: string
    working: boolean
    cancelPending: boolean
    version: number
    sessionTitle: string
    sessionId: string
    agentId: string
    backendId: string
    model: string
    modelDisplay: string | null
    provider: string
    cwd: string
    displayCwd: string
    gitBranch: string | null
    tokens: { input: number; output: number; cacheRead: number; cacheWrite: number }
    contextOccupancy: { usedTokens: number; contextWindow: number | null } | null
    contextWindow: number | null
    notifications: { id: number; text: string; color?: string; timeoutMs: number }[]
    rowsTotal: number
    rows: StateRow[]
  }
  questions: StateQuestion | null
  approvals: StateApproval | null
}

// ── 1. Environment switch and command registration ──────────────────────────

check('auto-start is off by default', adePanelAutoStart({}) === false)
check('DSH_TUI_ADE=1 enables auto-start', adePanelAutoStart({ DSH_TUI_ADE: '1' }) === true)
check('DSH_TUI_ADE accepts true/yes/on spellings', adePanelAutoStart({ DSH_TUI_ADE: 'yes' }) === true)
check('DSH_TUI_PANEL=1 remains a supported alias', adePanelAutoStart({ DSH_TUI_PANEL: '1' }) === true)
check('DSH_TUI_ADE=0 overrides the legacy alias', adePanelAutoStart({ DSH_TUI_ADE: '0', DSH_TUI_PANEL: '1' }) === false)

const adeCommand = LOCAL_COMMANDS.find(command => command.name === 'ade')
check('/ade is registered as a local command', adeCommand !== undefined)
check('/ade is available on every backend', localCommandRequirement('ade') === 'any')
setLang('zh')
const adeZh = localizedDescription(adeCommand!)
check('zh description names the local panel and ADE', adeZh.includes('ADE') && adeZh.includes('控制面板'), adeZh)
setLang('en')
const adeEn = localizedDescription(adeCommand!)
check('en description falls back to the catalog text', adeEn.includes('local browser panel') && adeEn.includes('ADE'), adeEn)

// ── 2. Fake channel backed by the real stores ───────────────────────────────

const listeners = new Set<() => void>()
const calls = { submit: [] as string[], steer: [] as string[], cancel: 0 }
let ready = true
let working = false
let cancelPending = false
let title = 'Demo session'
let sessionId = 'session-12345678'
let currentVersion = 1
const notifications: { id: number; text: string; color?: string; timeoutMs: number }[] = []
const rows: ChatRow[] = [
  { id: 1, kind: 'user', text: 'hello from the terminal' },
  { id: 2, kind: 'assistant', text: 'hi there', time: 1700000000000 },
  {
    id: 3,
    kind: 'tool',
    text: '',
    tool: {
      callId: 'call-1',
      name: 'Bash',
      argsText: '{"command":"echo hi"}',
      status: 'ok',
      resultText: 'hi',
      durationMs: 12.4,
      startedAt: 1700000000001,
    },
  },
]
function bump(): void {
  currentVersion += 1
  for (const listener of [...listeners]) listener()
}

const channel: AdePanelChannel = {
  get ready() { return ready },
  get startupFailure() { return undefined },
  get status() { return working ? 'running' : 'idle' },
  get working() { return working },
  get cancelPending() { return cancelPending },
  get sessionTitle() { return title },
  get sessionId() { return sessionId },
  get agentId() { return sessionId },
  sessionRef: { backendId: 'dsh' },
  get model() { return 'deepseek-v4.1-flash-1214' },
  get modelDisplay() { return 'DeepSeek V4.1 Flash' },
  get provider() { return 'opendesign' },
  get cwd() { return '/tmp/demo' },
  get displayCwd() { return '/tmp/demo' },
  get gitBranch() { return 'main' },
  get rows() { return rows },
  get tokens() { return { input: 1234, output: 567, cacheRead: 89, cacheWrite: 10 } },
  get contextOccupancy() { return { usedTokens: 4096, contextWindow: 8192 } },
  get contextWindow() { return 8192 },
  get notifications() { return notifications },
  get version() { return currentVersion },
  subscribe(listener) {
    listeners.add(listener)
    return () => { listeners.delete(listener) }
  },
  submit(text) {
    calls.submit.push(text)
    working = true
    bump()
  },
  steer(text) {
    calls.steer.push(text)
    bump()
  },
  cancel() {
    calls.cancel += 1
    working = false
    bump()
  },
}

const questions = new QuestionStore()
const approvals = new PermissionStore()
const panel = createAdePanel({ channel, questions, approvals, throttleMs: 15 })

const secretValue = 'super-secret-ade-test-value'
const previousSecret = process.env.DSH_ADE_TEST_SECRET
process.env.DSH_ADE_TEST_SECRET = secretValue

function parseToken(url: string): { origin: string; token: string; port: number } {
  const parsed = new URL(url)
  const match = /^#token=(.+)$/u.exec(parsed.hash)
  assert.ok(match !== null, `tokenized fragment expected: ${url}`)
  return { origin: parsed.origin, token: decodeURIComponent(match[1]!), port: Number(parsed.port) }
}

async function apiCall(
  origin: string,
  token: string | null,
  path: string,
  init: { method?: string; body?: unknown; headers?: Record<string, string>; rawBody?: string } = {},
): Promise<ApiResponse> {
  const headers: Record<string, string> = { ...(init.headers ?? {}) }
  if (token !== null) headers.Authorization = `Bearer ${token}`
  let body: string | undefined
  if (init.rawBody !== undefined) {
    headers['Content-Type'] = headers['Content-Type'] ?? 'application/json'
    body = init.rawBody
  } else if (init.body !== undefined) {
    headers['Content-Type'] = headers['Content-Type'] ?? 'application/json'
    body = JSON.stringify(init.body)
  }
  const res = await fetch(origin + path, { method: init.method ?? 'GET', headers, body })
  const text = await res.text()
  let json: unknown = undefined
  try { json = JSON.parse(text) } catch { /* non-JSON static/204 */ }
  return { status: res.status, headers: res.headers, json, text }
}

interface RawResponse {
  status: number
  headers: IncomingHttpHeaders
  body: string
}

function rawRequest(port: number, options: {
  method?: string
  path: string
  headers?: Record<string, string>
  body?: string
}): Promise<RawResponse> {
  return new Promise((resolve, reject) => {
    const req = httpRequest({
      host: '127.0.0.1',
      port,
      method: options.method ?? 'GET',
      path: options.path,
      headers: options.headers,
    }, (res) => {
      const chunks: Buffer[] = []
      res.on('data', (chunk: Buffer) => chunks.push(chunk))
      res.on('end', () => resolve({
        status: res.statusCode ?? 0,
        headers: res.headers,
        body: Buffer.concat(chunks).toString('utf8'),
      }))
    })
    req.on('error', reject)
    if (options.body !== undefined) req.write(options.body)
    req.end()
  })
}

async function waitForState(
  origin: string,
  token: string,
  predicate: (state: PanelState) => boolean,
  label: string,
  timeoutMs = 3000,
): Promise<PanelState> {
  const deadline = Date.now() + timeoutMs
  for (;;) {
    const res = await apiCall(origin, token, '/api/state')
    if (res.status === 200) {
      const state = res.json as PanelState
      if (predicate(state)) return state
    }
    if (Date.now() >= deadline) throw new Error(`timeout waiting for ${label}`)
    await new Promise(resolve => setTimeout(resolve, 15))
  }
}

function errorCode(response: ApiResponse): string | undefined {
  if (typeof response.json !== 'object' || response.json === null) return undefined
  const code = (response.json as { error?: unknown }).error
  return typeof code === 'string' ? code : undefined
}

interface SseEvent {
  event: string
  data: string
}

interface SseReader {
  next(predicate: (event: SseEvent) => boolean, timeoutMs?: number): Promise<SseEvent>
  close(): void
}

function openSse(origin: string, token: string | null): Promise<{ reader: SseReader; req: ReturnType<typeof httpRequest> }> {
  const parsed = new URL(origin)
  return new Promise((resolve, reject) => {
    const headers: Record<string, string> = { Accept: 'text/event-stream' }
    if (token !== null) headers.Authorization = `Bearer ${token}`
    const req = httpRequest({
      host: parsed.hostname,
      port: Number(parsed.port),
      path: '/api/events',
      method: 'GET',
      headers,
    }, (res: IncomingMessage) => {
      let buffer = ''
      const events: SseEvent[] = []
      const waiters = new Set<() => void>()
      res.setEncoding('utf8')
      res.on('data', (chunk: string) => {
        buffer += chunk
        let index = buffer.indexOf('\n\n')
        while (index >= 0) {
          const raw = buffer.slice(0, index)
          buffer = buffer.slice(index + 2)
          let event = 'message'
          const data: string[] = []
          for (const line of raw.split('\n')) {
            if (line.startsWith('event:')) event = line.slice(6).trim()
            else if (line.startsWith('data:')) data.push(line.slice(5).trimStart())
          }
          events.push({ event, data: data.join('\n') })
          for (const wake of [...waiters]) wake()
          index = buffer.indexOf('\n\n')
        }
      })
      const reader: SseReader = {
        async next(predicate, timeoutMs = 3000) {
          const deadline = Date.now() + timeoutMs
          for (;;) {
            const index = events.findIndex(predicate)
            if (index >= 0) return events.splice(index, 1)[0]!
            const remaining = deadline - Date.now()
            if (remaining <= 0) throw new Error('timeout waiting for SSE event')
            await new Promise<void>((wake, fail) => {
              const timer = setTimeout(() => {
                waiters.delete(cleanup)
                fail(new Error('timeout waiting for SSE event'))
              }, remaining)
              const cleanup = (): void => {
                clearTimeout(timer)
                waiters.delete(cleanup)
                wake()
              }
              waiters.add(cleanup)
            })
          }
        },
        close() {
          res.destroy()
          req.destroy()
        },
      }
      resolve({ reader, req })
    })
    req.on('error', reject)
    req.end()
  })
}

try {
  // ── 3. Lifecycle and tokenized URL ────────────────────────────────────────
  const started = await panel.start()
  check('start listens and returns a tokenized URL', started.ok && typeof started.url === 'string')
  const first = parseToken(started.url!)
  check('URL targets loopback 127.0.0.1', started.url!.startsWith('http://127.0.0.1:'))
  check('token is a 256-bit base64url secret', /^[A-Za-z0-9_-]{43}$/u.test(first.token))
  check('status reports the running port and URL', panel.status()?.port === first.port && panel.status()?.url === started.url)
  const again = await panel.start()
  check('repeated start returns the same URL without a second listener', again.ok && again.url === started.url)
  const concurrent = await Promise.all([panel.start(), panel.start()])
  check('concurrent starts stay idempotent', concurrent.every(result => result.ok && result.url === started.url))

  // ── 4. Static assets, CSP and no embedded token ───────────────────────────
  const html = await apiCall(first.origin, null, '/')
  check('page is served without an API token', html.status === 200 && html.headers.get('content-type')?.startsWith('text/html') === true)
  check('page CSP keeps scripts external and forbids framing', html.headers.get('content-security-policy')?.includes("script-src 'self'") === true && html.headers.get('content-security-policy')?.includes("frame-ancestors 'none'") === true)
  check('page has no inline script body', /<script(?![^>]*\bsrc=)/u.test(html.text) === false)
  check('page never embeds the access token', !html.text.includes(first.token))
  check('page uses no-cache and no-sniff headers', html.headers.get('cache-control') === 'no-store' && html.headers.get('x-content-type-options') === 'nosniff')
  const js = await apiCall(first.origin, null, '/app.js')
  check('client script is served as JavaScript', js.status === 200 && js.headers.get('content-type')?.startsWith('text/javascript') === true)
  check('client renders with textContent instead of innerHTML', js.text.includes('textContent') && !js.text.includes('innerHTML'))
  check('client carries both panel languages', js.text.includes('需要审批') && js.text.includes('Approval required'))
  check('client authenticates API calls with a Bearer header', js.text.includes("'Authorization': 'Bearer '"))
  const css = await apiCall(first.origin, null, '/style.css')
  check('stylesheet is served', css.status === 200 && css.headers.get('content-type')?.startsWith('text/css') === true)
  check('favicon answers 204', (await apiCall(first.origin, null, '/favicon.ico')).status === 204)
  check('POST to static page is refused', (await apiCall(first.origin, null, '/', { method: 'POST', body: {} })).status === 405)
  check('unknown path is 404', (await apiCall(first.origin, null, '/nope')).status === 404)
  const headPage = await rawRequest(first.port, { path: '/', method: 'HEAD' })
  check('HEAD returns headers without a body', headPage.status === 200 && headPage.body === '' && String(headPage.headers['content-length']) === String(Buffer.byteLength(html.text)))

  // ── 5. Auth, Host and Origin fences ───────────────────────────────────────
  const noAuth = await apiCall(first.origin, null, '/api/state')
  check('API requires a bearer token', noAuth.status === 401 && errorCode(noAuth) === 'unauthorized')
  const wrongAuth = await apiCall(first.origin, 'wrong-token', '/api/state')
  check('wrong token is rejected', wrongAuth.status === 401)
  const queryAuth = await apiCall(first.origin, null, `/api/state?token=${encodeURIComponent(first.token)}`)
  check('token in query string is not accepted as auth', queryAuth.status === 401)
  const badHost = await rawRequest(first.port, {
    path: '/api/state',
    headers: { Host: 'evil.example', Authorization: `Bearer ${first.token}` },
  })
  check('foreign Host header is rejected', badHost.status === 403 && !badHost.body.includes('Demo session'))
  const evilOrigin = await rawRequest(first.port, {
    path: '/api/state',
    headers: { Host: `127.0.0.1:${first.port}`, Origin: 'http://evil.example', Authorization: `Bearer ${first.token}` },
  })
  check('foreign Origin header is rejected', evilOrigin.status === 403 && !evilOrigin.body.includes('Demo session'))
  const localhostApi = await rawRequest(first.port, {
    path: '/api/state',
    headers: { Host: `localhost:${first.port}`, Origin: `http://localhost:${first.port}`, Authorization: `Bearer ${first.token}` },
  })
  check('localhost Host/Origin on loopback is accepted', localhostApi.status === 200)

  // ── 6. State projection and secrets ───────────────────────────────────────
  const firstState = await waitForState(first.origin, first.token, state => state.channel.sessionTitle === 'Demo session', 'initial state')
  check('state carries protocol and server metadata', firstState.protocol === 1 && typeof firstState.server.startedAt === 'number')
  check('state projects session identity and route', firstState.channel.sessionId === 'session-12345678'
    && firstState.channel.backendId === 'dsh' && firstState.channel.model === 'deepseek-v4.1-flash-1214'
    && firstState.channel.provider === 'opendesign' && firstState.channel.gitBranch === 'main')
  check('state projects tokens and context occupancy', firstState.channel.tokens.input === 1234
    && firstState.channel.tokens.cacheRead === 89 && firstState.channel.contextOccupancy?.usedTokens === 4096
    && firstState.channel.contextOccupancy?.contextWindow === 8192)
  check('state projects transcript rows and tool cards', firstState.channel.rows.length === 3
    && firstState.channel.rows[0]?.kind === 'user' && firstState.channel.rows[0]?.text === 'hello from the terminal'
    && firstState.channel.rows[2]?.tool?.name === 'Bash' && firstState.channel.rows[2]?.tool?.result === 'hi'
    && firstState.channel.rows[2]?.tool?.durationMs === 12.4)
  check('state starts with no pending question or approval', firstState.questions === null && firstState.approvals === null)
  const rawState = (await apiCall(first.origin, first.token, '/api/state')).text
  check('token and environment secrets never appear in state', !rawState.includes(first.token) && !rawState.includes(secretValue))

  // Row cap: only the newest 250 rows are serialized, with the total preserved.
  for (let index = 4; index <= 270; index += 1) {
    rows.push({ id: index, kind: 'assistant', text: `row-${index}` })
  }
  bump()
  const cappedState = await waitForState(first.origin, first.token, state => state.channel.rowsTotal === 270, 'capped rows')
  check('state caps rows to the latest 250 while keeping the total', cappedState.channel.rows.length === 250
    && cappedState.channel.rows[249]?.text === 'row-270' && cappedState.channel.rowsTotal === 270)
  rows.splice(3)
  bump()

  // ── 7. Input / steer / cancel ─────────────────────────────────────────────
  const submitRes = await apiCall(first.origin, first.token, '/api/input', { method: 'POST', body: { text: 'hello panel' } })
  check('POST /api/input submits through the channel', submitRes.status === 202 && calls.submit.at(-1) === 'hello panel')
  const steerRes = await apiCall(first.origin, first.token, '/api/steer', { method: 'POST', body: { text: 'steer this' } })
  check('POST /api/steer forwards to channel.steer', steerRes.status === 202 && calls.steer.at(-1) === 'steer this')
  const cancelRes = await apiCall(first.origin, first.token, '/api/cancel', { method: 'POST', body: {} })
  check('POST /api/cancel forwards to channel.cancel', cancelRes.status === 202 && calls.cancel === 1)
  const emptyRes = await apiCall(first.origin, first.token, '/api/input', { method: 'POST', body: { text: '   ' } })
  check('blank input is rejected', emptyRes.status === 400 && errorCode(emptyRes) === 'empty-text')
  const noJson = await apiCall(first.origin, first.token, '/api/input', { method: 'POST', rawBody: '{}', headers: { 'Content-Type': 'text/plain' } })
  check('non-JSON request bodies are refused', noJson.status === 415 && errorCode(noJson) === 'json-required')
  const badJson = await apiCall(first.origin, first.token, '/api/input', { method: 'POST', rawBody: '{bad' })
  check('malformed JSON is rejected', badJson.status === 400 && errorCode(badJson) === 'invalid-json')
  const arrayJson = await apiCall(first.origin, first.token, '/api/input', { method: 'POST', rawBody: '[]' })
  check('non-object JSON is rejected', arrayJson.status === 400 && errorCode(arrayJson) === 'json-object-required')
  const huge = await apiCall(first.origin, first.token, '/api/input', { method: 'POST', body: { text: 'x'.repeat(1024 * 1024 + 100) } })
  check('oversized bodies are refused', huge.status === 413 && errorCode(huge) === 'body-too-large')
  ready = false
  bump()
  const notReady = await apiCall(first.origin, first.token, '/api/input', { method: 'POST', body: { text: 'blocked' } })
  check('input is refused while the session is not ready', notReady.status === 409 && errorCode(notReady) === 'not-ready')
  ready = true
  bump()
  check('wrong method on an API path is 405', (await apiCall(first.origin, first.token, '/api/input')).status === 405)

  // ── 8. SSE snapshot, mutation broadcast and auth ──────────────────────────
  const sseNoAuth = await new Promise<number>((resolve, reject) => {
    const parsed = new URL(first.origin)
    const req = httpRequest({ host: parsed.hostname, port: Number(parsed.port), path: '/api/events', method: 'GET' }, res => {
      res.resume()
      resolve(res.statusCode ?? 0)
    })
    req.on('error', reject)
    req.end()
  })
  check('SSE requires the bearer token', sseNoAuth === 401)
  const sse = await openSse(first.origin, first.token)
  const initialEvent = await sse.reader.next(event => event.event === 'state')
  const initialSseState = JSON.parse(initialEvent.data) as PanelState
  check('SSE opens with a full state frame', initialSseState.channel.sessionTitle === 'Demo session')
  title = 'Renamed session'
  bump()
  const renamed = await sse.reader.next(event => event.event === 'state' && (JSON.parse(event.data) as PanelState).channel.sessionTitle === 'Renamed session')
  check('SSE pushes updated state after a channel mutation', renamed.event === 'state')
  const burstTitle = 'Burst title'
  title = 'Burst 1'
  bump()
  title = 'Burst 2'
  bump()
  title = burstTitle
  bump()
  const burstEvent = await sse.reader.next(event => event.event === 'state' && (JSON.parse(event.data) as PanelState).channel.sessionTitle === burstTitle)
  check('burst mutations coalesce into a latest-state frame', burstEvent.event === 'state')
  sse.reader.close()
  sse.req.destroy()
  await new Promise(resolve => setTimeout(resolve, 30))
  title = 'Demo session'
  bump()

  // ── 9. Question bridge ────────────────────────────────────────────────────
  const askSingle = questions.ask({
    questions: [{
      id: 'q1',
      question: 'Pick a target?',
      header: 'Target',
      detail: 'Choose carefully.',
      options: [{ label: 'Alpha', description: 'first' }, { label: 'Beta' }],
    }],
  })
  const questionState = await waitForState(first.origin, first.token, state => state.questions !== null, 'pending question')
  const questionKey = questionState.questions!.key
  check('question snapshot surfaces the prompt and options', questionState.questions!.question.question === 'Pick a target?'
    && questionState.questions!.question.header === 'Target' && questionState.questions!.question.options?.length === 2
    && questionState.questions!.position === 1 && questionState.questions!.total === 1)
  const staleQuestion = await apiCall(first.origin, first.token, '/api/questions/999-0/answer', { method: 'POST', body: { selected: ['Alpha'] } })
  check('stale question keys are rejected', staleQuestion.status === 409 && errorCode(staleQuestion) === 'stale')
  const badOption = await apiCall(first.origin, first.token, `/api/questions/${encodeURIComponent(questionKey)}/answer`, { method: 'POST', body: { selected: ['Gamma'] } })
  check('unknown option labels are rejected', badOption.status === 400 && errorCode(badOption) === 'invalid-selection')
  const multiOnSingle = await apiCall(first.origin, first.token, `/api/questions/${encodeURIComponent(questionKey)}/answer`, { method: 'POST', body: { selected: ['Alpha', 'Beta'] } })
  check('multiple selections on a single-select question are rejected', multiOnSingle.status === 400 && errorCode(multiOnSingle) === 'invalid-selection')
  const emptyAnswer = await apiCall(first.origin, first.token, `/api/questions/${encodeURIComponent(questionKey)}/answer`, { method: 'POST', body: {} })
  check('empty answers are rejected', emptyAnswer.status === 400 && errorCode(emptyAnswer) === 'empty-answer')
  const answerSingle = await apiCall(first.origin, first.token, `/api/questions/${encodeURIComponent(questionKey)}/answer`, { method: 'POST', body: { selected: ['Beta'], custom: 'plus note' } })
  check('question answer is accepted', answerSingle.status === 202)
  const answered = await askSingle
  check('QuestionStore receives selected labels and custom text', answered.answers.length === 1
    && answered.answers[0]?.id === 'q1' && answered.answers[0]?.selected.join(',') === 'Beta'
    && answered.answers[0]?.custom === 'plus note')
  check('question snapshot clears after the answer', (await waitForState(first.origin, first.token, state => state.questions === null, 'question cleared')).questions === null)

  // Multi-question batch with a multi-select second item and hideCustomInput.
  const askBatch = questions.ask({
    questions: [
      { id: 'b1', question: 'First?', options: [{ label: 'Yes' }, { label: 'No' }] },
      { id: 'b2', question: 'Second?', multiSelect: true, hideCustomInput: true, options: [{ label: 'X' }, { label: 'Y' }, { label: 'Z' }] },
    ],
  })
  let batchState = await waitForState(first.origin, first.token, state => state.questions?.question.id === 'b1', 'batch question 1')
  const batchKey1 = batchState.questions!.key
  const answerBatch1 = await apiCall(first.origin, first.token, `/api/questions/${encodeURIComponent(batchKey1)}/answer`, { method: 'POST', body: { selected: ['Yes'] } })
  check('first batch answer is accepted', answerBatch1.status === 202)
  batchState = await waitForState(first.origin, first.token, state => state.questions?.question.id === 'b2', 'batch question 2')
  const batchKey2 = batchState.questions!.key
  check('second question reports progress', batchState.questions!.position === 2 && batchState.questions!.total === 2 && batchState.questions!.answered === 1)
  const customOnOptionsOnly = await apiCall(first.origin, first.token, `/api/questions/${encodeURIComponent(batchKey2)}/answer`, { method: 'POST', body: { selected: ['X'], custom: 'nope' } })
  check('hideCustomInput refuses custom text', customOnOptionsOnly.status === 400 && errorCode(customOnOptionsOnly) === 'custom-not-allowed')
  const answerBatch2 = await apiCall(first.origin, first.token, `/api/questions/${encodeURIComponent(batchKey2)}/answer`, { method: 'POST', body: { selected: ['X', 'Z'] } })
  check('multi-select batch answer is accepted', answerBatch2.status === 202)
  const batchAnswers = await askBatch
  check('batch settles with one answer per question in order', batchAnswers.answers.length === 2
    && batchAnswers.answers[0]?.id === 'b1' && batchAnswers.answers[1]?.id === 'b2'
    && batchAnswers.answers[1]?.selected.join(',') === 'X,Z')

  const askCancel = questions.ask({ questions: [{ id: 'c1', question: 'Cancel me?', options: [{ label: 'OK' }] }] })
  const cancelExpectation = assert.rejects(askCancel, (error: unknown) => (error as { code?: string }).code === 'ASK_CANCELLED')
  const cancelState = await waitForState(first.origin, first.token, state => state.questions?.question.id === 'c1', 'cancellable question')
  const cancelKey = cancelState.questions!.key
  const cancelQuestion = await apiCall(first.origin, first.token, `/api/questions/${encodeURIComponent(cancelKey)}/cancel`, { method: 'POST', body: {} })
  check('question cancel is accepted', cancelQuestion.status === 202)
  await cancelExpectation
  check('cancelled question clears the snapshot', (await waitForState(first.origin, first.token, state => state.questions === null, 'cancelled question cleared')).questions === null)

  // ── 10. Approval bridge ───────────────────────────────────────────────────
  interface SettledApproval {
    outcome: PermissionOutcome
    decision?: PermissionDecision
  }
  const settled: SettledApproval[] = []
  const baseRequest = (requestId: string, overrides: Partial<PermissionRequestView> = {}): PermissionRequestView => ({
    requestId,
    toolName: 'Bash',
    displayName: 'Run command',
    title: 'Run a command in /tmp/demo',
    command: 'rm -rf build',
    reason: 'The command writes outside the workspace',
    description: 'Allows running shell commands',
    feedback: true,
    diffs: [{ path: 'src/app.ts', oldText: 'a', newText: 'b' }],
    locations: [{ path: 'src/app.ts', line: 12 }],
    options: [
      { id: 'yes', kind: 'allow-once' },
      { id: 'always', kind: 'allow-always', label: 'Always allow Bash' },
      { id: 'no', kind: 'reject' },
    ],
    ...overrides,
  })
  const park = (request: PermissionRequestView, session = 'session-12345678'): void => {
    approvals.park({
      sessionId: session,
      request,
      settle: (outcome: PermissionOutcome, decision?: PermissionDecision) => {
        settled.push({ outcome, ...(decision === undefined ? {} : { decision }) })
      },
    })
  }

  park(baseRequest('req-1'))
  const approvalState = await waitForState(first.origin, first.token, state => state.approvals !== null, 'pending approval')
  const approval = approvalState.approvals!
  check('approval snapshot carries prompt details and options', approval.toolName === 'Run command' && approval.title === 'Run a command in /tmp/demo'
    && approval.command === 'rm -rf build' && approval.reason?.includes('writes outside') === true
    && approval.feedback === true && approval.options.length === 3
    && approval.options[1]?.label === 'Always allow Bash')
  check('approval snapshot summarizes diffs and locations without raw file text', approval.diffSummary?.length === 1
    && approval.diffSummary[0]?.path === 'src/app.ts' && approval.diffSummary[0]?.change === 'edit'
    && approval.locations?.[0]?.line === 12)
  const approvalKey = approval.key
  const approvalStale = await apiCall(first.origin, first.token, '/api/approvals/stale-key', { method: 'POST', body: { outcome: 'allowed-once' } })
  check('stale approval keys are rejected without settling', approvalStale.status === 409 && errorCode(approvalStale) === 'stale' && settled.length === 0)
  const approvalBadOutcome = await apiCall(first.origin, first.token, `/api/approvals/${encodeURIComponent(approvalKey)}`, { method: 'POST', body: { outcome: 'maybe' } })
  check('unknown approval outcomes are rejected', approvalBadOutcome.status === 400 && errorCode(approvalBadOutcome) === 'invalid-outcome' && settled.length === 0)
  const approvalBadOption = await apiCall(first.origin, first.token, `/api/approvals/${encodeURIComponent(approvalKey)}`, { method: 'POST', body: { outcome: 'allowed-always', optionId: 'nope' } })
  check('unoffered approval options are rejected fail-closed', approvalBadOption.status === 400 && errorCode(approvalBadOption) === 'option-not-offered' && settled.length === 0)
  const allowed = await apiCall(first.origin, first.token, `/api/approvals/${encodeURIComponent(approvalKey)}`, { method: 'POST', body: { outcome: 'allowed-always', optionId: 'always' } })
  check('explicit allow-always settles the store', allowed.status === 202 && settled.length === 1
    && settled[0]?.outcome === 'allow-always' && settled[0]?.decision?.kind === 'allow-always'
    && settled[0]?.decision?.optionId === 'always' && settled[0]?.decision?.feedback === undefined)
  check('approval snapshot clears after the decision', (await waitForState(first.origin, first.token, state => state.approvals === null, 'approval cleared')).approvals === null)

  // suppressAlwaysAllow: the visible list drops allow-always and the API refuses it.
  settled.length = 0
  park(baseRequest('req-2', { suppressAlwaysAllow: true }))
  const suppressed = await waitForState(first.origin, first.token, state => state.approvals !== null, 'suppressed approval')
  const suppressedApproval = suppressed.approvals!
  check('suppressAlwaysAllow hides the optional persistent grant', suppressedApproval.options.length === 2
    && suppressedApproval.options.every(option => option.kind !== 'allow-always'))
  const suppressedAlways = await apiCall(first.origin, first.token, `/api/approvals/${encodeURIComponent(suppressedApproval.key)}`, { method: 'POST', body: { outcome: 'allowed-always', optionId: 'always' } })
  check('suppressed allow-always is refused before the store can fail open', suppressedAlways.status === 400
    && errorCode(suppressedAlways) === 'option-not-offered' && settled.length === 0)
  const once = await apiCall(first.origin, first.token, `/api/approvals/${encodeURIComponent(suppressedApproval.key)}`, { method: 'POST', body: { outcome: 'allowed-once', optionId: 'yes' } })
  check('allow-once still settles a suppressed prompt', once.status === 202 && settled[0]?.outcome === 'allow-once' && settled[0]?.decision?.kind === 'allow-once')
  await waitForState(first.origin, first.token, state => state.approvals === null, 'suppressed approval cleared')

  // Rejection with feedback.
  settled.length = 0
  park(baseRequest('req-3'))
  const thirdApproval = (await waitForState(first.origin, first.token, state => state.approvals !== null, 'feedback approval')).approvals!
  const rejected = await apiCall(first.origin, first.token, `/api/approvals/${encodeURIComponent(thirdApproval.key)}`, {
    method: 'POST',
    body: { outcome: 'rejected', optionId: 'no', feedback: '  use a safer path  ' },
  })
  check('rejection carries trimmed feedback back to the store', rejected.status === 202 && settled.length === 1
    && settled[0]?.outcome === 'rejected' && settled[0]?.decision?.kind === 'reject'
    && settled[0]?.decision?.message === 'use a safer path')
  await waitForState(first.origin, first.token, state => state.approvals === null, 'rejected approval cleared')

  // A decision with no body is refused; a valid body with a foreign origin is refused.
  park(baseRequest('req-4'))
  const fourthApproval = (await waitForState(first.origin, first.token, state => state.approvals !== null, 'fourth approval')).approvals!
  const foreignDecision = await rawRequest(first.port, {
    method: 'POST',
    path: `/api/approvals/${encodeURIComponent(fourthApproval.key)}`,
    headers: {
      Host: `127.0.0.1:${first.port}`,
      Origin: 'http://evil.example',
      Authorization: `Bearer ${first.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ outcome: 'allowed-once' }),
  })
  check('cross-origin approval decisions never reach the store', foreignDecision.status === 403 && settled.length === 1)
  await apiCall(first.origin, first.token, `/api/approvals/${encodeURIComponent(fourthApproval.key)}`, { method: 'POST', body: { outcome: 'rejected', optionId: 'no' } })
  await waitForState(first.origin, first.token, state => state.approvals === null, 'fourth approval cleared')

  // ── 11. Teardown, restart with a fresh token, and permanent dispose ───────
  check('stop reports the listener was running', (await panel.stop()) === true)
  check('status is null after stop', panel.status() === null)
  check('stop on a stopped panel is false', (await panel.stop()) === false)
  await assert.rejects(apiCall(first.origin, first.token, '/api/state'))
  const restarted = await panel.start()
  check('restart listens again', restarted.ok && typeof restarted.url === 'string')
  const second = parseToken(restarted.url!)
  check('restart rotates the access token and may change the port', second.token !== first.token)
  check('old token is rejected after restart', (await apiCall(second.origin, first.token, '/api/state')).status === 401)
  check('new token works after restart', (await apiCall(second.origin, second.token, '/api/state')).status === 200)
  await panel.dispose()
  check('dispose closes the listener', panel.status() === null)
  const afterDispose = await panel.start()
  check('start after dispose fails closed', afterDispose.ok === false && afterDispose.error === 'disposed')
  await assert.rejects(apiCall(second.origin, second.token, '/api/state'))
  await panel.dispose()
  check('dispose is idempotent', true)
} finally {
  if (previousSecret === undefined) delete process.env.DSH_ADE_TEST_SECRET
  else process.env.DSH_ADE_TEST_SECRET = previousSecret
  await panel.dispose()
}

console.log(`\nALL PASS (${passed} checks)`)
