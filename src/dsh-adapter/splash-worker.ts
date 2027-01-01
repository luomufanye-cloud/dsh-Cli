/**
 * Standalone child process that renders the raw boot splash at its own pace.
 * The main process can spend seconds in synchronous DSH module loading and
 * profile composition; a separate process keeps the animation at 30 fps and
 * writes through its own TTY stream, so Unicode half-blocks stay readable on
 * Windows consoles too. The parent stops it over IPC and waits for the final
 * alt-screen restore before mounting Ink.
 */
import { SPLASH_LEAVE_SEQUENCE, StartupSplashPainter } from '../startupSplash.js'

interface SplashChildConfig {
  readonly columns: number
  readonly rows: number
  readonly color: boolean
  readonly startedAt: number
  readonly intervalMs: number
}

const rawConfig = process.env.DSH_TUI_SPLASH_CHILD
if (rawConfig !== undefined && rawConfig !== '') {
  const config = JSON.parse(rawConfig) as SplashChildConfig
  const stdout = process.stdout
  const intervalMs = Math.max(8, Number.isFinite(config.intervalMs) ? config.intervalMs : 33)
  const painter = new StartupSplashPainter({ color: config.color })
  let active = true
  let timer: ReturnType<typeof setTimeout> | undefined
  let blocked = false

  const positive = (value: number | undefined, fallback: number): number =>
    typeof value === 'number' && value > 0 ? Math.floor(value) : fallback
  const currentSize = (): { columns: number; rows: number } => ({
    columns: positive(stdout.columns as number | undefined, config.columns),
    rows: positive(stdout.rows as number | undefined, config.rows),
  })

  function schedule(): void {
    if (!active || timer !== undefined) return
    timer = setTimeout(paint, intervalMs)
  }

  const paint = (): void => {
    timer = undefined
    if (!active || blocked) return
    let frame = ''
    try {
      frame = painter.paint(Date.now() - config.startedAt, currentSize())
    } catch {
      // Parent will restore the terminal.
      return
    }
    if (frame === '') {
      schedule()
      return
    }
    let ok = true
    try {
      ok = stdout.write(frame)
    } catch {
      ok = true
    }
    if (ok) {
      schedule()
      return
    }
    // A slow terminal (legacy Windows console, remote/ConPTY) must never build
    // a frame backlog: skip ticks until the stream drains, then paint the
    // current elapsed time instead of replaying stale frames.
    blocked = true
    const resume = (): void => {
      if (!active) return
      blocked = false
      schedule()
    }
    stdout.once('drain', resume)
    const fallback = setTimeout(() => {
      if (!active || !blocked) return
      try { stdout.removeListener('drain', resume) } catch { /* best effort */ }
      blocked = false
      schedule()
    }, Math.max(intervalMs * 4, 250))
    fallback.unref?.()
  }

  const finish = (): void => {
    if (!active) return
    active = false
    if (timer !== undefined) {
      clearTimeout(timer)
      timer = undefined
    }
    const stop = (): void => {
      try {
        process.send?.({ type: 'stopped' })
      } catch {
        // Parent already gone.
      }
      process.exit(0)
    }
    try {
      process.stdout.write(SPLASH_LEAVE_SEQUENCE, stop)
    } catch {
      stop()
    }
  }

  process.on('message', (message: unknown) => {
    if (message !== null && typeof message === 'object' && (message as { type?: unknown }).type === 'stop') finish()
  })
  process.on('disconnect', finish)
  process.on('SIGTERM', finish)
  process.on('SIGINT', finish)
  // Safety net: never leave a splash process alive if the parent wedges.
  const guard = setTimeout(() => process.exit(0), 30 * 60 * 1000)
  guard.unref?.()
  paint()
}
