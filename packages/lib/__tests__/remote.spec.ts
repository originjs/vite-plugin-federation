import MagicString from 'magic-string'
import { parseAst } from 'vite'
import { walk } from 'estree-walker'
import { expect, test } from 'vitest'
import { createContext } from '../src/public'
import { rewriteRemoteImport } from '../src/remote'

const rewrite = (code: string) => {
  const { remotes } = createContext({
    remotes: { remote: 'http://localhost/remoteEntry.js' }
  })
  const magicString = new MagicString(code)
  const seen = new Set<string>()
  walk(parseAst(code) as any, {
    enter(node: any) {
      rewriteRemoteImport(node, magicString, remotes, seen)
    }
  })
  return magicString.toString()
}

test('two imports of one remote module load it once and leave no static import', () => {
  const out = rewrite(
    `import A from 'remote/x'\nimport {b as c} from 'remote/x'\nconsole.log(A, c)`
  )
  expect(out).not.toMatch(/from 'remote\/x'/)
  expect(out.match(/__federation_method_getRemote/g)).toHaveLength(1)
  expect(out).toMatch(
    'let A = __federation_runtime.__federation_method_unwrapDefault(__federation_var_remotex);'
  )
  expect(out).toMatch('let {b: c} = __federation_var_remotex;')
})

test('namespace import binds the whole module', () => {
  expect(rewrite(`import * as ns from 'remote/y'`)).toMatch(
    'let ns = __federation_var_remotey;'
  )
})

test('export from a remote module re-exports it', () => {
  const out = rewrite(`export {a, b as c} from 'remote/x'`)
  expect(out).toMatch(
    'const {a: __federation_var_remotex_a, b: __federation_var_remotex_b} = __federation_var_remotex;'
  )
  expect(out).toMatch(
    'export {__federation_var_remotex_a as a, __federation_var_remotex_b as c};'
  )
})

test('dynamic import and non-remote imports', () => {
  const out = rewrite(
    `import vue from 'vue'\nimport('remote/x')\nimport y from 'remotey/z'`
  )
  expect(out).toMatch(`import vue from 'vue'`)
  expect(out).toMatch(`import y from 'remotey/z'`)
  expect(out).toMatch(
    `__federation_runtime.__federation_method_getRemote("remote", "./x").then(module=>__federation_runtime.__federation_method_wrapDefault(module, true))`
  )
})

test('remote names are matched literally', () => {
  const { remotes } = createContext({
    remotes: { 'a.b': 'http://x/remoteEntry.js' }
  })
  expect(remotes[0].regexp.test('a.b/x')).toBe(true)
  expect(remotes[0].regexp.test('aXb/x')).toBe(false)
})
