/**
 * OpenFactory terminal handoff for `/factory`.
 *
 * OpenFactory (https://github.com/AgentlyLabs/OpenFactory) is an optional
 * external CLI, never imported here. Prefer an installed `openfactory` on PATH;
 * otherwise let `npx` fetch and run the published package. The child owns the
 * terminal while Ink is suspended by `runTerminalHandoff`, and the TUI restores
 * itself when the child exits (code 0 returns silently; the screen restores
 * either way).
 */
import { accessSync, constants, statSync } from 'node:fs'
import { delimiter, join } from 'node:path'
import type { TerminalCommandResult } from '../agent/backend.js'
import { splitCommandLine } from './commandLine.js'
import { runTerminalHandoff } from './terminalHandoff.js'

export const OPEN_FACTORY_PACKAGE = '@agentlylabs/openfactory'

export interface OpenFactoryInvocation {
  readonly command: string
  readonly args: readonly string[]
  readonly via: 'installed' | 'npx'
}

function isFile(path: string): boolean {
  try {
    return statSync(path).isFile()
  } catch {
    return false
  }
}

/**
 * Locate `openfactory` on PATH without spawning a shell. Windows checks
 * PATHEXT variants (npm's `.cmd` shim included); POSIX requires an executable
 * regular file.
 */
export function findOpenFactoryExecutable(
  env: NodeJS.ProcessEnv = process.env,
  platform: NodeJS.Platform = process.platform,
): string | undefined {
  const pathValue = env.PATH ?? env.Path ?? env.path ?? ''
  const dirs = pathValue.split(delimiter).filter(dir => dir !== '')
  if (platform === 'win32') {
    const extensions = (env.PATHEXT ?? '.COM;.EXE;.BAT;.CMD')
      .split(';')
      .map(ext => ext.trim())
      .filter(ext => ext !== '')
    for (const dir of dirs) {
      for (const ext of extensions) {
        for (const casing of new Set([ext, ext.toLowerCase()])) {
          const candidate = join(dir, `openfactory${casing}`)
          if (isFile(candidate)) return candidate
        }
      }
    }
    return undefined
  }
  for (const dir of dirs) {
    const candidate = join(dir, 'openfactory')
    if (!isFile(candidate)) continue
    try {
      accessSync(candidate, constants.X_OK)
      return candidate
    } catch {
      // A non-executable file on PATH is skipped; keep looking.
    }
  }
  return undefined
}

/** Pure invocation builder so the installed/npx split is testable without a TTY. */
export function buildOpenFactoryInvocation(
  rawInput: string,
  env: NodeJS.ProcessEnv = process.env,
  platform: NodeJS.Platform = process.platform,
): OpenFactoryInvocation {
  const args = splitCommandLine(rawInput)
  const installed = findOpenFactoryExecutable(env, platform)
  if (installed !== undefined) return { command: installed, args, via: 'installed' }
  return { command: 'npx', args: ['--yes', OPEN_FACTORY_PACKAGE, ...args], via: 'npx' }
}

export interface OpenFactoryHandoffResult extends TerminalCommandResult {
  readonly via: OpenFactoryInvocation['via']
}

export type OpenFactoryRunner = (request: {
  readonly command: string
  readonly args: readonly string[]
  readonly cwd: string
}) => Promise<TerminalCommandResult>

/** Suspend the TUI and run OpenFactory in `cwd`; resolves after the terminal is restored. */
export async function openOpenFactory(
  rawInput: string,
  cwd: string,
  options: {
    readonly env?: NodeJS.ProcessEnv
    readonly platform?: NodeJS.Platform
    readonly run?: OpenFactoryRunner
  } = {},
): Promise<OpenFactoryHandoffResult> {
  const env = options.env ?? process.env
  const platform = options.platform ?? process.platform
  const invocation = buildOpenFactoryInvocation(rawInput, env, platform)
  const run = options.run ?? runTerminalHandoff
  const result = await run({ command: invocation.command, args: invocation.args, cwd })
  return { ...result, via: invocation.via }
}
