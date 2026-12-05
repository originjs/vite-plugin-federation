// *****************************************************************************
// Copyright (C) 2022 Origin.js and others.
//
// This program and the accompanying materials are licensed under Mulan PSL v2.
// You can use this software according to the terms and conditions of the Mulan PSL v2.
// You may obtain a copy of Mulan PSL v2 at:
//          http://license.coscl.org.cn/MulanPSL2
// THIS SOFTWARE IS PROVIDED ON AN "AS IS" BASIS, WITHOUT WARRANTIES OF ANY KIND,
// EITHER EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO NON-INFRINGEMENT,
// MERCHANTABILITY OR FIT FOR A PARTICULAR PURPOSE.
// See the Mulan PSL v2 for more details.
//
// SPDX-License-Identifier: MulanPSL-2.0
// *****************************************************************************

// Host side of remotes, shared by dev and build: the `__federation__` runtime
// module and the rewrite of `import ... from 'remote/x'` into calls to it.

import type MagicString from 'magic-string'
import type { Rollup } from 'vite'
import type { Remote } from './utils'
import remoteRuntime from './runtime/remote.js?raw'

// local name the rewritten code imports the runtime under; a namespace import
// never clashes with a user's own `import {...} from 'virtual:__federation__'`
export const RUNTIME = '__federation_runtime'
export const RUNTIME_IMPORT = `import * as ${RUNTIME} from '__federation__';\n`

/** A package the host provides to its remotes; `url` is JS code evaluating to the URL. */
export interface ProvidedShared {
  name: string
  // undefined renders as the key 'undefined', as it always has
  version?: string | false
  url: string
  loaded?: boolean
}

const remotesMapCode = (remotes: Remote[]) =>
  `{${remotes
    .map(({ id, config }) => {
      const external = config.external[0]
      // externalType 'promise': `external` is JS code returning the URL
      const url =
        config.externalType === 'promise'
          ? `()=>${external}`
          : JSON.stringify(external)
      return `${JSON.stringify(id)}:{url:${url},format:${JSON.stringify(
        config.format
      )},from:${JSON.stringify(config.from)}}`
    })
    .join(',')}}`

/** Virtual modules for `virtual:__federation__`: the runtime source and its config. */
export function remoteRuntimeModules(
  remotes: Remote[],
  getShared: (
    this: Rollup.PluginContext
  ) => ProvidedShared[] | Promise<ProvidedShared[]>,
  shareScope: string
) {
  return {
    __federation_runtime_remote: () => remoteRuntime,
    async __federation__(this: Rollup.PluginContext) {
      const shared = (await getShared.call(this))
        .map(
          ({ name, version, url, loaded }) =>
            `${JSON.stringify(name)}:{version:${JSON.stringify(
              String(version)
            )},url:${url}${loaded ? ',loaded:1' : ''}}`
        )
        .join(',')
      return `import { createRemoteRuntime } from 'virtual:__federation_runtime_remote'
export const {
  __federation_method_ensure,
  __federation_method_getRemote,
  __federation_method_setRemote,
  __federation_method_unwrapDefault,
  __federation_method_wrapDefault
} = createRemoteRuntime({
  remotesMap: ${remotesMapCode(remotes)},
  shareScope: ${JSON.stringify(shareScope)},
  shared: {${shared}}
})
`
    }
  }
}

/**
 * Rewrites one import/export node that points at a remote module.
 * `seen` maps a remote module id to the variable already holding it in this file.
 * Returns true when the node was a remote import (the runtime import is then needed).
 */
export function rewriteRemoteImport(
  node: any,
  magicString: MagicString,
  remotes: Remote[],
  seen: Set<string>
): boolean {
  if (
    node.type !== 'ImportExpression' &&
    node.type !== 'ImportDeclaration' &&
    node.type !== 'ExportNamedDeclaration'
  ) {
    return false
  }
  const moduleId = node.source?.value
  if (typeof moduleId !== 'string') return false
  const remote = remotes.find((r) => r.regexp.test(moduleId))
  if (!remote) return false

  const getRemote = `${RUNTIME}.__federation_method_getRemote(${JSON.stringify(
    remote.id
  )}, ${JSON.stringify(`.${moduleId.slice(remote.id.length)}`)})`

  if (node.type === 'ImportExpression') {
    magicString.overwrite(
      node.start,
      node.end,
      `${getRemote}.then(module=>${RUNTIME}.__federation_method_wrapDefault(module, ${
        remote.config.from === 'vite'
      }))`
    )
    return true
  }

  // static import/export: load each remote module once per file, later declarations reuse it
  const varName = `__federation_var_${moduleId.replace(/[@/\\.-]/g, '')}`
  if (seen.has(moduleId)) {
    magicString.remove(node.start, node.end)
  } else {
    seen.add(moduleId)
    magicString.overwrite(
      node.start,
      node.end,
      `const ${varName} = await ${getRemote};`
    )
  }

  if (node.type === 'ImportDeclaration') {
    const named: string[] = []
    for (const spec of node.specifiers) {
      if (spec.type === 'ImportDefaultSpecifier') {
        // import a from 'remote/x'
        magicString.appendRight(
          node.end,
          `\nlet ${spec.local.name} = ${RUNTIME}.__federation_method_unwrapDefault(${varName});`
        )
      } else if (spec.type === 'ImportNamespaceSpecifier') {
        // import * as a from 'remote/x'
        magicString.appendRight(
          node.end,
          `\nlet ${spec.local.name} = ${varName};`
        )
      } else {
        // import {a, b as c} from 'remote/x'
        const imported = spec.imported.name
        const local = spec.local.name
        named.push(imported === local ? local : `${imported}: ${local}`)
      }
    }
    if (named.length) {
      magicString.appendRight(
        node.end,
        `\nlet {${named.join(', ')}} = ${varName};`
      )
    }
  } else if (node.specifiers.length) {
    // export {a, b as c} from 'remote/x'
    const locals: string[] = []
    const exports: string[] = []
    for (const spec of node.specifiers) {
      const local = `${varName}_${spec.local.name}`
      locals.push(`${spec.local.name}: ${local}`)
      exports.push(`${local} as ${spec.exported.name}`)
    }
    magicString.append(
      `\nconst {${locals.join(', ')}} = ${varName};\nexport {${exports.join(
        ', '
      )}};\n`
    )
  }
  return true
}
