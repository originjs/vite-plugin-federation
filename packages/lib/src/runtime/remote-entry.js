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

// Runtime of a remote's remoteEntry.js (get / init / dynamicLoadingCss).
// Shipped as source text; the plugin generates the createRemoteEntry() call.

const exportSet = new Set([
  'Module',
  '__esModule',
  'default',
  '_export_sfc',
  '__tla'
])

/**
 * @param {object} config
 * @param {string} config.filename remoteEntry file name, to find the remote's own URL
 * @param {string} config.base vite `base` of the remote
 * @param {string} [config.name] federation name of the remote
 * @param {Record<string, {path: string, css: string[], dontAppendStylesToHead: boolean}>} config.exposes
 *   chunk path and css files of every exposed module, filled in at generateBundle
 */
export function createRemoteEntry({ filename, base, name, exposes }) {
  const currentImports = {}
  const seen = {}

  const dynamicLoadingCss = (
    cssFilePaths,
    dontAppendStylesToHead,
    exposeItemName
  ) => {
    if (!cssFilePaths.length) return
    const metaUrl = import.meta.url
    if (typeof metaUrl === 'undefined') {
      console.warn(
        'The remote style takes effect only when the build.target option in the vite.config.ts file is higher than that of "es2020".'
      )
      return
    }

    const curUrl = metaUrl.substring(0, metaUrl.lastIndexOf(filename))

    cssFilePaths.forEach((cssPath) => {
      let href = ''
      const baseUrl = base || curUrl
      if (baseUrl) {
        const trimmer = {
          trailing: (path) => (path.endsWith('/') ? path.slice(0, -1) : path),
          leading: (path) => (path.startsWith('/') ? path.slice(1) : path)
        }
        const isAbsoluteUrl = (url) =>
          url.startsWith('http') || url.startsWith('//')

        const cleanBaseUrl = trimmer.trailing(baseUrl)
        const cleanCssPath = trimmer.leading(cssPath)
        const cleanCurUrl = trimmer.trailing(curUrl)

        if (isAbsoluteUrl(baseUrl)) {
          href = [cleanBaseUrl, cleanCssPath].filter(Boolean).join('/')
        } else if (cleanCurUrl.includes(cleanBaseUrl)) {
          href = [cleanCurUrl, cleanCssPath].filter(Boolean).join('/')
        } else {
          href = [cleanCurUrl + cleanBaseUrl, cleanCssPath]
            .filter(Boolean)
            .join('/')
        }
      } else {
        href = cssPath
      }

      if (dontAppendStylesToHead) {
        const key = 'css__' + name + '__' + exposeItemName
        window[key] = window[key] || []
        window[key].push(href)
        return
      }

      if (href in seen) return
      seen[href] = true

      const element = document.createElement('link')
      element.rel = 'stylesheet'
      element.href = href
      document.head.appendChild(element)
    })
  }

  function federationImport(path) {
    // vite-plugin-top-level-await: exports are only set once module.__tla settles
    currentImports[path] ??= import(/* @vite-ignore */ path).then(
      async (m) => (await m.__tla, m)
    )
    return currentImports[path]
  }

  const get = (module) => {
    const expose = exposes[module]
    if (!expose) throw new Error('Can not find remote module ' + module)
    dynamicLoadingCss(expose.css, expose.dontAppendStylesToHead, module)
    // a module that only has a default export is handed out as that export
    return federationImport(expose.path).then((m) =>
      Object.keys(m).every((key) => exportSet.has(key))
        ? () => m.default
        : () => m
    )
  }

  const init = (shareScope) => {
    globalThis.__federation_shared__ = globalThis.__federation_shared__ || {}
    Object.entries(shareScope).forEach(([key, value]) => {
      for (const [versionKey, versionValue] of Object.entries(value)) {
        const scope = versionValue.scope || 'default'
        globalThis.__federation_shared__[scope] =
          globalThis.__federation_shared__[scope] || {}
        const shared = globalThis.__federation_shared__[scope]
        ;(shared[key] = shared[key] || {})[versionKey] = versionValue
      }
    })
  }

  return { get, init, dynamicLoadingCss }
}
