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
import { createRemotesMap, Remote, REMOTE_FROM_PARAMETER } from './utils'

// local name the rewritten code imports the runtime under; a namespace import
// never clashes with a user's own `import {...} from 'virtual:__federation__'`
export const RUNTIME = '__federation_runtime'
export const RUNTIME_IMPORT = `import * as ${RUNTIME} from '__federation__';\n`

export function remoteRuntimeCode(
  remotes: Remote[],
  shareScopeCode: string,
  shareScope: string
): string {
  // language=JS
  return `
${createRemotesMap(remotes)}
const currentImports = {}
const loadJS = async (url, fn) => {
  const resolvedUrl = typeof url === 'function' ? await url() : url;
  const script = document.createElement('script')
  script.type = 'text/javascript';
  script.onload = fn;
  script.src = resolvedUrl;
  document.getElementsByTagName('head')[0].appendChild(script);
}

async function __federation_import(name) {
  // vite-plugin-top-level-await: exports are only set once module.__tla settles
  currentImports[name] ??= import(/* @vite-ignore */ name).then(async m => (await m.__tla, m))
  return currentImports[name]
}

function get(name, ${REMOTE_FROM_PARAMETER}) {
  return __federation_import(name).then(module => () => {
    if (${REMOTE_FROM_PARAMETER} === 'webpack') {
      return Object.prototype.toString.call(module).indexOf('Module') > -1 && module.default ? module.default : module
    }
    return module
  })
}

function merge(obj1, obj2) {
  const mergedObj = Object.assign(obj1, obj2);
  for (const key of Object.keys(mergedObj)) {
    if (mergedObj[key] !== null && typeof mergedObj[key] === 'object' && typeof obj2[key] === 'object') {
      mergedObj[key] = merge(mergedObj[key], obj2[key]);
    }
  }
  return mergedObj;
}

const wrapShareModule = ${REMOTE_FROM_PARAMETER} => {
  return merge({
    ${shareScopeCode}
  }, (globalThis.__federation_shared__ || {})[${JSON.stringify(
    shareScope
  )}] || {});
}

async function __federation_method_ensure(remoteId) {
  const remote = remotesMap[remoteId];
  if (remote.inited) {
    return remote.lib;
  }
  if ('var' === remote.format) {
    // loading js with script tag
    return new Promise(resolve => {
      const callback = () => {
        if (!remote.inited) {
          remote.lib = window[remoteId];
          remote.lib.init(wrapShareModule(remote.from));
          remote.inited = true;
        }
        resolve(remote.lib);
      }
      return loadJS(remote.url, callback);
    });
  }
  if (['esm', 'systemjs'].includes(remote.format)) {
    // loading js with import(...)
    const url = typeof remote.url === 'function' ? await remote.url() : remote.url;
    const lib = await import(/* @vite-ignore */ url);
    if (!remote.inited) {
      remote.lib = lib;
      remote.lib.init(wrapShareModule(remote.from));
      remote.inited = true;
    }
    return remote.lib;
  }
}

function __federation_method_unwrapDefault(module) {
  return (module?.__esModule || module?.[Symbol.toStringTag] === 'Module') ? module.default : module
}

function __federation_method_wrapDefault(module, need) {
  if (!module?.default && need) {
    let obj = Object.create(null);
    obj.default = module;
    obj.__esModule = true;
    return obj;
  }
  return module;
}

function __federation_method_getRemote(remoteName, componentName) {
  return __federation_method_ensure(remoteName).then((remote) => remote.get(componentName).then(factory => factory()));
}

function __federation_method_setRemote(remoteName, remoteConfig) {
  remotesMap[remoteName] = remoteConfig;
}

export {
  __federation_method_ensure,
  __federation_method_getRemote,
  __federation_method_setRemote,
  __federation_method_unwrapDefault,
  __federation_method_wrapDefault
}
`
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
