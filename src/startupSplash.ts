/**
 * Full-screen boot splash, painted directly to the physical terminal before
 * Ink mounts. The splash takes over the alternate screen, hides the cursor and
 * raw-mode input echo, plays the pixel-whale + wordmark animation while the
 * host composes, then restores the terminal and lets the normal TUI render.
 *
 * It only runs on an interactive TTY with both stdin and stdout attached; the
 * launcher's kernel-switch handoff and `/restart` replacement skip it, and
 * `DSH_TUI_NO_SPLASH=1` turns it off for scripts or users who want the old
 * instant boot. Any key skips the animation; Ctrl+C exits cleanly.
 */
import { composeWhaleGrid, RESTING_POSE, type WhaleLayerPose } from './components/whaleLayers.js'
import { HANDOFF_ACK_FD_ENV } from './handoffAck.js'
import { spawn, type ChildProcess } from 'node:child_process'
import { fileURLToPath } from 'node:url'

export type SplashRgb = readonly [number, number, number]
type Rgb = SplashRgb

export interface StartupSplashOutputStream {
  readonly isTTY?: boolean
  readonly columns?: number
  readonly rows?: number
  write(chunk: string): unknown
}

export interface StartupSplashInputStream {
  readonly isTTY?: boolean
  readonly isRaw?: boolean
  setRawMode?(enabled: boolean): void
  on(event: 'data', listener: (chunk: unknown) => void): unknown
  removeListener(event: 'data', listener: (chunk: unknown) => void): unknown
  resume?(): void
  pause?(): void
}

export interface StartupSplashOptions {
  env?: NodeJS.ProcessEnv
  stdout?: StartupSplashOutputStream
  stdin?: StartupSplashInputStream
  useWorker?: boolean
  color?: boolean
  now?: () => number
  schedule?: (tick: () => void, intervalMs: number) => unknown
  cancel?: (handle: unknown) => void
  exit?: (code: number) => void
  frameIntervalMs?: number
}

export interface StartupSplashHandle {
  readonly active: boolean
  stop(): void
  stopAsync(): Promise<void>
}

export interface SplashFrameOptions {
  columns: number
  rows: number
  elapsedMs: number
  color: boolean
}

export const STARTUP_SPLASH_DISABLE_ENV = 'DSH_TUI_NO_SPLASH'

const ENTER_SEQUENCE = '\x1b[?1049h\x1b[?7l\x1b[?25l\x1b[2J\x1b[H'
export const SPLASH_LEAVE_SEQUENCE = '\x1b[?2026l\x1b[0m\x1b[?7h\x1b[?1049l\x1b[2J\x1b[H\x1b[?25h'
const LEAVE_SEQUENCE = SPLASH_LEAVE_SEQUENCE
const SYNC_BEGIN = '\x1b[?2026h'
const SYNC_END = '\x1b[?2026l'
const DEFAULT_FRAME_INTERVAL_MS = 33

const WHALE_WIDTH = 40
const WHALE_BODY_TOP: Rgb = [96, 146, 255]
const WHALE_BODY_BOTTOM: Rgb = [42, 88, 226]
const WHALE_BELLY_TOP: Rgb = [224, 244, 255]
const WHALE_BELLY_BOTTOM: Rgb = [158, 212, 255]
const WHALE_OUTLINE: Rgb = [40, 72, 162]
const colorCodeCache = new Map<string, { readonly fg: string; readonly bg: string }>()

const colorCodes = (rgb: Rgb): { readonly fg: string; readonly bg: string } => {
  const key = `${rgb[0]},${rgb[1]},${rgb[2]}`
  const cached = colorCodeCache.get(key)
  if (cached !== undefined) return cached
  const next = {
    fg: `\x1b[38;2;${rgb[0]};${rgb[1]};${rgb[2]}m`,
    bg: `\x1b[48;2;${rgb[0]};${rgb[1]};${rgb[2]}m`,
  }
  colorCodeCache.set(key, next)
  return next
}

const mixRgb = (from: Rgb, to: Rgb, amount: number): Rgb => {
  const t = Math.max(0, Math.min(1, amount))
  return [
    Math.round(from[0] + (to[0] - from[0]) * t),
    Math.round(from[1] + (to[1] - from[1]) * t),
    Math.round(from[2] + (to[2] - from[2]) * t),
  ]
}

const TAIL_CYCLE = [0, 1, 2, 3, 4, 3, 2, 1] as const
const FIN_CYCLE = [0, 1, 2, 1] as const

/** Layered whale pose for one splash frame: tail wag, fin flutter, spout, heart and blink. */
export function splashWhalePose(elapsedMs: number): WhaleLayerPose {
  const t = Math.max(0, elapsedMs)
  const tailStep = Math.floor(t / 110) % (TAIL_CYCLE.length + 2)
  const tail = TAIL_CYCLE[tailStep] ?? 0
  const fin = FIN_CYCLE[Math.floor(t / 130) % FIN_CYCLE.length] ?? 0
  const spoutCycle = t % 3000
  const spout = spoutCycle < 780 ? Math.min(6, Math.floor(spoutCycle / 110) + 1) : 0
  const heartCycle = t % 5600
  const heart = heartCycle >= 1600 && heartCycle < 2620
    ? Math.min(3, Math.floor((heartCycle - 1600) / 260) + 1)
    : 0
  const blinkCycle = t % 3200
  const blink = blinkCycle >= 2600 && blinkCycle < 2700
  return { ...RESTING_POSE, tail, fin, spout, heart, blink }
}

export interface SplashWhaleRun {
  readonly text: string
  readonly fg?: SplashRgb
  readonly bg?: SplashRgb
}

const quantizeChannel = (value: number): number => {
  const clamped = Math.max(0, Math.min(255, Math.round(value)))
  return Math.min(248, Math.round(clamped / 8) * 8)
}
const quantizeRgb = (rgb: Rgb): SplashRgb => [quantizeChannel(rgb[0]), quantizeChannel(rgb[1]), quantizeChannel(rgb[2])]

/** Smooth gradient, glossy sweep and gentle breathing applied to each whale pixel. */
const whalePixelColor = (char: string, x: number, y: number, elapsedMs: number): SplashRgb | undefined => {
  const vertical = Math.max(0, Math.min(1, y / 24))
  const sweepPeriod = 2200
  const sweep = ((elapsedMs % sweepPeriod) / sweepPeriod) * (WHALE_WIDTH + 28) - 14
  const diagonal = x + (24 - y) * 0.45
  const highlight = Math.max(0, 1 - Math.abs(diagonal - sweep) / 7)
  const pulse = 0.5 + 0.5 * Math.sin((elapsedMs / 900) * Math.PI * 2)
  let rgb: Rgb
  switch (char) {
    case 'D':
      rgb = mixRgb(WHALE_OUTLINE, [98, 146, 255], highlight * 0.28 + pulse * 0.1)
      break
    case 'B': {
      const base = mixRgb(WHALE_BODY_TOP, WHALE_BODY_BOTTOM, vertical * 0.9 + 0.05)
      rgb = mixRgb(base, [214, 242, 255], highlight * 0.46 + pulse * 0.08)
      break
    }
    case 'L': {
      const base = mixRgb(WHALE_BELLY_TOP, WHALE_BELLY_BOTTOM, vertical)
      rgb = mixRgb(base, [255, 255, 255], highlight * 0.36 + pulse * 0.06)
      break
    }
    case 'W':
      rgb = mixRgb([255, 255, 255], [196, 234, 255], (1 - highlight) * 0.18)
      break
    case 'H':
      rgb = mixRgb([255, 102, 170], [255, 206, 228], highlight * 0.35 + pulse * 0.22)
      break
    case 'Z':
      rgb = mixRgb([148, 178, 232], [216, 234, 255], highlight * 0.4)
      break
    default:
      return undefined
  }
  return quantizeRgb(rgb)
}

/**
 * Whale rows as grouped color runs (one row per terminal line, 13 rows): the
 * raw splash turns runs into ANSI, the React continuation renders them as Ink
 * spans, so both phases draw the identical whale. Runs are merged by style to
 * keep frame writes small and flicker-free at 30 fps.
 */
export function splashWhaleRuns(elapsedMs: number, color: boolean): readonly (readonly SplashWhaleRun[])[] {
  const grid = composeWhaleGrid(splashWhalePose(elapsedMs))
  const rows: (readonly SplashWhaleRun[])[] = []
  const same = (a: SplashRgb | undefined, b: SplashRgb | undefined): boolean =>
    a === undefined ? b === undefined : b !== undefined && a[0] === b[0] && a[1] === b[1] && a[2] === b[2]
  for (let y = 0; y < grid.length; y += 2) {
    const topRow = grid[y] ?? []
    const bottomRow = grid[y + 1] ?? []
    const runs: { text: string; fg?: SplashRgb; bg?: SplashRgb }[] = []
    const push = (char: string, fg?: SplashRgb, bg?: SplashRgb): void => {
      const last = runs.at(-1)
      if (last !== undefined && same(last.fg, fg) && same(last.bg, bg)) {
        last.text += char
        return
      }
      runs.push(bg === undefined ? (fg === undefined ? { text: char } : { text: char, fg }) : { text: char, fg, bg })
    }
    for (let x = 0; x < WHALE_WIDTH; x += 1) {
      const topChar = topRow[x] ?? '.'
      const bottomChar = bottomRow[x] ?? '.'
      if (!color) {
        const top = topChar !== '.' && topChar !== ' '
        const bottom = bottomChar !== '.' && bottomChar !== ' '
        push(top && bottom ? '█' : top ? '▀' : bottom ? '▄' : ' ')
        continue
      }
      const top = whalePixelColor(topChar, x, y, elapsedMs)
      const bottom = whalePixelColor(bottomChar, x, y + 1, elapsedMs)
      if (top !== undefined && bottom !== undefined) push('▀', top, bottom)
      else if (top !== undefined) push('▀', top)
      else if (bottom !== undefined) push('▄', bottom)
      else push(' ')
    }
    rows.push(runs)
  }
  return rows
}

const renderWhaleRows = (elapsedMs: number, color: boolean): string[] =>
  splashWhaleRuns(elapsedMs, color).map(runs => {
    if (!color) return runs.map(run => run.text).join('')
    let line = ''
    let styled = false
    for (const run of runs) {
      if (run.fg === undefined && run.bg === undefined) {
        // A transparent run after a colored cell must reset SGR first: its
        // spaces would otherwise inherit the previous background and paint
        // phantom colored pixels past the sprite (ghost/trail artifacts).
        if (styled) {
          line += '\x1b[0m'
          styled = false
        }
        line += run.text
        continue
      }
      line += '\x1b[0m'
      if (run.fg !== undefined) line += colorCodes(run.fg).fg
      if (run.bg !== undefined) line += colorCodes(run.bg).bg
      line += run.text
      styled = true
    }
    return `${line}\x1b[0m`
  })

const WORDMARK_TEXT = 'DSH CLI'
const WORDMARK_GLYPHS: Record<string, readonly string[]> = {
  D: ['████ ', '█   █', '█   █', '█   █', '████ '],
  S: ['████ ', '█    ', '████ ', '    █', '████ '],
  H: ['█   █', '█   █', '█████', '█   █', '█   █'],
  C: ['████ ', '█    ', '█    ', '█    ', '████ '],
  L: ['█    ', '█    ', '█    ', '█    ', '████ '],
  I: ['█████', '  █  ', '  █  ', '  █  ', '█████'],
  ' ': ['  ', '  ', '  ', '  ', '  '],
}
const WORDMARK_ROWS = 5
const WORDMARK_GRID: readonly string[] = (() => {
  const grid = Array.from({ length: WORDMARK_ROWS }, () => '')
  Array.from(WORDMARK_TEXT).forEach((char, index) => {
    const glyph = WORDMARK_GLYPHS[char] ?? WORDMARK_GLYPHS[' ']!
    for (let row = 0; row < WORDMARK_ROWS; row += 1) {
      if (index > 0) grid[row] += ' '
      grid[row] += glyph[row] ?? ''
    }
  })
  return grid
})()
const WORDMARK_WIDTH = Math.max(...WORDMARK_GRID.map(row => row.length))
const WORDMARK_START: Rgb = [78, 111, 255]
const WORDMARK_END: Rgb = [190, 225, 255]
export const SPLASH_WORDMARK_GRID: readonly string[] = WORDMARK_GRID
export const SPLASH_WORDMARK_WIDTH = WORDMARK_WIDTH

/** Truecolor for one wordmark cell at `elapsedMs` (matches the raw splash sweep). */
export function splashWordmarkColor(x: number, elapsedMs: number): SplashRgb {
  const period = 2000
  const sweep = ((elapsedMs % period) / period) * (WORDMARK_WIDTH + 16) - 8
  const base = mixRgb(WORDMARK_START, WORDMARK_END, WORDMARK_WIDTH <= 1 ? 0 : x / (WORDMARK_WIDTH - 1))
  const glow = Math.max(0, 1 - Math.abs(x - sweep) / 6)
  return glow > 0 ? mixRgb(base, [255, 255, 255], glow * 0.8) : base
}

/** Truecolor for one loading dot (matching the raw splash). */
export function splashIndicatorColor(active: boolean): SplashRgb {
  return mixRgb([78, 111, 255], [190, 225, 255], active ? 1 : 0.35)
}

const renderWordmarkRows = (elapsedMs: number, color: boolean): string[] => {
  if (!color) return [...WORDMARK_GRID]
  const period = 2000
  const sweep = ((elapsedMs % period) / period) * (WORDMARK_WIDTH + 16) - 8
  return WORDMARK_GRID.map(row => {
    let line = ''
    for (let x = 0; x < row.length; x += 1) {
      const char = row[x] ?? ' '
      if (char === ' ') {
        line += ' '
        continue
      }
      const base = mixRgb(WORDMARK_START, WORDMARK_END, WORDMARK_WIDTH <= 1 ? 0 : x / (WORDMARK_WIDTH - 1))
      const glow = Math.max(0, 1 - Math.abs(x - sweep) / 6)
      const rgb = glow > 0 ? mixRgb(base, [255, 255, 255], glow * 0.8) : base
      line += `${colorCodes(rgb).fg}${char}`
    }
    return `${line}\x1b[0m`
  })
}

export const SPLASH_TINY_TITLE = 'dsh-cli'
export const SPLASH_TINY_WIDTH = SPLASH_TINY_TITLE.length
const TINY_TITLE = SPLASH_TINY_TITLE
const TINY_WIDTH = SPLASH_TINY_WIDTH

/** Truecolor for one tiny-title cell at `elapsedMs`. */
export function splashTinyTitleColor(x: number, elapsedMs: number): SplashRgb {
  const period = 1600
  const sweep = ((elapsedMs % period) / period) * (TINY_WIDTH + 8) - 4
  const base = mixRgb(WORDMARK_START, WORDMARK_END, TINY_WIDTH <= 1 ? 0 : x / (TINY_WIDTH - 1))
  const glow = Math.max(0, 1 - Math.abs(x - sweep) / 2.5)
  return glow > 0 ? mixRgb(base, [255, 255, 255], glow * 0.8) : base
}
const renderTinyTitle = (elapsedMs: number, color: boolean): string => {
  if (!color) return TINY_TITLE
  const period = 1600
  const sweep = ((elapsedMs % period) / period) * (TINY_WIDTH + 8) - 4
  let line = ''
  for (let x = 0; x < TINY_TITLE.length; x += 1) {
    const base = mixRgb(WORDMARK_START, WORDMARK_END, TINY_WIDTH <= 1 ? 0 : x / (TINY_WIDTH - 1))
    const glow = Math.max(0, 1 - Math.abs(x - sweep) / 2.5)
    const rgb = glow > 0 ? mixRgb(base, [255, 255, 255], glow * 0.8) : base
    line += `${colorCodes(rgb).fg}${TINY_TITLE[x]}`
  }
  return `${line}\x1b[0m`
}

export const SPLASH_SUBTITLE_TEXT = 'dsh-Cli · DeepSeek Harness terminal'
export const SPLASH_SUBTITLE_WIDTH = SPLASH_SUBTITLE_TEXT.length
const SUBTITLE_TEXT = SPLASH_SUBTITLE_TEXT
const SUBTITLE_WIDTH = SPLASH_SUBTITLE_WIDTH
const renderSubtitle = (color: boolean): string =>
  color ? `\x1b[38;2;150;180;230m${SUBTITLE_TEXT}\x1b[0m` : SUBTITLE_TEXT

const renderIndicator = (elapsedMs: number, color: boolean, dots: number): { line: string; width: number } => {
  const count = Math.max(1, dots)
  let line = ''
  if (count === 1) {
    const char = Math.floor(elapsedMs / 140) % 2 === 0 ? '●' : '·'
    if (color) line = `${colorCodes([150, 200, 255]).fg}${char}\x1b[0m`
    else line = char
    return { line, width: 1 }
  }
  const active = Math.floor(elapsedMs / 140) % count
  for (let i = 0; i < count; i += 1) {
    const char = i === active ? '●' : '·'
    if (i > 0) line += ' '
    if (color) {
      const rgb = mixRgb([78, 111, 255], [190, 225, 255], i === active ? 1 : 0.35)
      line += `${colorCodes(rgb).fg}${char}`
    } else {
      line += char
    }
  }
  return { line: color ? `${line}\x1b[0m` : line, width: count * 2 - 1 }
}

interface ContentLine {
  readonly line: string
  readonly width: number
}

const centered = (lines: readonly ContentLine[], columns: number): string[] =>
  lines.map(item => {
    const padding = Math.max(0, Math.floor((columns - item.width) / 2))
    return `${' '.repeat(padding)}${item.line}`
  })

const buildSplashContent = (
  columns: number,
  rows: number,
  elapsedMs: number,
  color: boolean,
): string[] => {
  if (columns >= WHALE_WIDTH + 2 && rows >= 23) {
    const whale = renderWhaleRows(elapsedMs, color)
    const wordmark = renderWordmarkRows(elapsedMs, color)
    const subtitle = renderSubtitle(color)
    const indicator = renderIndicator(elapsedMs, color, columns >= 14 ? 5 : 1)
    return centered([
      ...whale.map(line => ({ line, width: WHALE_WIDTH })),
      { line: '', width: 0 },
      ...wordmark.map(line => ({ line, width: WORDMARK_WIDTH })),
      { line: '', width: 0 },
      { line: subtitle, width: SUBTITLE_WIDTH },
      { line: '', width: 0 },
      { line: indicator.line, width: indicator.width },
    ], columns)
  }
  if (columns >= WORDMARK_WIDTH && rows >= 7) {
    const wordmark = renderWordmarkRows(elapsedMs, color)
    const includeSubtitle = rows >= 9 && columns >= SUBTITLE_WIDTH
    const indicator = renderIndicator(elapsedMs, color, columns >= 13 ? 5 : 1)
    return centered([
      ...wordmark.map(line => ({ line, width: WORDMARK_WIDTH })),
      { line: '', width: 0 },
      ...(includeSubtitle ? [
        { line: renderSubtitle(color), width: SUBTITLE_WIDTH },
        { line: '', width: 0 },
      ] : []),
      { line: indicator.line, width: indicator.width },
    ], columns)
  }
  const indicator = renderIndicator(elapsedMs, color, 1)
  if (columns >= TINY_WIDTH && rows >= 3) {
    return centered([
      { line: renderTinyTitle(elapsedMs, color), width: TINY_WIDTH },
      { line: '', width: 0 },
      { line: indicator.line, width: indicator.width },
    ], columns)
  }
  if (columns >= TINY_WIDTH && rows >= 2) {
    return centered([
      { line: renderTinyTitle(elapsedMs, color), width: TINY_WIDTH },
      { line: indicator.line, width: indicator.width },
    ], columns)
  }
  return centered([{ line: indicator.line, width: indicator.width }], columns)
}

/** One complete full-screen splash frame, including the cursor-home prefix. */
export function renderStartupSplashFrame(options: SplashFrameOptions): string {
  const columns = Math.max(1, Math.floor(Number.isFinite(options.columns) ? options.columns : 80))
  const rows = Math.max(1, Math.floor(Number.isFinite(options.rows) ? options.rows : 24))
  const elapsedMs = Math.max(0, Number.isFinite(options.elapsedMs) ? options.elapsedMs : 0)
  const content = buildSplashContent(columns, rows, elapsedMs, options.color !== false)
  const top = Math.max(0, Math.floor((rows - content.length) / 2))
  let frame = '\x1b[H'
  for (let y = 0; y < rows; y += 1) {
    const index = y - top
    const line = index >= 0 && index < content.length ? content[index]! : ''
    frame += `${line}\x1b[K`
    if (y < rows - 1) frame += '\r\n'
  }
  return frame
}

const splashLines = (columns: number, rows: number, elapsedMs: number, color: boolean): string[] => {
  const content = buildSplashContent(columns, rows, elapsedMs, color)
  const top = Math.max(0, Math.floor((rows - content.length) / 2))
  const lines: string[] = []
  for (let y = 0; y < rows; y += 1) {
    const index = y - top
    lines.push(index >= 0 && index < content.length ? content[index]! : '')
  }
  return lines
}

/**
 * Stateful painter for the animated splash. Instead of rewriting every row on
 * every tick (which tears and leaves trails on slow Windows consoles), it
 * repaints only rows whose rendered content changed, positions them with
 * absolute cursor moves (no scrolling / autowrap edge cases), clears to end
 * of line after an SGR reset, and brackets each update in DEC synchronized
 * output. The first frame and any terminal resize repaint everything; an
 * unchanged tick returns '' so the caller can skip the write entirely.
 */
export class StartupSplashPainter {
  private previous: string[] | undefined
  private previousSize = ''
  private readonly color: boolean

  constructor(options: { readonly color?: boolean } = {}) {
    this.color = options.color !== false
  }

  paint(elapsedMs: number, size: { readonly columns: number; readonly rows: number }): string {
    const columns = Math.max(1, Math.floor(Number.isFinite(size.columns) ? size.columns : 80))
    const rows = Math.max(1, Math.floor(Number.isFinite(size.rows) ? size.rows : 24))
    const elapsed = Math.max(0, Number.isFinite(elapsedMs) ? elapsedMs : 0)
    const lines = splashLines(columns, rows, elapsed, this.color)
    const sizeKey = `${columns}x${rows}`
    const resized = this.previous !== undefined && this.previousSize !== sizeKey
    if (this.previous === undefined || resized) {
      let body = resized ? '\x1b[2J' : ''
      for (let y = 0; y < rows; y += 1) {
        body += `\x1b[${y + 1};1H${lines[y]}\x1b[0m\x1b[K`
      }
      this.previous = lines
      this.previousSize = sizeKey
      return `\x1b[H${SYNC_BEGIN}${body}${SYNC_END}`
    }
    let body = ''
    for (let y = 0; y < rows; y += 1) {
      if (lines[y] === this.previous[y]) continue
      body += `\x1b[${y + 1};1H${lines[y]}\x1b[0m\x1b[K`
    }
    this.previous = lines
    this.previousSize = sizeKey
    return body === '' ? '' : `${SYNC_BEGIN}${body}${SYNC_END}`
  }
}

export function startupSplashColorEnabled(env: NodeJS.ProcessEnv): boolean {
  if (env.NO_COLOR !== undefined && env.NO_COLOR !== '') return false
  if (env.FORCE_COLOR === '0') return false
  return true
}

const envDisabled = (value: string | undefined): boolean => {
  if (value === undefined) return false
  const normalized = value.trim().toLowerCase()
  return normalized === '1' || normalized === 'true' || normalized === 'yes' || normalized === 'on'
}

export function shouldShowStartupSplash(
  env: NodeJS.ProcessEnv,
  stdoutIsTTY: boolean,
  stdinIsTTY: boolean,
): boolean {
  if (stdoutIsTTY !== true || stdinIsTTY !== true) return false
  if (envDisabled(env[STARTUP_SPLASH_DISABLE_ENV])) return false
  if (env.TERM === 'dumb') return false
  if (env[HANDOFF_ACK_FD_ENV] !== undefined) return false
  if (env.DSH_TUI_RESTART_CHILD === '1') return false
  return true
}

/**
 * Reads the physical terminal size. The splash runs before Ink mounts, so there
 * is no container size yet; this is one of the few allowed physical reads
 * (registered in verify-terminal-size-source.mjs).
 */
const positiveDimension = (value: number | undefined, fallback: number): number =>
  typeof value === 'number' && value > 0 ? value : fallback
const readTerminalSize = (stdout: StartupSplashOutputStream): { columns: number; rows: number } => ({
  columns: positiveDimension(stdout.columns, 80),
  rows: positiveDimension(stdout.rows, 24),
})

const inactiveHandle = (): StartupSplashHandle => ({
  active: false,
  stop: () => undefined,
  stopAsync: () => Promise.resolve(),
})

let skipHandler: (() => void) | undefined

/** The deferred-screen owner: called when the user skips the splash with a key. */
export function setStartupSplashSkipHandler(handler: (() => void) | undefined): void {
  skipHandler = handler
}

/**
 * Starts the full-screen splash on the given streams (defaults to the real
 * process streams). Returns a handle that is inactive when the launch is not
 * an interactive TTY or the splash is disabled.
 */
export function startStartupSplash(options: StartupSplashOptions = {}): StartupSplashHandle {
  const env = options.env ?? process.env
  const stdout = options.stdout ?? process.stdout
  const stdin = options.stdin ?? (process.stdin as unknown as StartupSplashInputStream)
  if (!shouldShowStartupSplash(env, stdout.isTTY === true, stdin.isTTY === true)) {
    return inactiveHandle()
  }
  let active = true
  let rawEnabled = false
  let timer: unknown
  let child: ChildProcess | undefined
  let childStopRequested = false
  let childStopPromise: Promise<void> | undefined
  let settleChildStop: (() => void) | undefined
  const previousRaw = stdin.isRaw === true
  const now = options.now ?? (() => Date.now())
  const color = options.color ?? startupSplashColorEnabled(env)
  const painter = new StartupSplashPainter({ color })
  const schedule = options.schedule ?? ((tick, ms) => setInterval(tick, ms))
  const cancel = options.cancel ?? (handle => clearInterval(handle as ReturnType<typeof setInterval>))
  const exit = options.exit ?? (code => process.exit(code))
  const frameIntervalMs = options.frameIntervalMs ?? DEFAULT_FRAME_INTERVAL_MS
  const startedAt = now()
  const startedWall = Date.now()
  const useWorker = options.useWorker ?? (
    options.stdout === undefined
    && options.stdin === undefined
    && import.meta.url.endsWith('.js')
  )

  function requestChildStop(): Promise<void> {
    if (childStopPromise !== undefined) return childStopPromise
    childStopPromise = new Promise<void>(resolve => {
      let settled = false
      const done = (): void => {
        if (settled) return
        settled = true
        resolve()
      }
      settleChildStop = done
      const timer = setTimeout(() => {
        // Never let a wedged frame writer overlap the Ink UI: hard-stop the
        // child before the caller mounts the first screen.
        try {
          if (child !== undefined && child.exitCode === null) child.kill()
        } catch {
          // Already gone.
        }
        done()
      }, 1200)
      timer.unref?.()
      if (child === undefined || child.exitCode !== null) {
        done()
        return
      }
      childStopRequested = true
      try {
        if (child.connected) child.send({ type: 'stop' })
        else child.kill()
      } catch {
        try { child.kill() } catch { /* already gone */ }
        done()
      }
    })
    return childStopPromise
  }

  function cleanupCore(): void {
    if (child !== undefined) {
      void requestChildStop()
      const toKill = child
      const killTimer = setTimeout(() => {
        if (toKill.exitCode === null) {
          try { toKill.kill() } catch { /* already gone */ }
        }
      }, 800)
      killTimer.unref?.()
    }
    if (timer !== undefined) {
      try {
        cancel(timer)
      } catch {
        // Cancelling a fake/unref'd timer is best effort.
      }
      timer = undefined
    }
    try {
      stdin.removeListener('data', onData)
    } catch {
      // A test double or closed stream may not support removeListener.
    }
    if (typeof stdin.pause === 'function') {
      try {
        stdin.pause()
      } catch {
        // Best effort.
      }
    }
    if (rawEnabled && typeof stdin.setRawMode === 'function') {
      try {
        stdin.setRawMode(previousRaw)
      } catch {
        // Best effort.
      }
    }
    rawEnabled = false
    process.removeListener('exit', onExit)
  }

  function stop(): void {
    if (!active) return
    active = false
    const hadChild = child !== undefined
    cleanupCore()
    if (!hadChild) {
      try {
        stdout.write(LEAVE_SEQUENCE)
      } catch {
        // Best effort terminal restore.
      }
    }
  }

  async function stopAsync(): Promise<void> {
    const wasActive = active
    if (active) {
      active = false
      const hadChild = child !== undefined
      cleanupCore()
      if (!hadChild) {
        try {
          stdout.write(LEAVE_SEQUENCE)
        } catch {
          // Best effort terminal restore.
        }
      }
    }
    if (childStopPromise !== undefined) {
      await childStopPromise
    } else if (wasActive && child !== undefined) {
      await requestChildStop()
    }
  }

  function onData(chunk: unknown): void {
    if (!active) return
    const text = typeof chunk === 'string'
      ? chunk
      : chunk instanceof Uint8Array
        ? Buffer.from(chunk).toString('utf8')
        : String(chunk)
    stop()
    if (text.includes('\x03')) exit(130)
    else skipHandler?.()
  }

  function onExit(): void {
    stop()
  }

  function paint(): void {
    if (!active) return
    const size = readTerminalSize(stdout)
    const elapsedMs = now() - startedAt
    try {
      const frame = painter.paint(elapsedMs, size)
      if (frame !== '') stdout.write(frame)
    } catch {
      // A broken pipe/terminal must never block boot.
    }
  }

  function startMainTimer(): void {
    if (!active || timer !== undefined) return
    timer = schedule(paint, frameIntervalMs)
  }

  process.once('exit', onExit)
  if (!previousRaw && typeof stdin.setRawMode === 'function') {
    try {
      stdin.setRawMode(true)
      rawEnabled = true
    } catch {
      // Without raw mode, keystrokes echo; still better than skipping the splash.
    }
  }
  try {
    stdout.write(ENTER_SEQUENCE)
  } catch {
    // Best effort.
  }
  stdin.on('data', onData)
  if (typeof stdin.resume === 'function') {
    try {
      stdin.resume()
    } catch {
      // Best effort.
    }
  }
  paint()
  if (useWorker) {
    try {
      const size = readTerminalSize(stdout)
      const workerPath = fileURLToPath(new URL('../dsh-adapter/splash-worker.js', import.meta.url))
      child = spawn(process.execPath, [workerPath], {
        stdio: ['ignore', 'inherit', 'inherit', 'ipc'],
        env: {
          ...process.env,
          DSH_TUI_SPLASH_CHILD: JSON.stringify({
            columns: size.columns,
            rows: size.rows,
            color,
            startedAt: startedWall,
            intervalMs: frameIntervalMs,
          }),
        },
      })
      const toStop = child
      child.on('message', (message: unknown) => {
        if (message !== null && typeof message === 'object' && (message as { type?: unknown }).type === 'stopped') {
          settleChildStop?.()
        }
      })
      child.on('error', () => {
        if (active && !childStopRequested) startMainTimer()
        settleChildStop?.()
      })
      child.on('exit', () => {
        if (active && !childStopRequested) startMainTimer()
        settleChildStop?.()
        if (child === toStop) child = undefined
      })
    } catch {
      child = undefined
      startMainTimer()
    }
  } else {
    timer = schedule(paint, frameIntervalMs)
  }

  return {
    get active() {
      return active
    },
    stop,
    stopAsync,
  }
}

let appSplash: StartupSplashHandle | undefined
let appSplashSettled = false
const SPLASH_SHOWN_KEY = Symbol.for('@deepseek-harness-tui/dsh-tui:startup-splash-shown')
const SPLASH_STARTED_KEY = Symbol.for('@deepseek-harness-tui/dsh-tui:startup-splash-started')
const splashHost = globalThis as typeof globalThis & {
  [SPLASH_SHOWN_KEY]?: boolean
  [SPLASH_STARTED_KEY]?: number
}

/** Start the one process-wide boot splash. Idempotent across recompose mounts. */
export function ensureStartupSplash(options: StartupSplashOptions = {}): void {
  if (appSplashSettled || appSplash !== undefined) return
  const handle = startStartupSplash(options)
  if (!handle.active) {
    appSplashSettled = true
    return
  }
  splashHost[SPLASH_SHOWN_KEY] = true
  splashHost[SPLASH_STARTED_KEY] = Date.now()
  appSplash = handle
}

/** Stop and restore the terminal; called once before the first TUI render. */
export function finishStartupSplash(): void {
  appSplashSettled = true
  const handle = appSplash
  appSplash = undefined
  handle?.stop()
}

/** Async finish for the first-screen mount: waits for worker stdout writes to flush before restoring. */
export async function finishStartupSplashAsync(): Promise<void> {
  appSplashSettled = true
  const handle = appSplash
  appSplash = undefined
  if (handle !== undefined) await handle.stopAsync()
}

/** Whether the process-wide splash is currently owning the terminal. */
export function startupSplashActive(): boolean {
  return appSplash?.active === true
}

/** Whether this process ever showed the raw boot splash (the React loading screen continues it). */
export function startupSplashWasShown(): boolean {
  return splashHost[SPLASH_SHOWN_KEY] === true
}

/** Milliseconds since the raw splash started, shared across the hand-off to React. */
export function startupSplashElapsedMs(): number {
  const startedAt = splashHost[SPLASH_STARTED_KEY]
  return typeof startedAt === 'number' ? Math.max(0, Date.now() - startedAt) : 0
}
