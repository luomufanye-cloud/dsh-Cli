/**
 * verify-startup-splash.ts — 全屏启动开屏动画回归。
 *
 * 覆盖：纯渲染帧（全尺寸/紧凑/极小终端、彩色与 NO_COLOR、时间推进产生动画）、
 * 鲸鱼姿态取样、触发条件（TTY、关闭环境变量、handoff/restart 跳过）、以及
 * 控制器生命周期（进入备用屏/隐藏光标/raw mode、任意键跳过、Ctrl+C、停止还原）。
 * Run: node --import tsx/esm scripts/verify-startup-splash.ts
 */
import {
  ensureStartupSplash,
  finishStartupSplash,
  renderStartupSplashFrame,
  shouldShowStartupSplash,
  splashWhaleRuns,
  splashWhalePose,
  StartupSplashPainter,
  startStartupSplash,
  startupSplashActive,
  startupSplashColorEnabled,
  startupSplashElapsedMs,
  startupSplashWasShown,
  STARTUP_SPLASH_DISABLE_ENV,
  type StartupSplashInputStream,
  type StartupSplashOutputStream,
} from '../src/startupSplash.js'

const ANSI = /\x1b\[[0-9;?]*[A-Za-z]/gu
let failures = 0
function check(name: string, ok: boolean, detail = ''): void {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${name}${detail === '' ? '' : `  (${detail})`}`)
  if (!ok) failures += 1
}
function visibleWidth(line: string): number {
  return line.replace(ANSI, '').length
}
function frameLines(frame: string): string[] {
  return frame.replace(/^\x1b\[H/u, '').split('\r\n')
}
/** Count visible spaces still painted with a non-default background (ghost pixels). */
function backgroundLeaks(frame: string): number {
  let background = false
  let leaks = 0
  for (let index = 0; index < frame.length;) {
    if (frame[index] === '\x1b' && frame[index + 1] === '[') {
      let end = index + 2
      while (end < frame.length && !/[A-Za-z]/u.test(frame[end]!)) end += 1
      const params = frame.slice(index + 2, end)
      const final = frame[end]
      if (final === 'm') {
        if (params === '' || params === '0') background = false
        else if (params.startsWith('48;')) background = true
      }
      index = end + 1
      continue
    }
    if (frame[index] === ' ' && background) leaks += 1
    index += 1
  }
  return leaks
}

// ── Trigger matrix ───────────────────────────────────────────────────────────
check('interactive TTY shows splash', shouldShowStartupSplash({}, true, true))
check('non-TTY stdout skips splash', !shouldShowStartupSplash({}, false, true))
check('non-TTY stdin skips splash', !shouldShowStartupSplash({}, true, false))
check('DSH_TUI_NO_SPLASH=1 skips splash', !shouldShowStartupSplash({ [STARTUP_SPLASH_DISABLE_ENV]: '1' }, true, true))
check('DSH_TUI_NO_SPLASH=true skips splash', !shouldShowStartupSplash({ [STARTUP_SPLASH_DISABLE_ENV]: 'true' }, true, true))
check('DSH_TUI_NO_SPLASH=0 keeps splash', shouldShowStartupSplash({ [STARTUP_SPLASH_DISABLE_ENV]: '0' }, true, true))
check('TERM=dumb skips splash', !shouldShowStartupSplash({ TERM: 'dumb' }, true, true))
check('handoff launch skips splash', !shouldShowStartupSplash({ DSH_TUI_HANDOFF_ACK_FD: '3' }, true, true))
check('restart child skips splash', !shouldShowStartupSplash({ DSH_TUI_RESTART_CHILD: '1' }, true, true))
check('NO_COLOR disables splash colors', !startupSplashColorEnabled({ NO_COLOR: '1' }) && startupSplashColorEnabled({}))
check('FORCE_COLOR=0 disables splash colors', !startupSplashColorEnabled({ FORCE_COLOR: '0' }))

// ── Whale pose sampler ──────────────────────────────────────────────────────
const poses = [0, 500, 1000, 2000, 2650, 3000, 5000].map(ms => splashWhalePose(ms))
check('whale pose changes over time', new Set(poses.map(pose => JSON.stringify(pose))).size > 2)
check('whale pose stays within layer bounds', poses.every(pose =>
  pose.tail >= 0 && pose.tail <= 4
  && pose.fin >= 0 && pose.fin <= 2
  && pose.spout >= 0 && pose.spout <= 6
  && pose.heart >= 0 && pose.heart <= 3 && pose.sleep === 0
  && typeof pose.blink === 'boolean'))
check('blink appears in the idle cycle', poses.some(pose => pose.blink))
check('heart pass appears in the idle cycle', poses.some(pose => pose.heart > 0))

const whaleRows = splashWhaleRuns(0, true)
check('whale runs produce 13 grouped color rows',
  whaleRows.length === 13
  && whaleRows.some(row => row.some(run => run.fg !== undefined && run.bg !== undefined))
  && whaleRows.some(row => row.some(run => run.bg === undefined && run.text.length > 1)))
check('monochrome whale runs carry no colors',
  splashWhaleRuns(0, false).every(row => row.every(run => run.fg === undefined && run.bg === undefined)))

// ── Frame rendering ─────────────────────────────────────────────────────────
const full = renderStartupSplashFrame({ columns: 120, rows: 40, elapsedMs: 0, color: true })
const fullLines = frameLines(full)
check('full frame starts at cursor home', full.startsWith('\x1b[H'))
check('full frame paints requested row count', fullLines.length === 40, `rows=${fullLines.length}`)
check('full frame keeps every line within columns', fullLines.every(line => visibleWidth(line) <= 120))
check('full frame uses color and whale half-blocks',
  full.includes('\x1b[38;2;') && full.includes('▀') && full.includes('\x1b[48;2;'))
check('full frame shows subtitle', full.includes('DeepSeek Harness terminal'))

const later = renderStartupSplashFrame({ columns: 120, rows: 40, elapsedMs: 700, color: true })
check('frame changes as time advances', later !== full)

const mono = renderStartupSplashFrame({ columns: 120, rows: 40, elapsedMs: 300, color: false })
check('monochrome frame has no truecolor codes', !mono.includes('\x1b[38;2;') && !mono.includes('\x1b[48;2;'))
check('monochrome frame still renders whale blocks', mono.includes('▀') || mono.includes('▄') || mono.includes('█'))

const compact = renderStartupSplashFrame({ columns: 60, rows: 20, elapsedMs: 200, color: true })
check('compact layout omits whale but keeps wordmark and subtitle',
  !compact.includes('▀') && compact.includes('DeepSeek Harness terminal') && compact.includes('\x1b[38;2;'))

const tiny = renderStartupSplashFrame({ columns: 30, rows: 6, elapsedMs: 200, color: true })
check('tiny layout paints title and indicator',
  tiny.replace(ANSI, '').includes('dsh-cli') && frameLines(tiny).length === 6)

const sizes: readonly [number, number][] = [[120, 40], [60, 20], [40, 10], [38, 7], [30, 6], [10, 4], [7, 2], [5, 1], [1, 1]]
let fits = true
let dimensions: string[] = []
for (const [columns, rows] of sizes) {
  for (const color of [true, false]) {
    const frame = renderStartupSplashFrame({ columns, rows, elapsedMs: 450, color })
    const lines = frameLines(frame)
    const widest = Math.max(...lines.map(visibleWidth))
    if (lines.length !== rows || widest > columns) {
      fits = false
      dimensions.push(`${columns}x${rows}:${lines.length}/${widest}`)
    }
  }
}
check('every terminal size stays within rows/columns', fits, dimensions.join(', '))

const indicatorAdvances = renderStartupSplashFrame({ columns: 120, rows: 40, elapsedMs: 0, color: false })
  !== renderStartupSplashFrame({ columns: 120, rows: 40, elapsedMs: 150, color: false })
check('indicator/whale animate on a monochrome terminal too', indicatorAdvances)
{
  let leaks = 0
  for (const elapsedMs of [0, 500, 1600, 2600, 3200]) {
    for (const [columns, rows] of [[120, 40], [80, 24], [60, 20], [30, 6]] as const) {
      leaks += backgroundLeaks(renderStartupSplashFrame({ columns, rows, elapsedMs, color: true }))
    }
  }
  check('transparent cells never inherit a whale background (no phantom colored blocks)', leaks === 0, `leaks=${leaks}`)
}

// ── Stateful differential painter ───────────────────────────────────────────
{
  const painter = new StartupSplashPainter({ color: true })
  const firstPaint = painter.paint(0, { columns: 120, rows: 40 })
  check('painter first frame homes, synchronizes and paints every row',
    firstPaint.startsWith('\x1b[H\x1b[?2026h')
    && firstPaint.endsWith('\x1b[?2026l')
    && (firstPaint.match(/\x1b\[0m\x1b\[K/gu)?.length ?? 0) === 40
    && !firstPaint.includes('\r\n')
    && firstPaint.includes('\x1b[1;1H'),
    `len=${firstPaint.length}`)
  check('painter skips an unchanged tick', painter.paint(0, { columns: 120, rows: 40 }) === '')
  const diffPaint = painter.paint(700, { columns: 120, rows: 40 })
  const diffRows = diffPaint.match(/\x1b\[0m\x1b\[K/gu)?.length ?? 0
  check('painter diff frame updates only changed rows inside synchronized output',
    diffPaint.startsWith('\x1b[?2026h') && diffPaint.endsWith('\x1b[?2026l')
    && diffRows > 0 && diffRows < 40
    && !diffPaint.includes('\r\n')
    && !diffPaint.includes('\x1b[2J'),
    `rows=${diffRows} len=${diffPaint.length}`)
  const resizedPaint = painter.paint(900, { columns: 80, rows: 24 })
  check('painter resize clears the old layout and repaints the new size',
    resizedPaint.startsWith('\x1b[H\x1b[?2026h\x1b[2J')
    && (resizedPaint.match(/\x1b\[0m\x1b\[K/gu)?.length ?? 0) === 24,
    `len=${resizedPaint.length}`)
  const monoPainter = new StartupSplashPainter({ color: false })
  const monoPaint = monoPainter.paint(0, { columns: 80, rows: 24 })
  check('monochrome painter emits no truecolor and still synchronizes',
    monoPaint.includes('\x1b[?2026h') && !monoPaint.includes('\x1b[38;2;') && !monoPaint.includes('\x1b[48;2;'))
}

// ── Controller lifecycle with fake streams/timers ───────────────────────────
interface FakeStreams {
  stdout: StartupSplashOutputStream & { columns: number; rows: number }
  stdin: StartupSplashInputStream & { rawMode: boolean; resumed: boolean; paused: boolean; listener?: (chunk: unknown) => void }
  writes: string[]
  rawCalls: boolean[]
}
function fakeStreams(columns = 100, rows = 30): FakeStreams {
  const writes: string[] = []
  const rawCalls: boolean[] = []
  const stdout: FakeStreams['stdout'] = {
    isTTY: true,
    columns,
    rows,
    write(chunk: string) {
      writes.push(chunk)
      return true
    },
  }
  const stdin: FakeStreams['stdin'] = {
    isTTY: true,
    isRaw: false,
    rawMode: false,
    resumed: false,
    paused: false,
    setRawMode(enabled: boolean) {
      rawCalls.push(enabled)
      stdin.rawMode = enabled
    },
    on(event: 'data', listener: (chunk: unknown) => void) {
      if (event === 'data') stdin.listener = listener
    },
    removeListener(event: 'data', listener: (chunk: unknown) => void) {
      if (event === 'data' && stdin.listener === listener) stdin.listener = undefined
    },
    resume() {
      stdin.resumed = true
    },
    pause() {
      stdin.paused = true
    },
  }
  return { stdout, stdin, writes, rawCalls }
}

const fake = fakeStreams()
let clock = 1000
let scheduled: (() => void) | undefined
let cancelled: unknown
let exitCode: number | undefined
const handle = startStartupSplash({
  env: { DSH_TUI_LANG: 'zh' },
  stdout: fake.stdout,
  stdin: fake.stdin,
  now: () => clock,
  schedule: tick => {
    scheduled = tick
    return 'timer'
  },
  cancel: timer => {
    cancelled = timer
  },
  exit: code => {
    exitCode = code
  },
})
check('start activates splash and takes over terminal',
  handle.active
  && fake.stdin.rawMode
  && fake.stdin.resumed
  && fake.writes[0]?.includes('\x1b[?1049h') === true
  && fake.writes[0]?.includes('\x1b[?25l') === true)
check('start paints the first frame immediately', fake.writes.length === 2 && fake.writes[1]?.startsWith('\x1b[H') === true)
const beforeTick = fake.writes.length
clock = 1250
scheduled?.()
check('scheduled paint writes a later frame', fake.writes.length === beforeTick + 1)
check('timer was scheduled', scheduled !== undefined)

fake.stdin.listener?.(Buffer.from('x'))
check('any key skips and restores terminal',
  !handle.active
  && !fake.stdin.rawMode
  && fake.stdin.paused
  && fake.stdin.listener === undefined
  && cancelled === 'timer'
  && fake.writes.at(-1)?.includes('\x1b[?1049l') === true
  && fake.writes.at(-1)?.includes('\x1b[?25h') === true)
handle.stop()
check('stop is idempotent', fake.writes.at(-1)?.includes('\x1b[?1049l') === true)

const ctrlC = fakeStreams()
let ctrlCExit: number | undefined
const ctrlCHandle = startStartupSplash({
  env: {},
  stdout: ctrlC.stdout,
  stdin: ctrlC.stdin,
  now: () => 0,
  schedule: () => 'timer',
  cancel: () => undefined,
  exit: code => {
    ctrlCExit = code
  },
})
ctrlC.stdin.listener?.(Buffer.from('\x03'))
check('Ctrl+C exits with 130 after restoring terminal',
  !ctrlCHandle.active && ctrlCExit === 130 && ctrlC.writes.at(-1)?.includes('\x1b[?1049l') === true)

const disabled = fakeStreams()
const disabledHandle = startStartupSplash({
  env: { [STARTUP_SPLASH_DISABLE_ENV]: '1' },
  stdout: disabled.stdout,
  stdin: disabled.stdin,
})
check('disabled splash writes nothing and leaves input untouched',
  !disabledHandle.active && disabled.writes.length === 0 && disabled.rawCalls.length === 0)

const processSplash = fakeStreams()
ensureStartupSplash({
  env: {},
  stdout: processSplash.stdout,
  stdin: processSplash.stdin,
  now: () => 0,
  schedule: () => 'timer',
  cancel: () => undefined,
})
check('process-wide ensureStartupSplash marks the splash as shown',
  startupSplashActive() && startupSplashWasShown() && processSplash.writes.length >= 2)
check('shared splash clock starts at zero or later', startupSplashElapsedMs() >= 0)
finishStartupSplash()
check('finishStartupSplash restores the terminal and settles',
  !startupSplashActive() && processSplash.writes.at(-1)?.includes('\x1b[?1049l') === true)

if (failures > 0) {
  console.log(`\n${failures} FAILURES`)
  process.exit(1)
}
console.log('\nALL PASS')
