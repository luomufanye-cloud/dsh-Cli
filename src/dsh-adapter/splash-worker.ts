/**
 * Standalone child process that renders the raw boot splash at its own pace.
 * The main process can spend seconds in synchronous DSH module loading and
 * profile composition; a separate process keeps the animation at 30 fps and
 * writes through its own TTY stream, so Unicode half-blocks stay readable on
 * Windows consoles too. The parent stops it over IPC and waits for the final
 * alt-screen restore before mounting Ink.
 */
import { renderStartupSplashFrame, SPLASH_LEAVE_SEQUENCE } from '../startupSplash.js'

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
  let active = true
  let timer: ReturnType<typeof setInterval> | undefined

  const paint = (): void => {
    if (!active) return
    try {
      process.stdout.write(renderStartupSplashFrame({
        columns: config.columns,
        rows: config.rows,
        elapsedMs: Date.now() - config.startedAt,
        color: config.color,
      }))
    } catch {
      // Parent will restore the terminal.
    }
  }

  const finish = (): void => {
    if (!active) return
    active = false
    if (timer !== undefined) {
      clearInterval(timer)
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
  timer = setInterval(paint, config.intervalMs)
}
