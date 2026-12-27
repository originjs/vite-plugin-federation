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

import { basename, relative, dirname } from 'path'
import { removeNonRegLetter, NAME_CHAR_REG } from '../utils'
import type { FederationContext } from '../public'
import type { Rollup } from 'vite'
import type { VitePluginFederationOptions } from 'types'
import type { PluginHooks } from '../../types/pluginHooks'
import remoteEntryRuntime from '../runtime/remote-entry.js?raw'

// Final chunk file names are only known in generateBundle, so remoteEntry carries
// one token per exposed module and generateBundle swaps in the real values.
// The css token is a whole string literal (quotes included) replaced by an array.
const exposePathToken = (i: number) => `__federation_expose_${i}__`
const exposeCssToken = (i: number) => `__federation_expose_css_${i}__`

export function prodExposePlugin(
  options: VitePluginFederationOptions,
  ctx: FederationContext
): PluginHooks {
  const remoteEntryId = `__remoteEntryHelper__${options.filename}`
  let remoteEntryRef: string | undefined

  const remoteEntryCode = () => {
    const exposes = ctx.expose
      .map(
        ([key, config], i) =>
          `${JSON.stringify(key)}:{path:'${exposePathToken(
            i
          )}',css:'${exposeCssToken(
            i
          )}',dontAppendStylesToHead:${!!config.dontAppendStylesToHead}}`
      )
      .join(',')
    return `import { createRemoteEntry } from 'virtual:__federation_runtime_remote_entry'
export const { get, init, dynamicLoadingCss } = createRemoteEntry({
  filename: ${JSON.stringify(options.filename)},
  base: ${JSON.stringify(ctx.config?.base || '')},
  name: ${JSON.stringify(options.name)},
  exposes: {${exposes}}
})
`
  }

  return {
    name: 'originjs:expose-production',
    virtualFiles: {
      [remoteEntryId]: remoteEntryCode,
      __federation_runtime_remote_entry: () => remoteEntryRuntime
    },

    buildStart() {
      // if we don't expose any modules, there is no need to emit file
      if (!ctx.isRemote) return
      remoteEntryRef = this.emitFile({
        fileName: `${ctx.assetsDir ? ctx.assetsDir + '/' : ''}${
          options.filename
        }`,
        type: 'chunk',
        id: remoteEntryId,
        preserveSignature: 'strict'
      })
      for (const expose of ctx.expose) {
        expose[1].emitFile = this.emitFile({
          type: 'chunk',
          id: expose[1].import,
          name: `__federation_expose_${removeNonRegLetter(
            expose[1].name || expose[0],
            NAME_CHAR_REG
          )}`,
          preserveSignature: 'allow-extension'
        })
      }
    },

    generateBundle(_options, bundle) {
      if (!remoteEntryRef) return
      const remoteEntryChunk = bundle[
        this.getFileName(remoteEntryRef)
      ] as Rollup.OutputChunk
      const config = ctx.config
      const base = config?.base?.replace(/\/+$/, '')
      const cssFiles = Object.keys(bundle).filter((name) =>
        name.endsWith('.css')
      )

      // css files the chunk (and everything it imports) needs
      const cssOf = (chunk: Rollup.OutputChunk): string[] => {
        // when build.cssCodeSplit: false, all files are aggregated into style.xxxxxxxx.css
        if (config && !config.build.cssCodeSplit) return cssFiles
        const css = new Set<string>()
        const visited = new Set<string>()
        const visit = (fileName: string) => {
          const dep = bundle[fileName]
          if (visited.has(fileName) || dep?.type !== 'chunk') return
          visited.add(fileName)
          for (const cssFile of dep.viteMetadata?.importedCss ?? []) {
            if (bundle[cssFile]) css.add(cssFile)
          }
          dep.imports.forEach(visit)
        }
        visit(chunk.fileName)
        return [...css]
      }

      let code = remoteEntryChunk.code
      ctx.expose.forEach((expose, i) => {
        const chunk = bundle[
          this.getFileName(expose[1].emitFile!)
        ] as Rollup.OutputChunk
        const slashPath = relative(
          dirname(remoteEntryChunk.fileName),
          chunk.fileName
        ).replace(/\\/g, '/')
        const importPath = base
          ? [base, config?.build?.assetsDir?.replace(/\/+$/, ''), slashPath]
              .filter(Boolean)
              .join('/')
          : `./${slashPath}`
        const css = JSON.stringify(cssOf(chunk).map((file) => basename(file)))
        code = code
          .replace(exposePathToken(i), () => importPath)
          .replace(new RegExp(`(["'])${exposeCssToken(i)}\\1`), () => css)
      })
      remoteEntryChunk.code = code
    }
  }
}
