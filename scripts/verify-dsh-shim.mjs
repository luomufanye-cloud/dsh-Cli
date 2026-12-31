#!/usr/bin/env node
/**
 * verify-dsh-shim.mjs — `dsh-cli shim` 回归。
 *
 * 覆盖：help/status/install/uninstall 全流程；PATH 上官方 dsh 入口的备份与还原
 * （Windows 三个 shim、POSIX 的 symlink）；包装器无参数启动本启动器、带参数
 * 转交官方入口；重复 install 幂等；官方 dsh 升级覆盖包装器后重新 install 刷新
 * 备份；损坏/未知参数。不依赖 lib/ 构建产物，在临时目录里用假官方包和副本
 * 启动器运行，不改动真实 PATH。
 *
 * 运行：node scripts/verify-dsh-shim.mjs
 */
import { spawnSync } from 'node:child_process'
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const sourceBin = join(root, 'bin', 'dsh-tui.js')
const sourcePackage = join(root, 'package.json')
const isWin = process.platform === 'win32'
const shimFiles = isWin ? ['dsh.cmd', 'dsh.ps1', 'dsh'] : ['dsh']
const tmp = mkdtempSync(join(tmpdir(), 'verify-dsh-shim-'))
const officialDir = join(tmp, 'official-bin')
const officialEntry = join(officialDir, 'node_modules', '@deepseek-ai', 'dsh', 'lib', 'bin.js')
const officialStub = "console.log('OFFICIAL:' + process.argv.slice(2).join('|'))\n"
const ourPkg = join(tmp, 'our-pkg')
const ourBin = join(ourPkg, 'bin', 'dsh-tui.js')
const ourStub = "console.log('TUI:' + process.argv.slice(2).join('|'))\n"

let failures = 0
function check(name, ok, extra = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${name}${extra ? `  (${extra})` : ''}`)
  if (!ok) failures++
}
function read(file) {
  return readFileSync(file, 'utf8')
}
function pathExists(file) {
  try {
    lstatSync(file)
    return true
  } catch {
    return false
  }
}

const originalFiles = {}
mkdirSync(join(officialDir, 'node_modules', '@deepseek-ai', 'dsh', 'lib'), { recursive: true })
writeFileSync(officialEntry, officialStub)
if (isWin) {
  originalFiles['dsh.cmd'] = '@ECHO off\r\nREM original cmd\r\n'
  originalFiles['dsh.ps1'] = '# original ps1\r\n'
  originalFiles.dsh = '#!/bin/sh\n# original sh\n'
  for (const name of Object.keys(originalFiles)) writeFileSync(join(officialDir, name), originalFiles[name])
} else {
  // npm on POSIX installs a symlink in the global bin directory.
  symlinkSync(officialEntry, join(officialDir, 'dsh'))
}

mkdirSync(join(ourPkg, 'bin'), { recursive: true })
writeFileSync(join(ourPkg, 'package.json'), read(sourcePackage))
writeFileSync(ourBin, read(sourceBin))

const nodeDir = dirname(process.execPath)
const systemRoot = process.env.SystemRoot ?? process.env.SYSTEMROOT ?? 'C:\\Windows'
const testPath = isWin
  ? [
      officialDir,
      nodeDir,
      join(systemRoot, 'System32'),
      join(systemRoot, 'System32', 'WindowsPowerShell', 'v1.0'),
    ].join(delimiter)
  : [officialDir, nodeDir, '/usr/bin', '/bin'].join(delimiter)
const baseEnv = () => {
  const env = { ...process.env }
  for (const key of Object.keys(env)) {
    if (key.toLowerCase() === 'path') delete env[key]
  }
  env[isWin ? 'Path' : 'PATH'] = testPath
  env.DSH_TUI_LANG = 'en'
  return env
}
const runLauncher = (args, extraEnv = {}) =>
  spawnSync(process.execPath, [ourBin, ...args], {
    encoding: 'utf8',
    env: { ...baseEnv(), ...extraEnv },
    timeout: 30000,
  })
const runShell = (kind, command, extraEnv = {}) => {
  if (isWin && kind === 'cmd') {
    return spawnSync(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', command], {
      encoding: 'utf8',
      env: { ...baseEnv(), ...extraEnv },
      timeout: 30000,
    })
  }
  if (isWin && kind === 'ps') {
    return spawnSync('powershell.exe', ['-NoProfile', '-Command', command], {
      encoding: 'utf8',
      env: { ...baseEnv(), ...extraEnv },
      timeout: 30000,
    })
  }
  return spawnSync(command, [], {
    encoding: 'utf8',
    env: { ...baseEnv(), ...extraEnv },
    timeout: 30000,
  })
}
const runCmdLine = command => {
  // Interactive cmd parses quotes before running a batch command; passing an
  // already-quoted command through Node's spawn argv would escape them in a
  // way cmd does not undo. A tiny batch caller reproduces a real cmd prompt.
  const file = join(tmp, 'invoke.cmd')
  writeFileSync(file, `@echo off\r\n${command}\r\n`)
  return spawnSync(process.env.ComSpec || 'cmd.exe', ['/d', '/c', file], {
    encoding: 'utf8',
    env: baseEnv(),
    timeout: 30000,
  })
}

try {
  const help = runLauncher(['shim', '--help'])
  check('shim --help prints usage', help.status === 0 && help.stdout.includes('Usage: dsh-cli shim'), help.stderr.trim())
  const before = runLauncher(['shim', 'status'])
  check('status before install reports not installed',
    before.status === 0 && before.stdout.includes('not installed'), before.stdout.trim())
  check('unknown action exits 2',
    runLauncher(['shim', 'bogus']).status === 2)
  check('extra action argument exits 2',
    runLauncher(['shim', 'status', 'extra']).status === 2)

  const install = runLauncher(['shim', 'install'])
  check('install succeeds', install.status === 0 && install.stdout.includes('Installed `dsh` default wrapper'),
    `${install.stderr.trim()} ${install.stdout.trim()}`)
  const manifestPath = join(officialDir, '.dsh-cli-shim.json')
  const backupDir = join(officialDir, '.dsh-cli-shim-backup')
  const manifest = JSON.parse(read(manifestPath))
  check('install writes manifest with entries',
    manifest.ourEntry === resolve(ourBin) && manifest.officialEntry === resolve(officialEntry),
    JSON.stringify({ our: manifest.ourEntry, official: manifest.officialEntry }))
  check('install writes marked wrapper files',
    shimFiles.every(name => read(join(officialDir, name)).includes('dsh-cli-default-shim')))
  const backupCount = Object.keys(originalFiles).length
  if (isWin) {
    check('install backs up original Windows shims',
      Object.keys(manifest.backups).length === backupCount
      && originalFiles['dsh.cmd'] === read(join(backupDir, 'dsh.cmd'))
      && originalFiles.dsh === read(join(backupDir, 'dsh')))
  } else {
    check('install backs up POSIX symlink as link record',
      manifest.backups.dsh?.kind === 'link' && lstatSync(join(officialDir, 'dsh')).isSymbolicLink() === false)
  }

  const status = runLauncher(['shim', 'status'])
  check('status after install reports installed',
    status.status === 0 && status.stdout.includes('installed in') && status.stdout.includes(officialDir),
    status.stdout.trim())

  // Swap the copied launcher for a stub so wrapper dispatch can be observed without
  // starting a real TUI session. Restore the real launcher before uninstall tests.
  writeFileSync(ourBin, ourStub)
  if (isWin) {
    const bareCmd = runCmdLine('dsh')
    check('cmd: bare dsh starts this launcher', bareCmd.status === 0 && bareCmd.stdout.trim() === 'TUI:',
      `${bareCmd.status} ${bareCmd.stdout.trim()} ${bareCmd.stderr.trim()}`)
    const argsCmd = runCmdLine('dsh --version "two words"')
    check('cmd: dsh args pass through to official dsh',
      argsCmd.status === 0 && argsCmd.stdout.trim() === 'OFFICIAL:--version|two words',
      `${argsCmd.status} ${argsCmd.stdout.trim()} ${argsCmd.stderr.trim()}`)
    const barePs = runShell('ps', 'dsh')
    check('PowerShell: bare dsh starts this launcher', barePs.status === 0 && barePs.stdout.trim() === 'TUI:',
      `${barePs.status} ${barePs.stdout.trim()} ${barePs.stderr.trim()}`)
    const argsPs = runShell('ps', "dsh --version 'two words'")
    check('PowerShell: dsh args pass through to official dsh',
      argsPs.status === 0 && argsPs.stdout.trim() === 'OFFICIAL:--version|two words',
      `${argsPs.status} ${argsPs.stdout.trim()} ${argsPs.stderr.trim()}`)
  } else {
    const wrapper = join(officialDir, 'dsh')
    const bare = spawnSync(wrapper, [], { encoding: 'utf8', env: baseEnv(), timeout: 30000 })
    check('POSIX: bare dsh starts this launcher', bare.status === 0 && bare.stdout.trim() === 'TUI:',
      `${bare.status} ${bare.stdout.trim()} ${bare.stderr.trim()}`)
    const args = spawnSync(wrapper, ['--version', 'two words'], { encoding: 'utf8', env: baseEnv(), timeout: 30000 })
    check('POSIX: dsh args pass through to official dsh',
      args.status === 0 && args.stdout.trim() === 'OFFICIAL:--version|two words',
      `${args.status} ${args.stdout.trim()} ${args.stderr.trim()}`)
  }
  writeFileSync(ourBin, read(sourceBin))

  const again = runLauncher(['shim', 'install'])
  check('reinstall is idempotent', again.status === 0 && read(join(officialDir, 'dsh.cmd' in originalFiles ? 'dsh.cmd' : 'dsh')).includes('dsh-cli-default-shim'))
  if (isWin) {
    check('reinstall preserves original backups',
      originalFiles['dsh.cmd'] === read(join(backupDir, 'dsh.cmd')))
  }

  const uninstall = runLauncher(['shim', 'uninstall'])
  check('uninstall succeeds', uninstall.status === 0 && uninstall.stdout.includes('Removed the `dsh` default wrapper'),
    `${uninstall.stderr.trim()} ${uninstall.stdout.trim()}`)
  if (isWin) {
    check('uninstall restores original Windows shims',
      shimFiles.every(name => originalFiles[name] === read(join(officialDir, name))))
  } else {
    check('uninstall restores POSIX symlink',
      lstatSync(join(officialDir, 'dsh')).isSymbolicLink() && resolve(officialDir, readlinkSync(join(officialDir, 'dsh'))) === resolve(officialEntry))
  }
  check('uninstall removes manifest and backup dir', !pathExists(manifestPath) && !pathExists(backupDir))
  const after = runLauncher(['shim', 'status'])
  check('status after uninstall reports not installed', after.status === 0 && after.stdout.includes('not installed'))

  // Simulate an official dsh upgrade overwriting the wrapper: install refreshes the
  // backup instead of preserving the stale original, and uninstall restores the new one.
  const install2 = runLauncher(['shim', 'install'])
  check('reinstall after uninstall succeeds', install2.status === 0)
  const upgraded = isWin
    ? {
        'dsh.cmd': '@ECHO off\r\nREM upgraded official cmd\r\n',
        'dsh.ps1': '# upgraded official ps1\r\n',
        dsh: '#!/bin/sh\n# upgraded official sh\n',
      }
    : { dsh: '#!/bin/sh\n# upgraded official sh\n' }
  for (const name of shimFiles) writeFileSync(join(officialDir, name), upgraded[name])
  check('status reports not installed after npm overwrote wrapper',
    runLauncher(['shim', 'status']).stdout.includes('not installed'))
  const repair = runLauncher(['shim', 'install'])
  check('install repairs overwritten wrapper',
    repair.status === 0 && shimFiles.every(name => read(join(officialDir, name)).includes('dsh-cli-default-shim')))
  const uninstall2 = runLauncher(['shim', 'uninstall'])
  check('uninstall after repair restores upgraded files',
    uninstall2.status === 0 && shimFiles.every(name => read(join(officialDir, name)) === upgraded[name]))
} finally {
  rmSync(tmp, { recursive: true, force: true })
}

if (failures > 0) {
  console.log(`\n${failures} FAILURES`)
  process.exit(1)
}
console.log('\nALL PASS')
