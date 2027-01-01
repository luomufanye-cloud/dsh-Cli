/**
 * verify-openfactory-integration.ts — `/factory` 终端交接与 OpenFactory 命令构建回归。
 *
 * 覆盖：
 *   1. PATH 上已安装的 openfactory 解析（POSIX 可执行文件跳过不可执行项、
 *      Windows PATHEXT 变体）；
 *   2. 安装时直接调用、未安装时回退 `npx --yes @agentlylabs/openfactory`，
 *      参数经 splitCommandLine 保留引号语义；
 *   3. openOpenFactory 通过注入 runner 把 command/args/cwd 交给终端交接，
 *      结果与失败原因原样返回；
 *   4. `/factory` 已登记为所有后端可用的本地命令且带中文描述。
 *
 * 不启动真实 OpenFactory、不访问网络。
 * Run: node --import tsx/esm scripts/verify-openfactory-integration.ts
 */
import assert from 'node:assert/strict'
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import {
  OPEN_FACTORY_PACKAGE,
  buildOpenFactoryInvocation,
  findOpenFactoryExecutable,
  openOpenFactory,
} from '../src/utils/openFactory.js'
import { LOCAL_COMMANDS, localCommandRequirement, localizedDescription, supportedLocalCommandNames } from '../src/commands.js'
import { setLang } from '../src/i18n.js'

let passed = 0
function check(label: string, condition: boolean, detail?: unknown): void {
  assert.ok(condition, detail === undefined ? label : `${label}: ${JSON.stringify(detail)}`)
  passed += 1
  console.log(`PASS ${label}`)
}

const root = mkdtempSync(join(tmpdir(), 'verify-openfactory-'))
try {
  const emptyDir = join(root, 'empty')
  const binA = join(root, 'bin-a')
  const binB = join(root, 'bin-b')
  for (const dir of [emptyDir, binA, binB]) mkdirSync(dir, { recursive: true })
  const posixBin = join(binA, 'openfactory')
  writeFileSync(posixBin, '#!/bin/sh\nexit 0\n')
  const posixEnv = { PATH: [emptyDir, binA].join(delimiter), PATHEXT: '' }

  // 1. 安装检测
  if (process.platform !== 'win32') {
    chmodSync(posixBin, 0o644)
    check('a non-executable POSIX openfactory is skipped',
      findOpenFactoryExecutable(posixEnv, 'linux') === undefined)
    chmodSync(posixBin, 0o755)
    check('an executable POSIX openfactory on PATH is found',
      findOpenFactoryExecutable(posixEnv, 'linux') === posixBin)
  }

  const winBin = join(binB, 'openfactory.cmd')
  writeFileSync(winBin, '@echo off\r\nexit /b 0\r\n')
  const winEnv = { PATH: [emptyDir, binB].join(delimiter), PATHEXT: '.COM;.EXE;.BAT;.CMD' }
  check('Windows finds the npm openfactory.cmd shim through PATHEXT',
    findOpenFactoryExecutable(winEnv, 'win32')?.toLowerCase() === winBin.toLowerCase())
  check('Windows skips directories that hold no openfactory shim',
    findOpenFactoryExecutable({ PATH: emptyDir, PATHEXT: '.CMD' }, 'win32') === undefined)

  // 2. 调用构建（已安装 / npx 回退）
  const installed = buildOpenFactoryInvocation('open --json "my project"', posixEnv, 'linux')
  check('installed invocation uses the absolute executable',
    installed.via === 'installed' && installed.command === posixBin, installed)
  check('installed invocation preserves quoted arguments',
    JSON.stringify(installed.args) === JSON.stringify(['open', '--json', 'my project']), installed.args)

  const fallback = buildOpenFactoryInvocation('needs "a b"', { PATH: emptyDir }, 'linux')
  check('missing installation falls back to npx',
    fallback.via === 'npx' && fallback.command === 'npx', fallback)
  check('npx fallback targets the published OpenFactory package',
    JSON.stringify(fallback.args) === JSON.stringify(['--yes', OPEN_FACTORY_PACKAGE, 'needs', 'a b']), fallback.args)

  // 3. 交接调用与结果透传
  const requests: { command: string; args: readonly string[]; cwd: string }[] = []
  const ok = await openOpenFactory('check --json', '/tmp/project', {
    env: posixEnv,
    platform: 'linux',
    run: async request => {
      requests.push(request)
      return { code: 0, signal: null }
    },
  })
  check('openOpenFactory hands the invocation and cwd to the runner',
    requests.length === 1 && requests[0]?.command === posixBin
    && JSON.stringify(requests[0]?.args) === JSON.stringify(['check', '--json'])
    && requests[0]?.cwd === '/tmp/project', requests)
  check('successful handoff returns the runner outcome and source',
    ok.code === 0 && ok.via === 'installed', ok)

  const failed = await openOpenFactory('', '/tmp/project', {
    env: { PATH: emptyDir },
    platform: 'linux',
    run: async () => ({ code: null, signal: null }),
  })
  check('failed handoff preserves the null outcome for UI feedback',
    failed.code === null && failed.signal === null && failed.via === 'npx', failed)

  const exited = await openOpenFactory('', '/tmp/project', {
    env: posixEnv,
    platform: 'linux',
    run: async () => ({ code: 7, signal: null }),
  })
  check('non-zero exit is reported to the UI', exited.code === 7 && exited.via === 'installed', exited)

  // 4. 命令目录与可见性
  const factory = LOCAL_COMMANDS.find(command => command.name === 'factory')
  check('/factory is registered in LOCAL_COMMANDS', factory !== undefined)
  check('/factory works on every backend',
    localCommandRequirement('factory') === 'any'
    && supportedLocalCommandNames({ dsh: false, has: () => false }).includes('factory'))
  setLang('zh')
  check('/factory has a Chinese description',
    localizedDescription(factory!).includes('OpenFactory'), localizedDescription(factory!))
  setLang('en')
} finally {
  rmSync(root, { recursive: true, force: true })
}
console.log(`\nALL PASS (${passed} checks)`)
