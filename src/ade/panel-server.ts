/**
 * Opt-in local ADE panel for a running TUI session.
 *
 * The panel is a second, browser-based client over the SAME ChannelUi and
 * question/approval stores the TUI renders — it never owns agent state and
 * never re-implements projection. `node:http` is the only runtime dependency:
 *   GET  /            static panel page (strict CSP, no inline scripts)
 *   GET  /api/state   current session snapshot (plain JSON DTOs)
 *   GET  /api/events  SSE stream of snapshots, throttled to coalesce streaming
 *   POST /api/input   submit text (same path as the TUI composer)
 *   POST /api/steer   steer text into the running turn
 *   POST /api/cancel  abort the running turn
 *   POST /api/approvals/:key            explicit approval decision
 *   POST /api/questions/:key/answer     answer the active question
 *   POST /api/questions/:key/cancel     cancel the active question
 *
 * Security posture: listens on 127.0.0.1 only, binds a random 256-bit token
 * per start (sent as `Authorization: Bearer`; the page URL carries it in its
 * fragment), rejects foreign Host/Origin headers, never exposes credentials
 * or environment variables, and only settles approvals/questions when an
 * explicit API request names the current store snapshot key.
 */

import { randomBytes, timingSafeEqual } from 'node:crypto'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { visiblePermissionOptions, type PermissionPanelDecision, type PermissionPanelOutcome, type PermissionPanelSnapshot, type PermissionPanelSource } from '../channel/permissions.js'
import type { QuestionSelection, QuestionSnapshot } from '../channel/questions.js'
import type { ChatRow, ToolFileDiff } from '../adapter/ports/channel-view.js'
import { isEnvTruthy } from '../utils/envUtils.js'
import { PANEL_CSS, PANEL_HTML, PANEL_JS } from './panel-page.js'
import type { AdePanelHandle, AdePanelStartResult, AdePanelStatus } from './types.js'

const PROTOCOL = 1
const MAX_BODY_BYTES = 1024 * 1024
const MAX_ROWS = 250
const MAX_ROW_TEXT = 20000
const MAX_TOOL_TEXT = 6000
const MAX_DETAIL_TEXT = 20000
const MAX_QUESTION_TEXT = 8000
const MAX_FEEDBACK_TEXT = 4000
const MAX_DIFF_SUMMARY = 80
const DEFAULT_THROTTLE_MS = 110
const PING_INTERVAL_MS = 20000

/** Only the channel surface the panel reads or drives. */
export interface AdePanelChannel {
  readonly ready: boolean
  readonly startupFailure: string | undefined
  readonly status: string
  readonly working: boolean
  readonly cancelPending: boolean
  readonly sessionTitle: string
  readonly sessionId: string
  readonly agentId: string
  readonly sessionRef: { readonly backendId: string }
  readonly model: string
  readonly modelDisplay: string | undefined
  readonly provider: string
  readonly cwd: string
  readonly displayCwd: string
  readonly gitBranch: string | undefined
  readonly rows: readonly ChatRow[]
  readonly tokens: {
    readonly input: number
    readonly output: number
    readonly cacheRead: number
    readonly cacheWrite: number
  }
  readonly contextOccupancy: { readonly usedTokens: number; readonly contextWindow: number | undefined } | undefined
  readonly contextWindow: number | undefined
  readonly notifications: readonly {
    readonly id: number
    readonly text: string
    readonly color?: string
    readonly timeoutMs: number
  }[]
  readonly version: number
  subscribe(listener: () => void): () => void
  submit(text: string): void
  steer(text: string): void
  cancel(): void
}

/** Only the question-store surface the panel drives. */
export interface AdePanelQuestions {
  subscribe(listener: () => void): () => void
  getSnapshot(): QuestionSnapshot | null
  answerCurrent(selection: QuestionSelection): void
  cancelCurrent(): void
}

export interface AdePanelOptions {
  readonly channel: AdePanelChannel
  readonly questions: AdePanelQuestions
  readonly approvals: PermissionPanelSource
  /** Test seams: fixed token, port, and broadcast throttle. */
  readonly token?: string
  readonly port?: number
  readonly throttleMs?: number
  readonly log?: (message: string) => void
}

/** Whether the environment asks the interactive TUI to auto-start the panel. */
export function adePanelAutoStart(env: NodeJS.ProcessEnv = process.env): boolean {
  if (env.DSH_TUI_ADE !== undefined) return isEnvTruthy(env.DSH_TUI_ADE)
  return isEnvTruthy(env.DSH_TUI_PANEL)
}

class HttpError extends Error {
  readonly status: number
  readonly code: string
  constructor(status: number, code: string) {
    super(code)
    this.status = status
    this.code = code
  }
}

interface AdeRowTool {
  name: string
  status: string
  args?: string
  result?: string
  error?: string
  durationMs?: number
}

interface AdeRow {
  id: number
  kind: string
  text: string
  label?: string
  sender?: string
  streaming?: boolean
  time?: number
  folded?: boolean
  tool?: AdeRowTool
}

interface AdeDiffSummary {
  path: string
  change?: string
}

interface AdeApproval {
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
  matchedAskRule?: boolean
  feedback?: boolean
  locations?: { path: string; line?: number }[]
  diffSummary?: AdeDiffSummary[]
  options: { id: string; kind: string; label?: string }[]
}

interface AdeQuestion {
  key: string
  position: number
  total: number
  answered: number
  canGoBack: boolean
  canGoForward: boolean
  draft?: { selected: string[]; custom?: string }
  question: {
    id: string
    question: string
    purpose?: string
    header?: string
    detail?: string
    options?: { label: string; description?: string }[]
    multiSelect?: boolean
    intent?: unknown
    hideCustomInput?: boolean
    defaultSelected?: string[]
    link?: string
    secret?: true
  }
}

interface ActivePanel {
  readonly server: Server
  readonly port: number
  readonly token: string
  readonly url: string
  readonly startedAt: number
  readonly clients: Set<ServerResponse>
  readonly blocked: WeakSet<ServerResponse>
  readonly unsubscribes: (() => void)[]
  pingTimer: NodeJS.Timeout | undefined
  flushTimer: NodeJS.Timeout | undefined
  closed: boolean
}

function clip(value: string, max: number): string {
  return value.length <= max ? value : `${value.slice(0, max)}…`
}

function clipCodePoints(value: string, max: number): string {
  if (value.length <= max) return value
  return [...value].length <= max ? value : `${[...value].slice(0, max).join('')}…`
}

function mapRow(row: ChatRow): AdeRow {
  const mapped: AdeRow = { id: row.id, kind: row.kind, text: clip(row.text ?? '', MAX_ROW_TEXT) }
  if (row.label !== undefined) mapped.label = row.label
  if (row.sender !== undefined) mapped.sender = row.sender
  if (row.streaming === true) mapped.streaming = true
  if (row.time !== undefined) mapped.time = row.time
  if (row.folded === true) mapped.folded = true
  if (row.tool !== undefined) {
    const tool: AdeRowTool = { name: row.tool.name, status: row.tool.status }
    const args = row.tool.argsText || row.tool.argsFull || ''
    if (args !== '') tool.args = clip(args, MAX_TOOL_TEXT)
    const result = row.tool.resultText || row.tool.resultFull || ''
    if (result !== '') tool.result = clip(result, MAX_TOOL_TEXT)
    if (row.tool.errorText !== undefined && row.tool.errorText !== '') tool.error = clip(row.tool.errorText, MAX_TOOL_TEXT)
    if (row.tool.durationMs !== undefined) tool.durationMs = row.tool.durationMs
    mapped.tool = tool
  }
  return mapped
}

function diffChange(diff: ToolFileDiff): string | undefined {
  if ('patch' in diff) return diff.change
  return diff.oldText === null ? 'create' : 'edit'
}

function mapApproval(snapshot: PermissionPanelSnapshot): AdeApproval {
  const visible = visiblePermissionOptions(snapshot)
  const approval: AdeApproval = {
    key: snapshot.key,
    toolName: snapshot.toolName,
    agentId: snapshot.agentId,
    options: visible.map(option => ({
      id: option.id,
      kind: option.kind,
      ...(option.label === undefined ? {} : { label: option.label }),
    })),
  }
  const extra: Partial<AdeApproval> = {}
  if (snapshot.title !== undefined) extra.title = clip(snapshot.title, MAX_QUESTION_TEXT)
  if (snapshot.command !== undefined) extra.command = clip(snapshot.command, MAX_ROW_TEXT)
  if (snapshot.reason !== undefined) extra.reason = clip(snapshot.reason, MAX_QUESTION_TEXT)
  if (snapshot.description !== undefined) extra.description = clip(snapshot.description, MAX_QUESTION_TEXT)
  if (snapshot.blockedPath !== undefined) extra.blockedPath = clip(snapshot.blockedPath, 2000)
  if (snapshot.subagentId !== undefined) extra.subagentId = snapshot.subagentId
  if (snapshot.external === true) extra.external = true
  if (snapshot.defaultToNo === true) extra.defaultToNo = true
  if (snapshot.suppressAlwaysAllow === true) extra.suppressAlwaysAllow = true
  if (snapshot.matchedAskRule === true) extra.matchedAskRule = true
  if (snapshot.feedback === true) extra.feedback = true
  if (snapshot.locations !== undefined && snapshot.locations.length > 0) {
    extra.locations = snapshot.locations.slice(0, MAX_DIFF_SUMMARY).map(loc => ({
      path: loc.path,
      ...(loc.line === undefined ? {} : { line: loc.line }),
    }))
  }
  if (snapshot.diffs !== undefined && snapshot.diffs.length > 0) {
    const summary: AdeDiffSummary[] = []
    for (const diff of snapshot.diffs.slice(0, MAX_DIFF_SUMMARY)) {
      const change = diffChange(diff)
      summary.push({ path: diff.path, ...(change === undefined ? {} : { change }) })
    }
    extra.diffSummary = summary
  }
  return { ...approval, ...extra }
}

function mapQuestion(snapshot: QuestionSnapshot): AdeQuestion {
  const item = snapshot.question
  const mapped: AdeQuestion = {
    key: snapshot.key,
    position: snapshot.position,
    total: snapshot.total,
    answered: snapshot.answered,
    canGoBack: snapshot.canGoBack,
    canGoForward: snapshot.canGoForward,
    question: {
      id: item.id,
      question: clip(item.question, MAX_QUESTION_TEXT),
    },
  }
  if (snapshot.draft !== undefined) {
    mapped.draft = {
      selected: [...snapshot.draft.selected],
      ...(snapshot.draft.custom === undefined ? {} : { custom: clip(snapshot.draft.custom, MAX_QUESTION_TEXT) }),
    }
  }
  const q = mapped.question
  if (item.purpose !== undefined) q.purpose = item.purpose
  if (item.header !== undefined) q.header = clip(item.header, 2000)
  if (item.detail !== undefined) q.detail = clip(item.detail, MAX_DETAIL_TEXT)
  if (item.options !== undefined) {
    q.options = item.options.map(option => ({
      label: clip(option.label, MAX_QUESTION_TEXT),
      ...(option.description === undefined ? {} : { description: clip(option.description, MAX_QUESTION_TEXT) }),
    }))
  }
  if (item.multiSelect === true) q.multiSelect = true
  if (item.intent !== undefined) q.intent = item.intent
  if (item.hideCustomInput === true) q.hideCustomInput = true
  if (item.defaultSelected !== undefined) q.defaultSelected = [...item.defaultSelected]
  if (item.link !== undefined) q.link = item.link
  if (item.secret === true) q.secret = true
  return mapped
}

function buildState(panel: ActivePanel, channel: AdePanelChannel, questions: AdePanelQuestions, approvals: PermissionPanelSource): string | undefined {
  try {
    const questionSnapshot = questions.getSnapshot()
    const approvalSnapshot = approvals.getSnapshot()
    const rows = channel.rows
    const state = {
      protocol: PROTOCOL,
      server: { startedAt: panel.startedAt },
      channel: {
        ready: channel.ready,
        startupFailure: channel.startupFailure ?? null,
        status: channel.status,
        working: channel.working,
        cancelPending: channel.cancelPending,
        version: channel.version,
        sessionTitle: channel.sessionTitle,
        sessionId: channel.sessionId,
        agentId: channel.agentId,
        backendId: channel.sessionRef.backendId,
        model: channel.model,
        modelDisplay: channel.modelDisplay ?? null,
        provider: channel.provider,
        cwd: channel.cwd,
        displayCwd: channel.displayCwd,
        gitBranch: channel.gitBranch ?? null,
        tokens: {
          input: channel.tokens.input,
          output: channel.tokens.output,
          cacheRead: channel.tokens.cacheRead,
          cacheWrite: channel.tokens.cacheWrite,
        },
        contextOccupancy: channel.contextOccupancy === undefined
          ? null
          : {
              usedTokens: channel.contextOccupancy.usedTokens,
              contextWindow: channel.contextOccupancy.contextWindow ?? channel.contextWindow ?? null,
            },
        contextWindow: channel.contextWindow ?? null,
        notifications: channel.notifications.slice(-4).map(item => ({
          id: item.id,
          text: clip(item.text, 1000),
          ...(item.color === undefined ? {} : { color: item.color }),
          timeoutMs: item.timeoutMs,
        })),
        rowsTotal: rows.length,
        rows: rows.slice(-MAX_ROWS).map(mapRow),
      },
      questions: questionSnapshot === null ? null : mapQuestion(questionSnapshot),
      approvals: approvalSnapshot === null ? null : mapApproval(approvalSnapshot),
    }
    return JSON.stringify(state)
  } catch {
    return undefined
  }
}

function jsonHeaders(status: number, extra?: Record<string, string>): Record<string, string | number> {
  return {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    ...(extra ?? {}),
  }
}

function sendJson(res: ServerResponse, status: number, value: unknown, extra?: Record<string, string>): void {
  if (res.headersSent) {
    if (!res.writableEnded) res.end()
    return
  }
  const body = JSON.stringify(value)
  res.writeHead(status, {
    ...jsonHeaders(status, extra),
    'Content-Length': Buffer.byteLength(body),
  })
  res.end(body)
}

function sendError(res: ServerResponse, error: unknown): void {
  if (error instanceof HttpError) {
    sendJson(res, error.status, { error: error.code })
    return
  }
  if (res.headersSent) {
    if (!res.writableEnded) res.end()
    return
  }
  sendJson(res, 500, { error: 'internal' })
}

function sendText(res: ServerResponse, status: number, body: string, contentType: string, head: boolean): void {
  res.writeHead(status, {
    'Content-Type': contentType,
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    ...(contentType.startsWith('text/html')
      ? {
          'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
          'X-Frame-Options': 'DENY',
        }
      : {}),
  })
  res.end(head ? undefined : body)
}

function tokenMatches(provided: string, expected: string): boolean {
  const a = Buffer.from(provided)
  const b = Buffer.from(expected)
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

function safeDecode(value: string): string | undefined {
  try {
    return decodeURIComponent(value)
  } catch {
    return undefined
  }
}

function hostAllowed(req: IncomingMessage, port: number): boolean {
  const host = req.headers.host
  if (typeof host !== 'string' || host === '') return false
  const lower = host.toLowerCase()
  return lower === `127.0.0.1:${port}` || lower === `localhost:${port}`
}

function originAllowed(req: IncomingMessage, port: number): boolean {
  const origin = req.headers.origin
  if (origin === undefined) return true
  const lower = origin.toLowerCase()
  return lower === `http://127.0.0.1:${port}` || lower === `http://localhost:${port}`
}

function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const contentType = req.headers['content-type']
  if (typeof contentType !== 'string' || !contentType.toLowerCase().startsWith('application/json')) {
    return Promise.reject(new HttpError(415, 'json-required'))
  }
  return new Promise((resolve, reject) => {
    let size = 0
    let tooLarge = false
    const chunks: Buffer[] = []
    req.on('data', (chunk: Buffer) => {
      size += chunk.length
      if (size > MAX_BODY_BYTES) {
        if (!tooLarge) {
          tooLarge = true
          chunks.length = 0
          reject(new HttpError(413, 'body-too-large'))
        }
        return
      }
      if (!tooLarge) chunks.push(chunk)
    })
    req.on('end', () => {
      if (tooLarge) return
      const text = Buffer.concat(chunks).toString('utf8')
      if (text.trim() === '') {
        resolve({})
        return
      }
      try {
        const parsed: unknown = JSON.parse(text)
        if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
          reject(new HttpError(400, 'json-object-required'))
          return
        }
        resolve(parsed as Record<string, unknown>)
      } catch {
        reject(new HttpError(400, 'invalid-json'))
      }
    })
    req.on('error', () => {
      if (!tooLarge) reject(new HttpError(400, 'invalid-body'))
    })
  })
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readStringField(body: Record<string, unknown>, name: string, maxLength: number): string {
  const value = body[name]
  if (typeof value !== 'string') throw new HttpError(400, `invalid-${name}`)
  if (value.length > maxLength) throw new HttpError(400, `${name}-too-long`)
  return value
}

function readTextInput(body: Record<string, unknown>): string {
  const text = readStringField(body, 'text', 200_000)
  if (text.trim() === '') throw new HttpError(400, 'empty-text')
  return text
}

function assertAuthorized(req: IncomingMessage, panel: ActivePanel): void {
  const header = req.headers.authorization
  if (typeof header !== 'string' || !header.startsWith('Bearer ')) throw new HttpError(401, 'unauthorized')
  const provided = header.slice('Bearer '.length).trim()
  if (provided === '' || !tokenMatches(provided, panel.token)) throw new HttpError(401, 'unauthorized')
}

function writeSse(res: ServerResponse, event: string, data: string): boolean {
  if (res.writableEnded || res.destroyed) return false
  try {
    return res.write(`event: ${event}\ndata: ${data}\n\n`)
  } catch {
    return false
  }
}

function sendCurrentState(panel: ActivePanel, res: ServerResponse): void {
  const json = buildState(panel, panelChannel(panel), panelQuestions(panel), panelApprovals(panel))
  if (json === undefined) {
    if (res.headersSent) {
      writeSse(res, 'closed', '{}')
      res.end()
    } else {
      sendJson(res, 503, { error: 'unavailable' })
    }
    return
  }
  if (!writeSse(res, 'state', json)) {
    panel.clients.delete(res)
    if (!res.writableEnded) res.end()
  }
}

// The active panel secretly carries the stores it was started with; keeping
// them off the public request objects keeps the handler signatures small.
const panelContext = new WeakMap<ActivePanel, { channel: AdePanelChannel; questions: AdePanelQuestions; approvals: PermissionPanelSource; throttleMs: number }>()

function panelChannel(panel: ActivePanel): AdePanelChannel {
  const context = panelContext.get(panel)
  if (context === undefined) throw new Error('ade panel context missing')
  return context.channel
}

function panelQuestions(panel: ActivePanel): AdePanelQuestions {
  const context = panelContext.get(panel)
  if (context === undefined) throw new Error('ade panel context missing')
  return context.questions
}

function panelApprovals(panel: ActivePanel): PermissionPanelSource {
  const context = panelContext.get(panel)
  if (context === undefined) throw new Error('ade panel context missing')
  return context.approvals
}

function panelThrottle(panel: ActivePanel): number {
  const context = panelContext.get(panel)
  if (context === undefined) throw new Error('ade panel context missing')
  return context.throttleMs
}

function broadcastState(panel: ActivePanel): void {
  if (panel.closed || panel.clients.size === 0) return
  const json = buildState(panel, panelChannel(panel), panelQuestions(panel), panelApprovals(panel))
  if (json === undefined) return
  for (const res of [...panel.clients]) {
    if (panel.blocked.has(res)) continue
    if (!writeSse(res, 'state', json)) {
      panel.clients.delete(res)
      if (!res.writableEnded) res.end()
      continue
    }
    if (res.writableNeedDrain) {
      panel.blocked.add(res)
      res.once('drain', () => {
        panel.blocked.delete(res)
        if (!panel.closed && panel.clients.has(res)) sendCurrentState(panel, res)
      })
    }
  }
}

function scheduleBroadcast(panel: ActivePanel): void {
  if (panel.closed || panel.flushTimer !== undefined) return
  panel.flushTimer = setTimeout(() => {
    panel.flushTimer = undefined
    broadcastState(panel)
  }, panelThrottle(panel))
}

function parseApprovalKey(pathname: string): string | undefined {
  const match = /^\/api\/approvals\/([^/]+)$/u.exec(pathname)
  if (match === null) return undefined
  return safeDecode(match[1]!)
}

function parseQuestionRoute(pathname: string): { key: string; action: 'answer' | 'cancel' } | undefined {
  const match = /^\/api\/questions\/([^/]+)\/(answer|cancel)$/u.exec(pathname)
  if (match === null) return undefined
  const key = safeDecode(match[1]!)
  if (key === undefined) return undefined
  return { key, action: match[2] as 'answer' | 'cancel' }
}

function handleApproval(panel: ActivePanel, key: string, body: Record<string, unknown>): void {
  const approvals = panelApprovals(panel)
  const snapshot = approvals.getSnapshot()
  if (snapshot === null) throw new HttpError(404, 'no-approval')
  if (snapshot.key !== key) throw new HttpError(409, 'stale')
  const outcome = body.outcome
  if (outcome !== 'allowed-once' && outcome !== 'allowed-always' && outcome !== 'rejected') {
    throw new HttpError(400, 'invalid-outcome')
  }
  const visible = visiblePermissionOptions(snapshot)
  const optionIdRaw = body.optionId
  if (optionIdRaw !== undefined && typeof optionIdRaw !== 'string') throw new HttpError(400, 'invalid-option')
  const optionId = optionIdRaw as string | undefined
  let kind: PermissionPanelDecision['kind']
  let chosenId: string
  if (outcome === 'rejected') {
    kind = 'reject'
    const offered = visible.find(option => option.kind === 'reject' && (optionId === undefined || option.id === optionId))
    if (optionId !== undefined && offered === undefined) throw new HttpError(400, 'option-not-offered')
    chosenId = offered?.id ?? 'reject'
  } else {
    kind = outcome === 'allowed-once' ? 'allow-once' : 'allow-always'
    const offered = visible.find(option => option.kind === kind && (optionId === undefined || option.id === optionId))
    if (offered === undefined) throw new HttpError(400, 'option-not-offered')
    chosenId = offered.id
  }
  let feedback: string | undefined
  if (outcome === 'rejected' && snapshot.feedback === true && body.feedback !== undefined) {
    if (typeof body.feedback !== 'string') throw new HttpError(400, 'invalid-feedback')
    if (body.feedback.length > MAX_FEEDBACK_TEXT) throw new HttpError(400, 'feedback-too-long')
    const trimmed = body.feedback.trim()
    if (trimmed !== '') feedback = trimmed
  }
  const decision: PermissionPanelDecision = {
    optionId: chosenId,
    kind,
    key: snapshot.key,
    ...(feedback === undefined ? {} : { feedback }),
  }
  approvals.decide(outcome, decision)
  scheduleBroadcast(panel)
}

function questionHidesCustom(snapshot: QuestionSnapshot): boolean {
  const item = snapshot.question
  if (item.intent?.kind === 'approval') return true
  return item.hideCustomInput === true && (item.options?.length ?? 0) > 0
}

function handleQuestionAnswer(panel: ActivePanel, key: string, body: Record<string, unknown>): void {
  const questions = panelQuestions(panel)
  const snapshot = questions.getSnapshot()
  if (snapshot === null) throw new HttpError(404, 'no-question')
  if (snapshot.key !== key) throw new HttpError(409, 'stale')
  const item = snapshot.question
  const options = item.options ?? []
  const allowed = new Set(options.map(option => option.label))
  const rawSelected = body.selected
  if (rawSelected !== undefined && !Array.isArray(rawSelected)) throw new HttpError(400, 'invalid-selected')
  const selected = (rawSelected ?? []).map((entry) => {
    if (typeof entry !== 'string' || entry.length > MAX_QUESTION_TEXT) throw new HttpError(400, 'invalid-selected')
    return entry
  })
  if (selected.length > 1 && item.multiSelect !== true) throw new HttpError(400, 'invalid-selection')
  if (selected.some(label => !allowed.has(label))) throw new HttpError(400, 'invalid-selection')
  if (new Set(selected).size !== selected.length) throw new HttpError(400, 'invalid-selection')
  let custom: string | undefined
  if (body.custom !== undefined) {
    if (typeof body.custom !== 'string') throw new HttpError(400, 'invalid-custom')
    if ([...body.custom].length > 8000) throw new HttpError(400, 'custom-too-long')
    const trimmed = body.custom.trim()
    if (trimmed !== '') {
      if (questionHidesCustom(snapshot)) throw new HttpError(400, 'custom-not-allowed')
      custom = body.custom
    }
  }
  if (selected.length === 0 && custom === undefined) throw new HttpError(400, 'empty-answer')
  const selection: QuestionSelection = {
    selected,
    ...(custom === undefined ? {} : { custom }),
  }
  questions.answerCurrent(selection)
  scheduleBroadcast(panel)
}

function handleQuestionCancel(panel: ActivePanel, key: string): void {
  const questions = panelQuestions(panel)
  const snapshot = questions.getSnapshot()
  if (snapshot === null) throw new HttpError(404, 'no-question')
  if (snapshot.key !== key) throw new HttpError(409, 'stale')
  questions.cancelCurrent()
  scheduleBroadcast(panel)
}

async function handleRequest(panel: ActivePanel, req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!hostAllowed(req, panel.port)) throw new HttpError(403, 'forbidden')
  if (!originAllowed(req, panel.port)) throw new HttpError(403, 'forbidden')
  const url = new URL(req.url ?? '/', `http://127.0.0.1:${panel.port}`)
  const pathname = url.pathname
  const method = (req.method ?? 'GET').toUpperCase()
  const head = method === 'HEAD'

  if (pathname === '/' || pathname === '/index.html') {
    if (method !== 'GET' && !head) throw new HttpError(405, 'method-not-allowed')
    sendText(res, 200, PANEL_HTML, 'text/html; charset=utf-8', head)
    return
  }
  if (pathname === '/app.js') {
    if (method !== 'GET' && !head) throw new HttpError(405, 'method-not-allowed')
    sendText(res, 200, PANEL_JS, 'text/javascript; charset=utf-8', head)
    return
  }
  if (pathname === '/style.css') {
    if (method !== 'GET' && !head) throw new HttpError(405, 'method-not-allowed')
    sendText(res, 200, PANEL_CSS, 'text/css; charset=utf-8', head)
    return
  }
  if (pathname === '/favicon.ico') {
    res.writeHead(204, { 'Cache-Control': 'public, max-age=86400' })
    res.end()
    return
  }

  if (!pathname.startsWith('/api/')) throw new HttpError(404, 'not-found')
  assertAuthorized(req, panel)

  if (pathname === '/api/state') {
    if (method !== 'GET' && !head) throw new HttpError(405, 'method-not-allowed')
    const json = buildState(panel, panelChannel(panel), panelQuestions(panel), panelApprovals(panel))
    if (json === undefined) throw new HttpError(503, 'unavailable')
    res.writeHead(200, { ...jsonHeaders(200), 'Content-Length': Buffer.byteLength(json) })
    res.end(head ? undefined : json)
    return
  }

  if (pathname === '/api/events') {
    if (method !== 'GET') throw new HttpError(405, 'method-not-allowed')
    if (buildState(panel, panelChannel(panel), panelQuestions(panel), panelApprovals(panel)) === undefined) {
      throw new HttpError(503, 'unavailable')
    }
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    })
    res.flushHeaders?.()
    panel.clients.add(res)
    const cleanup = (): void => {
      panel.clients.delete(res)
      panel.blocked.delete(res)
    }
    req.on('close', cleanup)
    res.on('close', cleanup)
    res.on('error', cleanup)
    sendCurrentState(panel, res)
    return
  }

  if (pathname === '/api/input' || pathname === '/api/steer') {
    if (method !== 'POST') throw new HttpError(405, 'method-not-allowed')
    const body = await readJsonBody(req)
    const text = readTextInput(body)
    const channel = panelChannel(panel)
    if (channel.ready !== true || channel.status === 'disposed') throw new HttpError(409, 'not-ready')
    try {
      if (pathname === '/api/steer') channel.steer(text)
      else channel.submit(text)
    } catch {
      throw new HttpError(503, 'unavailable')
    }
    scheduleBroadcast(panel)
    sendJson(res, 202, { ok: true })
    return
  }

  if (pathname === '/api/cancel') {
    if (method !== 'POST') throw new HttpError(405, 'method-not-allowed')
    const length = req.headers['content-length']
    const hasBody = (length !== undefined && length !== '0') || req.headers['transfer-encoding'] !== undefined
    if (hasBody) await readJsonBody(req)
    const channel = panelChannel(panel)
    if (channel.ready !== true || channel.status === 'disposed') throw new HttpError(409, 'not-ready')
    try {
      channel.cancel()
    } catch {
      throw new HttpError(503, 'unavailable')
    }
    scheduleBroadcast(panel)
    sendJson(res, 202, { ok: true })
    return
  }

  const approvalKey = parseApprovalKey(pathname)
  if (approvalKey !== undefined) {
    if (method !== 'POST') throw new HttpError(405, 'method-not-allowed')
    const body = await readJsonBody(req)
    handleApproval(panel, approvalKey, body)
    sendJson(res, 202, { ok: true })
    return
  }

  const questionRoute = parseQuestionRoute(pathname)
  if (questionRoute !== undefined) {
    if (method !== 'POST') throw new HttpError(405, 'method-not-allowed')
    const body = await readJsonBody(req)
    if (questionRoute.action === 'answer') handleQuestionAnswer(panel, questionRoute.key, body)
    else handleQuestionCancel(panel, questionRoute.key)
    sendJson(res, 202, { ok: true })
    return
  }

  throw new HttpError(404, 'not-found')
}

function listen(server: Server, port: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const onError = (error: Error): void => {
      server.removeListener('listening', onListening)
      reject(error)
    }
    const onListening = (): void => {
      server.removeListener('error', onError)
      resolve()
    }
    server.once('error', onError)
    server.once('listening', onListening)
    server.listen(port, '127.0.0.1')
  })
}

function closePanel(panel: ActivePanel): Promise<void> {
  if (panel.closed) return Promise.resolve()
  panel.closed = true
  if (panel.flushTimer !== undefined) {
    clearTimeout(panel.flushTimer)
    panel.flushTimer = undefined
  }
  if (panel.pingTimer !== undefined) {
    clearInterval(panel.pingTimer)
    panel.pingTimer = undefined
  }
  for (const unsubscribe of panel.unsubscribes.splice(0)) {
    try { unsubscribe() } catch { /* teardown continues */ }
  }
  for (const client of [...panel.clients]) {
    try {
      if (!client.writableEnded) {
        client.write('event: closed\ndata: {}\n\n')
        client.end()
      }
    } catch { /* socket already gone */ }
  }
  panel.clients.clear()
  const closed = new Promise<void>(resolve => {
    try {
      panel.server.close(() => resolve())
    } catch {
      resolve()
    }
  })
  panel.server.closeIdleConnections?.()
  const forceTimer = setTimeout(() => {
    panel.server.closeAllConnections?.()
  }, 250)
  forceTimer.unref?.()
  return closed.finally(() => {
    clearTimeout(forceTimer)
  })
}

export function createAdePanel(options: AdePanelOptions): AdePanelHandle {
  const log = options.log ?? (() => undefined)
  const throttleMs = Math.max(0, Math.round(options.throttleMs ?? DEFAULT_THROTTLE_MS))
  const fixedToken = options.token
  const fixedPort = options.port ?? 0
  let active: ActivePanel | null = null
  let starting: Promise<AdePanelStartResult> | null = null
  let disposed = false
  let disposePromise: Promise<void> | null = null

  const start = (): Promise<AdePanelStartResult> => {
    if (disposed) return Promise.resolve({ ok: false, error: 'disposed' })
    if (active !== null) return Promise.resolve({ ok: true, url: active.url })
    if (starting !== null) return starting
    starting = (async (): Promise<AdePanelStartResult> => {
      const token = fixedToken ?? randomBytes(32).toString('base64url')
      let panel: ActivePanel | undefined
      const server = createServer((req, res) => {
        const current = active
        if (current === undefined || panel === undefined || current !== panel) {
          sendJson(res, 503, { error: 'unavailable' })
          return
        }
        void handleRequest(current, req, res).catch((error: unknown) => {
          if (!(error instanceof HttpError)) log(`ade panel request failed: ${error instanceof Error ? error.message : String(error)}`)
          sendError(res, error)
        })
      })
      server.on('clientError', (_error, socket) => {
        socket.destroy()
      })
      await listen(server, fixedPort)
      const address = server.address() as AddressInfo | string | null
      const port = typeof address === 'object' && address !== null ? address.port : fixedPort
      const url = `http://127.0.0.1:${port}/#token=${encodeURIComponent(token)}`
      panel = {
        server,
        port,
        token,
        url,
        startedAt: Date.now(),
        clients: new Set(),
        blocked: new WeakSet(),
        unsubscribes: [],
        pingTimer: undefined,
        flushTimer: undefined,
        closed: false,
      }
      const created = panel
      panelContext.set(created, {
        channel: options.channel,
        questions: options.questions,
        approvals: options.approvals,
        throttleMs,
      })
      try {
        const notify = (): void => scheduleBroadcast(created)
        created.unsubscribes.push(
          options.channel.subscribe(notify),
          options.questions.subscribe(notify),
          options.approvals.subscribe(notify),
        )
      } catch (error) {
        await closePanel(created)
        throw error
      }
      created.pingTimer = setInterval(() => {
        for (const client of [...created.clients]) {
          if (created.blocked.has(client)) continue
          try {
            if (!client.write(': ping\n\n')) continue
          } catch {
            created.clients.delete(client)
          }
        }
      }, PING_INTERVAL_MS)
      created.pingTimer.unref?.()
      if (disposed) {
        await closePanel(created)
        return { ok: false, error: 'disposed' }
      }
      active = created
      return { ok: true, url: created.url }
    })().catch((error: unknown) => ({
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    })).finally(() => {
      starting = null
    })
    return starting
  }

  const stop = async (): Promise<boolean> => {
    if (starting !== null) {
      try { await starting } catch { /* start already reports its failure */ }
    }
    const panel = active
    if (panel === null) return false
    active = null
    await closePanel(panel)
    return true
  }

  const status = (): AdePanelStatus | null => {
    if (active === null) return null
    return { url: active.url, port: active.port, startedAt: active.startedAt }
  }

  const dispose = (): Promise<void> => {
    if (disposePromise !== null) return disposePromise
    disposed = true
    disposePromise = (async () => {
      if (starting !== null) {
        try { await starting } catch { /* closed below if it somehow won */ }
      }
      const panel = active
      active = null
      if (panel !== null) await closePanel(panel)
    })()
    return disposePromise
  }

  return { start, stop, status, dispose }
}
