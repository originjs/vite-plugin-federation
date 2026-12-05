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

// Runtime behind importShared(): take a shared package from the share scope
// a host registered, else fall back to this build's own copy. Shipped as source
// text; the plugin generates the createImportShared() call.

/**
 * @param {Record<string, {url: string, import: boolean, requiredVersion?: string}>} moduleMap
 *   this build's own copy of every shared package
 * @param {(version: string, range: string) => boolean} satisfy
 */
export function createImportShared(moduleMap, satisfy) {
  const currentImports = {}
  const moduleCache = Object.create(null)

  function federationImport(name) {
    // vite-plugin-top-level-await: exports are only set once module.__tla settles
    currentImports[name] ??= import(/* @vite-ignore */ name).then(
      async (m) => (await m.__tla, m)
    )
    return currentImports[name]
  }

  async function importShared(name, shareScope = 'default') {
    return (
      moduleCache[name] ??
      ((await getSharedFromRuntime(name, shareScope)) ||
        getSharedFromLocal(name))
    )
  }

  async function getSharedFromRuntime(name, shareScope = 'default') {
    let module = null
    if (globalThis?.__federation_shared__?.[shareScope]?.[name]) {
      const versionObj = globalThis.__federation_shared__[shareScope][name]
      const requiredVersion = moduleMap[name]?.requiredVersion
      if (requiredVersion) {
        const versionKey = Object.keys(versionObj).find((version) =>
          satisfy(version, requiredVersion)
        )
        if (versionKey) {
          module = await (await versionObj[versionKey].get())()
        } else {
          console.warn(
            `[federation] shared "${name}": provided version(s) ${Object.keys(
              versionObj
            ).join(
              ', '
            )} do not satisfy requiredVersion "${requiredVersion}", using local copy`
          )
        }
      } else {
        const versionKey = Object.keys(versionObj)[0]
        module = await (await versionObj[versionKey].get())()
      }
    }
    if (module) {
      return flattenModule(module, name)
    }
  }

  async function getSharedFromLocal(name) {
    if (moduleMap[name]?.import) {
      const module = await federationImport(moduleMap[name].url)
      return flattenModule(module, name)
    } else {
      console.error(
        `consumer config import=false,so cant use callback shared module`
      )
    }
  }

  function flattenModule(module, name) {
    // use a shared module which export default a function will getting error 'TypeError: xxx is not a function'
    if (typeof module.default === 'function') {
      Object.keys(module).forEach((key) => {
        if (key !== 'default') {
          module.default[key] = module[key]
        }
      })
      moduleCache[name] = module.default
      return module.default
    }
    if (module.default) module = Object.assign({}, module.default, module)
    moduleCache[name] = module
    return module
  }

  return {
    importShared,
    importSharedRuntime: getSharedFromRuntime,
    importSharedLocal: getSharedFromLocal
  }
}
