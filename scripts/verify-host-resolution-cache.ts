/**
 * verify-host-resolution-cache.ts — 启动 runtime resolution 磁盘缓存回归。
 *
 * 覆盖：首次计算写缓存、同指纹命中不重算、缺失包目录使缓存失效并重算修复、
 * 层补丁变更使指纹失效、DSH_TUI_DISABLE_HOST_CACHE=1/无 HOME 时不写缓存。
 * 使用假 host 与临时目录，不依赖真实 DSH 安装。
 * Run: node --import tsx/esm scripts/verify-host-resolution-cache.ts
 */
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createCachedHostRuntimeResolution } from '../src/dsh-adapter/host-dsh.js'
import type { HostDsh } from '../src/dsh-adapter/host-dsh.js'

let passed = 0
function check(label: string, condition: boolean, detail?: unknown): void {
  assert.ok(condition, detail === undefined ? label : `${label}: ${JSON.stringify(detail)}`)
  passed += 1
  console.log(`PASS ${label}`)
}

const root = mkdtempSync(join(tmpdir(), 'verify-host-resolution-cache-'))
try {
  const home = join(root, 'home')
  const hostDir = join(root, 'dsh')
  const profileDir = join(root, 'profile')
  const layerDir = join(root, 'layer-base')
  for (const dir of [home, hostDir, profileDir, layerDir]) mkdirSync(dir, { recursive: true })
  writeFileSync(join(hostDir, 'package.json'), '{"name":"@deepseek-ai/dsh","version":"9.9.9"}')
  writeFileSync(join(profileDir, 'package.json'), '{"name":"profile-test","dependencies":{}}')
  writeFileSync(join(profileDir, 'cordis.patch.yml'), '[]\n')
  writeFileSync(join(layerDir, 'package.json'), '{"name":"@deepseek-ai/dsh-base"}')
  const patchPath = join(layerDir, 'cordis.patch.yml')
  writeFileSync(patchPath, '[]\n')
  const pkgA = join(root, 'pkgs', 'a')
  const pkgB = join(root, 'pkgs', 'b')
  mkdirSync(pkgA, { recursive: true })
  mkdirSync(pkgB, { recursive: true })
  writeFileSync(join(pkgA, 'package.json'), '{"name":"a"}')
  writeFileSync(join(pkgB, 'package.json'), '{"name":"b"}')

  const profile = {
    name: 'test-profile',
    dir: profileDir,
    patchPath: join(profileDir, 'cordis.patch.yml'),
    skippedBundles: [],
    layers: [{ packageName: '@deepseek-ai/dsh-base', packageDir: layerDir, patchPaths: [patchPath] }],
  }
  let computed = 0
  const makeResolution = () => ({
    profilesDir: join(home, 'profiles'),
    profileDir,
    localPackageNames: [],
    entries: [
      { name: 'a', packageDir: pkgA, version: '1.0.0', declarer: 'h', scope: 'installation' },
      { name: 'b', packageDir: pkgB, version: '1.0.0', declarer: 'h', scope: 'installation' },
    ],
    bundlePlugins: [],
    linkedRoots: [],
    bundlePluginWarnings: [],
  })
  class FakeRuntimeResolution {
    profilesDir: string
    profileDir: string | undefined
    localPackageNames: readonly string[]
    entries: readonly unknown[]
    bundlePlugins: readonly unknown[]
    linkedRoots: readonly unknown[]
    bundlePluginWarnings: readonly string[]
    source: unknown
    constructor(source: unknown, table: ReturnType<typeof makeResolution>, warnings: readonly string[] = []) {
      this.source = source
      this.profilesDir = table.profilesDir
      this.profileDir = table.profileDir
      this.localPackageNames = table.localPackageNames
      this.entries = table.entries
      this.bundlePlugins = table.bundlePlugins
      this.linkedRoots = table.linkedRoots
      this.bundlePluginWarnings = warnings
    }
  }
  const fakeHost = {
    version: '9.9.9',
    packageDir: hostDir,
    appBoot: {
      ProfileRuntimeResolution: FakeRuntimeResolution,
      async createRuntimeResolution() {
        computed += 1
        return makeResolution()
      },
    },
  } as unknown as HostDsh
  const env = { HOME: home, USERPROFILE: home }
  const cacheFile = join(home, '.dsh-tui', 'host-resolution-cache.json')
  const installAnchor = join(hostDir, 'package.json')

  const first = await createCachedHostRuntimeResolution(fakeHost, profile, installAnchor, home, env)
  check('first call computes and writes cache', computed === 1 && existsSync(cacheFile))
  check('computed resolution is returned', (first as unknown as { entries: unknown[] }).entries.length === 2)

  const cached = await createCachedHostRuntimeResolution(fakeHost, profile, installAnchor, home, env)
  check('same fingerprint hits the cache without recomputing',
    computed === 1 && cached instanceof FakeRuntimeResolution && cached !== first)
  check('cached source records install anchor, home and profile dir',
    JSON.stringify((cached as unknown as { source: unknown }).source) === JSON.stringify({ installAnchor, home, profileDir }))

  const tampered = JSON.parse(readFileSync(cacheFile, 'utf8')) as { table: { entries: { packageDir: string }[] } }
  tampered.table.entries[0].packageDir = join(root, 'pkgs', 'missing')
  writeFileSync(cacheFile, JSON.stringify(tampered))
  const repaired = await createCachedHostRuntimeResolution(fakeHost, profile, installAnchor, home, env)
  check('missing package directory invalidates and recomputes',
    computed === 2 && (repaired as unknown as { entries: unknown[] }).entries.length === 2)
  const repairedCache = JSON.parse(readFileSync(cacheFile, 'utf8')) as { table: { entries: { packageDir: string }[] } }
  check('recompute rewrites a valid cache', repairedCache.table.entries[0].packageDir === pkgA)
  await createCachedHostRuntimeResolution(fakeHost, profile, installAnchor, home, env)
  check('repaired cache hits again', computed === 2)

  writeFileSync(patchPath, '- id: changed\n')
  await createCachedHostRuntimeResolution(fakeHost, profile, installAnchor, home, env)
  check('bundle patch change invalidates the cache', computed === 3)

  await createCachedHostRuntimeResolution(fakeHost, profile, installAnchor, home, { ...env, DSH_TUI_DISABLE_HOST_CACHE: '1' })
  check('DSH_TUI_DISABLE_HOST_CACHE=1 bypasses the cache', computed === 4)
  await createCachedHostRuntimeResolution(fakeHost, profile, installAnchor, home, {})
  check('missing HOME bypasses the cache', computed === 5)

  const disabledHost = { ...fakeHost, appBoot: { createRuntimeResolution: fakeHost.appBoot.createRuntimeResolution } } as unknown as HostDsh
  await createCachedHostRuntimeResolution(disabledHost, profile, installAnchor, join(root, 'home-2'), { HOME: join(root, 'home-2') })
  check('host without ProfileRuntimeResolution falls back cleanly', computed === 6)
} finally {
  rmSync(root, { recursive: true, force: true })
}
console.log(`\nALL PASS (${passed} checks)`)
