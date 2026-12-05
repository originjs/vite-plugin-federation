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

import { walk } from 'estree-walker'
import MagicString from 'magic-string'
import path from 'node:path'
import type { VitePluginFederationOptions } from 'types'
import type { PluginHooks } from '../../types/pluginHooks'
import type { FederationContext } from '../public'
import { injectToHead, toPreloadTag } from '../utils'
import {
  remoteRuntimeModules,
  rewriteRemoteImport,
  RUNTIME_IMPORT
} from '../remote'
import type { ResolvedConfig, Rollup } from 'vite'

function joinUrlSegments(a: string, b: string): string {
  if (!a || !b) {
    return a || b || ''
  }
  if (a[a.length - 1] === '/') {
    a = a.substring(0, a.length - 1)
  }
  if (b[0] !== '/') {
    b = '/' + b
  }
  return a + b
}

function toOutputFilePathWithoutRuntime(
  filename: string,
  type: 'asset' | 'public',
  hostId: string,
  hostType: 'js' | 'css' | 'html',
  config: ResolvedConfig,
  toRelative: (filename: string, hostId: string) => string
): string {
  const { renderBuiltUrl } = config.experimental
  let relative = config.base === '' || config.base === './'
  if (renderBuiltUrl) {
    const result = renderBuiltUrl(filename, {
      hostId,
      hostType,
      type,
      ssr: !!config.build.ssr
    })
    if (typeof result === 'object') {
      if (result.runtime) {
        throw new Error(
          `{ runtime: "${result.runtime}" } is not supported for assets in ${hostType} files: ${filename}`
        )
      }
      if (typeof result.relative === 'boolean') {
        relative = result.relative
      }
    } else if (result) {
      return result
    }
  }
  if (relative && !config.build.ssr) {
    return toRelative(filename, hostId)
  } else {
    return joinUrlSegments(config.base, filename)
  }
}

export function prodRemotePlugin(
  options: VitePluginFederationOptions,
  ctx: FederationContext
): PluginHooks {
  const shareScope = options.shareScope || 'default'
  // a module can only import a remote or a shared package if it mentions its name
  const names = [
    ...ctx.remotes.map((r) => r.id),
    ...ctx.shared.map((s) => s[0] as string)
  ]

  return {
    name: 'originjs:remote-production',
    virtualFiles: remoteRuntimeModules(
      ctx.remotes,
      () =>
        ctx.shared.map(([name, obj]) => ({
          name,
          version: obj.version,
          url: `import.meta.ROLLUP_FILE_URL_${obj.emitFile}`,
          loaded: true
        })),
      shareScope
    ),

    transform(this: Rollup.TransformPluginContext, code: string) {
      if (!(ctx.isHost || ctx.isShared)) return
      if (!names.some((name) => code.includes(name))) return

      let ast: Rollup.ProgramNode | null = null
      try {
        ast = this.parse(code)
      } catch (err) {
        console.error(err)
      }
      if (!ast) {
        return null
      }

      const magicString = new MagicString(code)
      const seenRemotes = new Set<string>()
      let requiresRuntime = false
      let hasImportShared = false
      let modify = false

      walk(ast, {
        enter(node: any) {
          // handle share, eg. replace import {a} from b  -> const a = importShared('b')
          if (
            node.type === 'ImportDeclaration' &&
            ctx.shared.some((sharedInfo) => sharedInfo[0] === node.source.value)
          ) {
            const moduleName = node.source.value
            if (!node.specifiers?.length) {
              // invalid import , like import './__federation_shared_lib.js' , and remove it
              magicString.remove(node.start, node.end)
              modify = true
              return
            }
            const named: string[] = []
            let defaultName: string | null = null
            for (const spec of node.specifiers) {
              if (spec.imported?.name) {
                named.push(
                  spec.imported.name === spec.local.name
                    ? spec.local.name
                    : `${spec.imported.name}:${spec.local.name}`
                )
              } else {
                defaultName = spec.local.name
              }
            }
            hasImportShared = true
            const importShared = `await importShared('${moduleName}')`
            let line = ''
            if (defaultName && named.length) {
              // import a, {b} from 'c' -> const a = await importShared('c'); const {b} = a;
              line = `const ${defaultName} = ${importShared};\nconst {${named.join(
                ','
              )}} = ${defaultName};\n`
            } else if (defaultName) {
              line = `const ${defaultName} = ${importShared};\n`
            } else {
              line = `const {${named.join(',')}} = ${importShared};\n`
            }
            magicString.overwrite(node.start, node.end, line)
            return
          }

          // handle remote import , eg replace import {a} from 'remote/b' to dynamic import
          if (
            rewriteRemoteImport(node, magicString, ctx.remotes, seenRemotes)
          ) {
            requiresRuntime = true
          }
        }
      })

      if (requiresRuntime) {
        magicString.prepend(RUNTIME_IMPORT)
      }
      if (hasImportShared) {
        magicString.prepend(
          `import {importShared} from '\0virtual:__federation_fn_import';\n`
        )
      }
      if (requiresRuntime || hasImportShared || modify) {
        return {
          code: magicString.toString(),
          map: magicString.generateMap({ hires: true })
        }
      }
    },

    generateBundle(options, bundle) {
      // shared chunks that ask for <link rel="modulepreload"> in the host html
      const sharedFiles = ctx.shared
        .filter(([, s]) => s.modulePreload && s.emitFile)
        .map(([, s]) => this.getFileName(s.emitFile!))
        .filter((fileName) => bundle[fileName])
      if (!sharedFiles.length) return

      const resolvedConfig = ctx.config!
      const getImportedChunks = (
        chunk: Rollup.OutputChunk,
        satisfy: (chunk: Rollup.OutputChunk) => boolean,
        seen: Set<string> = new Set()
      ): Rollup.OutputChunk[] => {
        const chunks: Rollup.OutputChunk[] = []
        chunk.imports.forEach((file) => {
          const importee = bundle[file]
          if (importee) {
            if (importee.type === 'chunk' && !seen.has(file)) {
              if (satisfy(importee)) {
                seen.add(file)
                chunks.push(...getImportedChunks(importee, satisfy, seen))
                chunks.push(importee)
              }
            }
          }
        })
        return chunks
      }

      for (const fileName in bundle) {
        const file = bundle[fileName]
        if (file.type !== 'asset' || !fileName.endsWith('.html')) continue
        const htmlAsset = file as Rollup.OutputAsset
        let html = htmlAsset.source as string
        const htmlPath = htmlAsset.fileName
        const basePath =
          resolvedConfig.base === './' || resolvedConfig.base === ''
            ? path.posix.join(
                path.posix.relative(htmlAsset.fileName, '').slice(0, -2),
                './'
              )
            : resolvedConfig.base

        const toOutputFilePath = (filename: string) =>
          toOutputFilePathWithoutRuntime(
            filename,
            'asset',
            htmlPath,
            'html',
            resolvedConfig,
            (filename) => basePath + filename
          )

        const importFiles = sharedFiles
          .filter((item) => !html.includes(toOutputFilePath(item)))
          .flatMap((item) => {
            const importFiles = getImportedChunks(
              bundle[item] as Rollup.OutputChunk,
              (chunk) => !html.includes(toOutputFilePath(chunk.fileName))
            ).map((item) => item.fileName)
            return [item, ...importFiles].map((item) => toOutputFilePath(item))
          })

        html = injectToHead(
          html,
          [...new Set(importFiles)].map((item) => toPreloadTag(item))
        )
        htmlAsset.source = html
      }
    }
  }
}
