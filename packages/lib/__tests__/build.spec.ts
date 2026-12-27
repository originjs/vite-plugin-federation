import { resolve } from 'node:path'
import { build, type Rollup } from 'vite'
import { expect, test } from 'vitest'
import federation from '../src/index'

const fixture = resolve(__dirname, 'fixtures/host-remote')
const { version } = require('magic-string/package.json')

// builds the fixture and returns the code of every output chunk
async function buildFixture(options: Parameters<typeof federation>[0]) {
  const output = (await build({
    root: fixture,
    logLevel: 'silent',
    configFile: false,
    plugins: [federation(options)],
    build: {
      write: false,
      minify: false,
      rollupOptions: { input: resolve(fixture, 'main.js') }
    }
  })) as Rollup.RollupOutput
  return output.output
    .filter((file): file is Rollup.OutputChunk => file.type === 'chunk')
    .map((chunk) => chunk.code)
    .join('\n')
}

// the host runtime config, as rendered by the bundler
const provides = (v: string) =>
  new RegExp(`"magic-string":\\s*\\{\\s*version:\\s*"${v}"`)

const remotes = { remote: 'http://localhost:5001/assets/remoteEntry.js' }
const shared = { 'magic-string': {} }

test('a host provides the real version of a shared package', async () => {
  const code = await buildFixture({ name: 'host', remotes, shared })
  expect(code).toMatch(provides(version))
})

test('a host that is also a remote provides the real version too', async () => {
  const code = await buildFixture({
    name: 'host-remote',
    remotes,
    shared,
    // exposes resolve against process.cwd(), as they always have
    exposes: { './Button': resolve(fixture, 'Button.js') }
  })
  expect(code).toMatch(provides(version))
  expect(code).not.toMatch(provides('undefined'))
})

// builds a remote and returns the emitted chunk file names
async function buildRemoteFiles(
  exposes: NonNullable<Parameters<typeof federation>[0]>['exposes']
) {
  const output = (await build({
    root: fixture,
    logLevel: 'silent',
    configFile: false,
    plugins: [
      federation({ name: 'remote', filename: 'remoteEntry.js', exposes })
    ],
    build: {
      write: false,
      minify: false,
      rollupOptions: { input: resolve(fixture, 'entry.js') }
    }
  })) as Rollup.RollupOutput
  return output.output.map((file) => file.fileName)
}

test('an exposed module uses its custom chunk name', async () => {
  const files = await buildRemoteFiles({
    './Button': {
      import: resolve(fixture, 'Button.js'),
      name: 'customChunkName'
    }
  })
  expect(
    files.some((f) => f.includes('__federation_expose_customChunkName-'))
  ).toBe(true)
  expect(files.some((f) => f.includes('__federation_expose_Button-'))).toBe(
    false
  )
})

test('an exposed module without a custom chunk name keeps the expose key', async () => {
  const files = await buildRemoteFiles({
    './Button': resolve(fixture, 'Button.js')
  })
  expect(files.some((f) => f.includes('__federation_expose_Button-'))).toBe(
    true
  )
})
