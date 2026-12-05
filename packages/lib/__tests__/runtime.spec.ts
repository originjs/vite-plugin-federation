import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createRemoteEntry } from '../src/runtime/remote-entry.js'
import { createImportShared } from '../src/runtime/import-shared.js'
import { createRemoteRuntime } from '../src/runtime/remote.js'
import { satisfy } from '../src/utils/semver/satisfy'

// a module served from a data: URL; unique per call so import() never caches across tests
let seq = 0
const mod = (code: string) =>
  `data:text/javascript,${encodeURIComponent(`${code}\n//${seq++}`)}`

const g = globalThis as any

beforeEach(() => {
  delete g.__federation_shared__
  g.__initCalls = []
})
afterEach(() => vi.restoreAllMocks())

const remoteEntry = (exposes: Record<string, string>) =>
  createRemoteEntry({
    filename: 'remoteEntry.js',
    base: '',
    exposes: Object.fromEntries(
      Object.entries(exposes).map(([key, path]) => [
        key,
        { path, css: [], dontAppendStylesToHead: false }
      ])
    )
  })

test('remoteEntry hands out the default export of a default-only module', async () => {
  const entry = remoteEntry({ './Button': mod('export default "button"') })
  expect((await entry.get('./Button'))()).toBe('button')
})

test('remoteEntry hands out the module when it has named exports', async () => {
  const entry = remoteEntry({
    './lib': mod('export const a = 1; export default 2')
  })
  const m = (await entry.get('./lib'))()
  expect(m.a).toBe(1)
  expect(m.default).toBe(2)
})

test('remoteEntry waits for __tla (vite-plugin-top-level-await)', async () => {
  // vite-plugin-top-level-await only finishes a module once __tla settles. Mutating
  // an object instead of rebinding `default`, because vitest copies the exports of
  // data: modules (no live bindings); native Node and browsers see the rebinding too.
  const entry = remoteEntry({
    './Button': mod(
      'const d = {}; export default d; export const __tla = new Promise(r => setTimeout(r, 20)).then(() => { d.ready = true })'
    )
  })
  // only default + __tla: still unwrapped to the default export
  expect((await entry.get('./Button'))().ready).toBe(true)
})

test('remoteEntry throws for an unknown module', () => {
  expect(() => remoteEntry({}).get('./Nope')).toThrow(
    'Can not find remote module ./Nope'
  )
})

test('remoteEntry init registers the share scope globally', () => {
  const get = () => Promise.resolve(() => ({}))
  remoteEntry({}).init({ vue: { '3.5.0': { get } } })
  expect(g.__federation_shared__.default.vue['3.5.0'].get).toBe(get)
})

test('dynamicLoadingCss with no css files is a no-op', () => {
  expect(() =>
    remoteEntry({}).dynamicLoadingCss([], false, './x')
  ).not.toThrow()
})

const provide = (name: string, version: string, value: unknown) => {
  g.__federation_shared__ ??= { default: {} }
  ;(g.__federation_shared__.default[name] ??= {})[version] = {
    get: () => Promise.resolve(() => ({ default: value }))
  }
}

test('importShared takes a provided version that satisfies requiredVersion', async () => {
  provide('vue', '3.5.0', { from: 'host' })
  const { importShared } = createImportShared(
    {
      vue: {
        url: mod('export default { from: "local" }'),
        import: true,
        requiredVersion: '^3.2.0'
      }
    },
    satisfy
  )
  expect((await importShared('vue')).from).toBe('host')
})

test('importShared falls back to the local copy when no version satisfies', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  provide('vue', '2.7.0', { from: 'host' })
  const { importShared } = createImportShared(
    {
      vue: {
        url: mod('export default { from: "local" }'),
        import: true,
        requiredVersion: '^3.2.0'
      }
    },
    satisfy
  )
  expect((await importShared('vue')).from).toBe('local')
  expect(warn).toHaveBeenCalledOnce()
})

test('importShared caches and keeps a default-exported function callable', async () => {
  const { importShared } = createImportShared(
    {
      lib: {
        url: mod(
          'export default function lib() { return 1 }; export const extra = 2'
        ),
        import: true
      }
    },
    satisfy
  )
  const first = await importShared('lib')
  expect(first()).toBe(1)
  expect(first.extra).toBe(2)
  expect(await importShared('lib')).toBe(first)
})

test('importShared without a local copy reports import=false', async () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
  const { importShared } = createImportShared(
    { lib: { url: '', import: false } },
    satisfy
  )
  expect(await importShared('lib')).toBeUndefined()
  expect(error).toHaveBeenCalledOnce()
})

// a remoteEntry that records every init() call
const fakeRemote = (id: string) =>
  mod(`
    export const init = (scope) => globalThis.__initCalls.push([${JSON.stringify(
      id
    )}, scope]);
    export const get = (name) => Promise.resolve(() => ({ name, id: ${JSON.stringify(
      id
    )} }));
  `)

test('host runtime inits an esm remote once and loads its modules', async () => {
  const runtime = createRemoteRuntime({
    remotesMap: {
      remote: { url: fakeRemote('remote'), format: 'esm', from: 'vite' }
    },
    shareScope: 'default',
    shared: {
      vue: { version: '3.5.0', url: mod('export default 1'), loaded: 1 }
    }
  })
  await Promise.all([
    runtime.__federation_method_ensure('remote'),
    runtime.__federation_method_ensure('remote')
  ])
  expect(g.__initCalls).toHaveLength(1)
  const scope = g.__initCalls[0][1]
  expect(scope.vue['3.5.0'].loaded).toBe(1)
  expect(typeof scope.vue['3.5.0'].get).toBe('function')

  expect(
    await runtime.__federation_method_getRemote('remote', './Button')
  ).toEqual({
    name: './Button',
    id: 'remote'
  })
})

test('host runtime resolves a promise url and remotes added with setRemote', async () => {
  const runtime = createRemoteRuntime({
    remotesMap: {},
    shareScope: 'default',
    shared: {}
  })
  const url = fakeRemote('dyn')
  runtime.__federation_method_setRemote('dyn', {
    url: () => Promise.resolve(url),
    format: 'esm',
    from: 'vite'
  })
  expect(await runtime.__federation_method_getRemote('dyn', './x')).toEqual({
    name: './x',
    id: 'dyn'
  })
})

test('host runtime default wrapping', () => {
  const runtime = createRemoteRuntime({
    remotesMap: {},
    shareScope: 'default',
    shared: {}
  })
  const wrapped = runtime.__federation_method_wrapDefault({ a: 1 }, true)
  expect(wrapped.default).toEqual({ a: 1 })
  expect(runtime.__federation_method_unwrapDefault(wrapped)).toEqual({ a: 1 })
  expect(runtime.__federation_method_wrapDefault({ default: 1 }, true)).toEqual(
    { default: 1 }
  )
})
