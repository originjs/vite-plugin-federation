import { execa } from 'execa';
import { dirname, join, resolve } from 'node:path'
import os from 'node:os'
import fs from 'fs-extra'
import { chromium } from 'playwright-chromium'
import type { Browser, Page } from 'playwright-chromium'
import type { File } from 'vitest'
import { beforeAll, afterAll } from 'vitest'

export const workspaceRoot = resolve(__dirname, '../')
/**
 * Path to the test folder
 */
export let testDir: string

export function slash(p: string): string {
  return p.replace(/\\/g, '/')
}

export const browserLogs: string[] = []
export const browserErrors: Error[] = []

export let page: Page = undefined!
export let browser: Browser = undefined!
export let viteTestUrl: string = ''

const DIR = join(os.tmpdir(), 'vitest_playwright_global_setup')

// Port of every sub-package server, taken from its `serve` script (dev hosts use the same port)
const serverPorts = (dir: string): number[] =>
  fs.readdirSync(dir).flatMap((sub) => {
    const pkg = join(dir, sub, 'package.json')
    if (!fs.existsSync(pkg)) return []
    const m = /(?:-p|--port)[ =](\d+)/.exec(fs.readJSONSync(pkg).scripts?.serve ?? '')
    return m ? [Number(m[1])] : []
  })

const waitForServer = async (url: string, timeout = 30000) => {
  const start = Date.now()
  while (Date.now() - start < timeout) {
    try {
      // any HTTP response means the server is listening; a remote's `/` may legitimately 404
      await fetch(url)
      return
    } catch {}
    await new Promise(r => setTimeout(r, 500))
  }
  throw new Error(`Server at ${url} not ready after ${timeout}ms`)
}

let err: Error
let skipError: boolean

beforeAll(async ({}, s) => {
  process.env.NODE_ENV = 'production'
  const suite = s as File
  // skip browser setup for non-examples tests
  if (!suite.filepath.includes('examples')) {
    return
  }

  const wsEndpoint = fs.readFileSync(join(DIR, 'wsEndpoint'), 'utf-8')
  if (!wsEndpoint) {
    throw new Error('wsEndpoint not found')
  }

  browser = await chromium.connect(wsEndpoint)
  page = await browser.newPage()

  const globalConsole = global.console
  const warn = globalConsole.warn
  globalConsole.warn = (msg, ...args) => {
    // suppress @vue/reactivity-transform warning
    if (msg.includes('@vue/reactivity-transform')) return
    warn.call(globalConsole, msg, ...args)
  }

  skipError = false
  try {
    page.on('console', (msg) => {
      browserLogs.push(msg.text())
    })
    page.on('pageerror', (error) => {
      browserErrors.push(error)
    })

    const testPath = suite.filepath!
    const testName = slash(testPath).match(
      /packages\/examples\/([\w-]+)\//
    )?.[1]
    testDir = dirname(testPath)


    // if this is a test placed under examples/xxx/__tests__
    // start a vite server in that directory.
    if (testName) {
      testDir = resolve(workspaceRoot, 'temp', testName)
      // Vite 7 preview exits if dist is missing; servers start before the build, so create it empty
      for (const dir of fs.readdirSync(testDir)) {
        if (fs.existsSync(join(testDir, dir, 'package.json'))) {
          fs.mkdirSync(join(testDir, dir, 'dist'), { recursive: true })
        }
      }
      execa('pnpm', ['run', 'dev:hosts'], {cwd: testDir, stdio: 'inherit'})
      // no stdin: on Windows http-server reads it, and a second server sharing that pipe hangs before listening
      execa('pnpm', ['run', 'serve:remotes'], {cwd: testDir, stdio: ['ignore', 'inherit', 'inherit']})
      await execa('pnpm', ['run', 'build:remotes'], {cwd: testDir, stdio: 'inherit'})


      const portMap: Record<string, number> = {
        'webpack-host': 5010,
        'simple-react-systemjs': 5020,
        'basic-host-remote': 5030,
        'simple-react-webpack': 5040,
      }
      const port = portMap[testName] ?? 5000
      // use resolved port/base from server
      viteTestUrl = `http://localhost:${port}`
      // remotes can come up later than the host (seen on Windows CI), so wait for all of them
      for (const p of serverPorts(testDir)) {
        await waitForServer(`http://localhost:${p}`)
      }
      await page.goto(viteTestUrl)
    }
  } catch (e) {
    // jest doesn't exit if our setup has error here
    // https://github.com/facebook/jest/issues/2713
    if (!skipError) {
      err = e
    }
    // Closing the page since an error in the setup, for example a runtime error
    // when building the playground should skip further tests.
    // If the page remains open, a command like `await page.click(...)` produces
    // a timeout with an exception that hides the real error in the console.
    await page.close()
  }
}, 120000)

afterAll(async () => {
  await page?.close()
  skipError = true
  await execa('pnpm', ['run', 'stop'], { cwd: testDir, stdio: 'inherit' })
  if (browser) {
    await browser.close()
  }
  if (err) {
    throw err
  }
})
