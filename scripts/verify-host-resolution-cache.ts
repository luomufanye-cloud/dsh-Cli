/**
 * verify-host-resolution-cache.ts — 启动 runtime resolution 磁盘缓存回归。
 *
 * 覆盖：首次计算写缓存、同指纹命中不重算、多 profile 交替各自命中（多条目）、
 * 缺失包目录只使对应条目失效并修复、层补丁变更只使相关 profile 失效、
 * 旧版单条目缓存兼容读取、LRU 上限淘汰、损坏缓存重建、
 * DSH_TUI_DISABLE_HOST_CACHE=1/无 HOME/旧宿主回退，以及 boot trace 命中标记。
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
const traceFile = join(root, 'resolution-trace.jsonl')
const previousTrace = process.env.DSH_TUI_BOOT_TRACE
process.env.DSH_TUI_BOOT_TRACE = traceFile
try {
  const home = join(root, 'home')
  const hostDir = join(root, 'dsh')
  const profileDir = join(root, 'profile')
  const profileDirB = join(root, 'profile-b')
  const layerDir = join(root, 'layer-base')
  const layerDirB = join(root, 'layer-base-b')
  for (const dir of [home, hostDir, profileDir, profileDirB, layerDir, layerDirB]) mkdirSync(dir, { recursive: true })
  writeFileSync(join(hostDir, 'package.json'), '{"name":"@deepseek-ai/dsh","version":"9.9.9"}')
  const makeProfile = (name: string, dir: string, layerDir: string): {
    name: string
    dir: string
    patchPath: string
    skippedBundles: []
    layers: { packageName: string; packageDir: string; patchPaths: string[] }[]
  } => {
    writeFileSync(join(dir, 'package.json'), `{"name":"profile-${name}","dependencies":{}}`)
    const patchPath = join(dir, 'cordis.patch.yml')
    writeFileSync(patchPath, '[]\n')
    writeFileSync(join(layerDir, 'package.json'), `{"name":"@deepseek-ai/dsh-base-${name}"}`)
    const layerPatch = join(layerDir, 'cordis.patch.yml')
    writeFileSync(layerPatch, '[]\n')
    return {
      name,
      dir,
      patchPath,
      skippedBundles: [],
      layers: [{ packageName: '@deepseek-ai/dsh-base', packageDir: layerDir, patchPaths: [layerPatch] }],
    }
  }
  const profileA = makeProfile('test-profile', profileDir, layerDir)
  const profileB = makeProfile('test-profile-b', profileDirB, layerDirB)
  const patchPathA = profileA.layers[0]!.patchPaths[0]!
  const pkgA = join(root, 'pkgs', 'a')
  const pkgB = join(root, 'pkgs', 'b')
  mkdirSync(pkgA, { recursive: true })
  mkdirSync(pkgB, { recursive: true })
  writeFileSync(join(pkgA, 'package.json'), '{"name":"a"}')
  writeFileSync(join(pkgB, 'package.json'), '{"name":"b"}')

  let computed = 0
  const computedProfiles: string[] = []
  const makeResolution = (profileDirCurrent: string) => ({
    profilesDir: join(home, 'profiles'),
    profileDir: profileDirCurrent,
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
      async createRuntimeResolution(options: { profile: { name: string; dir: string } }) {
        computed += 1
        computedProfiles.push(options.profile.name)
        return makeResolution(options.profile.dir)
      },
    },
  } as unknown as HostDsh
  const env = { HOME: home, USERPROFILE: home }
  const cacheFile = join(home, '.dsh-tui', 'host-resolution-cache.json')
  const installAnchor = join(hostDir, 'package.json')
  interface CacheEntryFile {
    readonly fingerprint: string
    readonly warnings: readonly string[]
    readonly profileName?: string
    readonly table: { readonly entries: { packageDir: string }[] }
  }
  const entriesOf = (): CacheEntryFile[] =>
    (JSON.parse(readFileSync(cacheFile, 'utf8')) as { version: number; entries: CacheEntryFile[] }).entries
  const marks = (): string[] => existsSync(traceFile)
    ? readFileSync(traceFile, 'utf8').trim().split('\n').filter(Boolean).map(line => (JSON.parse(line) as { mark: string }).mark)
    : []
  const resetMarks = (): void => { rmSync(traceFile, { force: true }) }

  resetMarks()
  const first = await createCachedHostRuntimeResolution(fakeHost, profileA as never, installAnchor, home, env)
  check('first call computes and writes cache',
    computed === 1 && existsSync(cacheFile) && entriesOf().length === 1 && marks().includes('host-resolution-cache-miss'), { computed, marks: marks() })
  check('computed resolution is returned', (first as unknown as { entries: unknown[] }).entries.length === 2)
  check('cache stores the profile name and table', entriesOf()[0]?.profileName === 'test-profile' && entriesOf()[0]?.table.entries.length === 2)

  resetMarks()
  const cached = await createCachedHostRuntimeResolution(fakeHost, profileA as never, installAnchor, home, env)
  check('same fingerprint hits the cache without recomputing',
    computed === 1 && cached instanceof FakeRuntimeResolution && cached !== first && marks().includes('host-resolution-cache-hit'), { computed, marks: marks() })
  check('cached source records install anchor, home and profile dir',
    JSON.stringify((cached as unknown as { source: unknown }).source) === JSON.stringify({ installAnchor, home, profileDir }))

  // 两个 profile 交替：各自保留条目，预热后全部命中（旧版单条缓存会每次重算）。
  resetMarks()
  const secondProfile = await createCachedHostRuntimeResolution(fakeHost, profileB as never, installAnchor, home, env)
  check('second profile computes and is stored alongside the first',
    computed === 2 && entriesOf().length === 2 && marks().includes('host-resolution-cache-miss'), { computed, entries: entriesOf().length, marks: marks() })
  resetMarks()
  const cachedA = await createCachedHostRuntimeResolution(fakeHost, profileA as never, installAnchor, home, env)
  const cachedB = await createCachedHostRuntimeResolution(fakeHost, profileB as never, installAnchor, home, env)
  check('alternating two profiles hits both cached entries without recomputing',
    computed === 2 && marks().filter(mark => mark === 'host-resolution-cache-hit').length === 2
    && (cachedA as unknown as { profileDir: string }).profileDir === profileDir
    && (cachedB as unknown as { profileDir: string }).profileDir === profileDirB
    && (secondProfile as unknown as { profileDir: string }).profileDir === profileDirB,
    { computed, marks: marks() })

  const tampered = JSON.parse(readFileSync(cacheFile, 'utf8')) as { entries: { profileName?: string; table: { entries: { packageDir: string }[] } }[] }
  const tamperedA = tampered.entries.find(entry => entry.profileName === 'test-profile')
  check('test fixture found the cached first-profile entry', tamperedA !== undefined)
  tamperedA!.table.entries[0]!.packageDir = join(root, 'pkgs', 'missing')
  writeFileSync(cacheFile, JSON.stringify(tampered))
  resetMarks()
  const repaired = await createCachedHostRuntimeResolution(fakeHost, profileA as never, installAnchor, home, env)
  check('missing package directory invalidates and recomputes only that profile',
    computed === 3 && marks().includes('host-resolution-cache-miss') && entriesOf().some(entry => entry.profileName === 'test-profile-b'),
    { computed, marks: marks() })
  check('recompute rewrites a valid cache for that profile',
    (repaired as unknown as { entries: unknown[] }).entries.length === 2
    && entriesOf().find(entry => entry.profileName === 'test-profile')?.table.entries[0]?.packageDir === pkgA)
  resetMarks()
  await createCachedHostRuntimeResolution(fakeHost, profileA as never, installAnchor, home, env)
  await createCachedHostRuntimeResolution(fakeHost, profileB as never, installAnchor, home, env)
  check('both profiles hit again after the repair',
    computed === 3 && marks().filter(mark => mark === 'host-resolution-cache-hit').length === 2, { computed, marks: marks() })

  writeFileSync(patchPathA, '- id: changed\n')
  resetMarks()
  await createCachedHostRuntimeResolution(fakeHost, profileA as never, installAnchor, home, env)
  check('bundle patch change invalidates the affected profile', computed === 4 && marks().includes('host-resolution-cache-miss'), { computed, marks: marks() })
  resetMarks()
  await createCachedHostRuntimeResolution(fakeHost, profileB as never, installAnchor, home, env)
  check('the other profile remains a cache hit after that patch change', computed === 4 && marks().includes('host-resolution-cache-hit'), { computed, marks: marks() })

  // 旧版单条目缓存：升级后首次启动也应命中，不重算一次。
  const currentA = entriesOf().find(entry => entry.profileName === 'test-profile')
  check('test fixture found the refreshed first-profile entry', currentA !== undefined)
  writeFileSync(cacheFile, JSON.stringify({ version: 1, fingerprint: currentA!.fingerprint, warnings: currentA!.warnings, table: currentA!.table }))
  resetMarks()
  const legacyCached = await createCachedHostRuntimeResolution(fakeHost, profileA as never, installAnchor, home, env)
  check('legacy single-entry cache file is read as a hit',
    computed === 4 && legacyCached instanceof FakeRuntimeResolution && marks().includes('host-resolution-cache-hit'), { computed, marks: marks() })

  writeFileSync(cacheFile, 'not json')
  resetMarks()
  await createCachedHostRuntimeResolution(fakeHost, profileA as never, installAnchor, home, env)
  check('corrupt cache file recomputes and rewrites', computed === 5 && marks().includes('host-resolution-cache-miss') && entriesOf().length === 1, { computed, marks: marks() })

  const beforeBypass = computed
  await createCachedHostRuntimeResolution(fakeHost, profileA as never, installAnchor, home, { ...env, DSH_TUI_DISABLE_HOST_CACHE: '1' })
  check('DSH_TUI_DISABLE_HOST_CACHE=1 bypasses the cache', computed === beforeBypass + 1)
  await createCachedHostRuntimeResolution(fakeHost, profileA as never, installAnchor, home, {})
  check('missing HOME bypasses the cache', computed === beforeBypass + 2)

  // 多条目保留上限：写满后淘汰最旧的条目，再次访问该 profile 才重算。
  writeFileSync(cacheFile, JSON.stringify({ version: 2, entries: [] }))
  for (let index = 0; index < 10; index += 1) {
    await createCachedHostRuntimeResolution(fakeHost, { ...profileA, name: `cap-${index}` } as never, installAnchor, home, env)
  }
  check('resolution cache keeps at most eight recent entries', entriesOf().length === 8, { entries: entriesOf().length })
  const beforeEvicted = computed
  resetMarks()
  await createCachedHostRuntimeResolution(fakeHost, { ...profileA, name: 'cap-0' } as never, installAnchor, home, env)
  check('an evicted oldest profile recomputes on its next use',
    computed === beforeEvicted + 1 && marks().includes('host-resolution-cache-miss'), { computed, marks: marks() })

  const disabledHost = { ...fakeHost, appBoot: { createRuntimeResolution: fakeHost.appBoot.createRuntimeResolution } } as unknown as HostDsh
  const beforeDisabled = computed
  await createCachedHostRuntimeResolution(disabledHost, profileA as never, installAnchor, join(root, 'home-2'), { HOME: join(root, 'home-2') })
  check('host without ProfileRuntimeResolution falls back cleanly', computed === beforeDisabled + 1)
} finally {
  if (previousTrace === undefined) delete process.env.DSH_TUI_BOOT_TRACE
  else process.env.DSH_TUI_BOOT_TRACE = previousTrace
  rmSync(root, { recursive: true, force: true })
}
console.log(`\nALL PASS (${passed} checks)`)
