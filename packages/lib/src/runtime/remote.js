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

// Host runtime behind `virtual:__federation__` (dev and build). Shipped as source
// text and loaded as a virtual module; the plugin only generates the call to
// createRemoteRuntime() with this build's config.

/**
 * @param {object} config
 * @param {Record<string, {url: string | (() => Promise<string>), format: string, from: string}>} config.remotesMap
 * @param {string} config.shareScope
 * @param {Record<string, {version: string, url: string, loaded?: number}>} config.shared
 *   packages this host provides to its remotes
 */
export function createRemoteRuntime({ remotesMap, shareScope, shared }) {
  const currentImports = {}

  const loadJS = async (url, fn) => {
    const resolvedUrl = typeof url === 'function' ? await url() : url
    const script = document.createElement('script')
    script.type = 'text/javascript'
    script.onload = fn
    script.src = resolvedUrl
    document.getElementsByTagName('head')[0].appendChild(script)
  }

  function federationImport(name) {
    // vite-plugin-top-level-await: exports are only set once module.__tla settles
    currentImports[name] ??= import(/* @vite-ignore */ name).then(
      async (m) => (await m.__tla, m)
    )
    return currentImports[name]
  }

  function get(name, remoteFrom) {
    return federationImport(name).then((module) => () => {
      if (remoteFrom === 'webpack') {
        return Object.prototype.toString.call(module).indexOf('Module') > -1 &&
          module.default
          ? module.default
          : module
      }
      return module
    })
  }

  function merge(obj1, obj2) {
    const mergedObj = Object.assign(obj1, obj2)
    for (const key of Object.keys(mergedObj)) {
      if (
        mergedObj[key] !== null &&
        typeof mergedObj[key] === 'object' &&
        typeof obj2[key] === 'object'
      ) {
        mergedObj[key] = merge(mergedObj[key], obj2[key])
      }
    }
    return mergedObj
  }

  // the share scope handed to a remote's init(): what this host provides,
  // plus whatever is already registered globally
  const wrapShareModule = (remoteFrom) => {
    const scope = {}
    for (const [name, { version, url, loaded }] of Object.entries(shared)) {
      const entry = { get: () => get(url, remoteFrom) }
      if (loaded) entry.loaded = loaded
      scope[name] = { [version]: entry }
    }
    return merge(
      scope,
      (globalThis.__federation_shared__ || {})[shareScope] || {}
    )
  }

  async function __federation_method_ensure(remoteId) {
    const remote = remotesMap[remoteId]
    if (remote.inited) {
      return remote.lib
    }
    if ('var' === remote.format) {
      // loading js with script tag
      return new Promise((resolve) => {
        const callback = () => {
          if (!remote.inited) {
            remote.lib = window[remoteId]
            remote.lib.init(wrapShareModule(remote.from))
            remote.inited = true
          }
          resolve(remote.lib)
        }
        return loadJS(remote.url, callback)
      })
    }
    if (['esm', 'systemjs'].includes(remote.format)) {
      // loading js with import(...)
      const url =
        typeof remote.url === 'function' ? await remote.url() : remote.url
      const lib = await import(/* @vite-ignore */ url)
      if (!remote.inited) {
        remote.lib = lib
        remote.lib.init(wrapShareModule(remote.from))
        remote.inited = true
      }
      return remote.lib
    }
  }

  function __federation_method_unwrapDefault(module) {
    return module?.__esModule || module?.[Symbol.toStringTag] === 'Module'
      ? module.default
      : module
  }

  function __federation_method_wrapDefault(module, need) {
    if (!module?.default && need) {
      const obj = Object.create(null)
      obj.default = module
      obj.__esModule = true
      return obj
    }
    return module
  }

  function __federation_method_getRemote(remoteName, componentName) {
    return __federation_method_ensure(remoteName).then((remote) =>
      remote.get(componentName).then((factory) => factory())
    )
  }

  function __federation_method_setRemote(remoteName, remoteConfig) {
    remotesMap[remoteName] = remoteConfig
  }

  return {
    __federation_method_ensure,
    __federation_method_getRemote,
    __federation_method_setRemote,
    __federation_method_unwrapDefault,
    __federation_method_wrapDefault
  }
}
