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

import type { PluginHooks } from '../../types/pluginHooks'
import {
  NAME_CHAR_REG,
  Parsed,
  ParsedShared,
  removeNonRegLetter
} from '../utils'
import type { FederationContext } from '../public'
import { basename, join, resolve } from 'path'
import { existsSync, readdirSync, readFileSync, statSync } from 'fs'
const SHARED_IMPORT_PREFIX = '\0virtual:__federation_shared_import:'
import importSharedRuntime from '../runtime/import-shared.js?raw'

export function prodSharedPlugin(ctx: FederationContext): PluginHooks {
  const shareNames = new Set(
    ctx.shared.map((value) =>
      removeNonRegLetter(value[0] as string, NAME_CHAR_REG)
    )
  )
  const isRemote = ctx.isRemote
  const isHost = ctx.isHost && !ctx.isRemote

  return {
    name: 'originjs:shared-production',
    virtualFiles: {
      __federation_runtime_import_shared: () => importSharedRuntime,
      // this build's own copy of every shared package, for the local fallback
      __federation_fn_import: () => {
        const moduleMap = ctx.shared
          .filter(([, info]) => info.generate)
          .map(
            ([name, info]) =>
              `${JSON.stringify(name)}:{url:import.meta.ROLLUP_FILE_URL_${
                info.emitFile
              },import:${!!info.import}${
                info.requiredVersion
                  ? `,requiredVersion:${JSON.stringify(info.requiredVersion)}`
                  : ''
              }}`
          )
          .join(',')
        return `import { satisfy } from '__federation_fn_satisfy'
import { createImportShared } from 'virtual:__federation_runtime_import_shared'
export const { importShared, importSharedRuntime, importSharedLocal } =
  createImportShared({${moduleMap}}, satisfy)
`
      }
    },

    // The transform in remote-production only rewrites ESM `import ... from 'react'`.
    // Imports it never sees (CJS `require('react')` inside react-dom, react/jsx-runtime,
    // react/compiler-runtime...) would bundle a second, private copy of the package.
    // Route every remaining import of a shared name through importShared as well.
    // The emitted shared chunk itself has no importer, so it still gets the real package.
    resolveId(source, importer) {
      if (importer && ctx.shared.some((item) => item[0] === source)) {
        return SHARED_IMPORT_PREFIX + source
      }
    },

    load(id) {
      if (id.startsWith(SHARED_IMPORT_PREFIX)) {
        const name = JSON.stringify(id.slice(SHARED_IMPORT_PREFIX.length))
        return {
          code: `import {importShared} from '\\0virtual:__federation_fn_import';\nexport default await importShared(${name});\n`,
          // named imports (and CJS property access) read from the shared module object
          syntheticNamedExports: true
        }
      }
    },

    options(inputOptions) {
      if (shareNames.size) {
        // remove item which is both in external and shared
        inputOptions.external = (
          inputOptions.external as (string | RegExp)[]
        )?.filter((item) => {
          if (item instanceof RegExp)
            return ![...shareNames].some((key) => item.test(key))
          return !shareNames.has(removeNonRegLetter(item, NAME_CHAR_REG))
        })
      }
      return inputOptions
    },

    async buildStart() {
      // forEach and collect dir
      const collectDirFn = (filePath: string, collect: string[]) => {
        const files = readdirSync(filePath)
        files.forEach((name) => {
          const tempPath = join(filePath, name)
          const isDir = statSync(tempPath).isDirectory()
          if (isDir) {
            collect.push(tempPath)
            collectDirFn(tempPath, collect)
          }
        })
      }

      const monoRepos: { arr: string[]; root: Parsed<ParsedShared> }[] = []
      const currentDir = resolve()
      //  try to get every module package.json file
      for (const arr of ctx.shared) {
        const dirPaths: string[] = []
        // every host provides versions to its remotes, also one that is a remote itself;
        // only a pure host fails (or expands a monorepo dir) when there is no package.json
        if (
          ctx.isHost &&
          !arr[1].version &&
          !arr[1].manuallyPackagePathSetting
        ) {
          const packageJsonPath = (
            await this.resolve(`${arr[1].packagePath}/package.json`)
          )?.id
          if (packageJsonPath) {
            const packageJson = JSON.parse(
              readFileSync(packageJsonPath, { encoding: 'utf-8' })
            )
            arr[1].version = packageJson.version
          } else if (isHost) {
            arr[1].removed = true
            const dir = join(currentDir, 'node_modules', arr[0])
            if (existsSync(dir) && statSync(dir).isDirectory()) {
              collectDirFn(dir, dirPaths)
            } else {
              this.error(`cant resolve "${arr[1].packagePath}"`)
            }

            if (dirPaths.length > 0) {
              monoRepos.push({ arr: dirPaths, root: arr })
            }
          }

          if (isHost && !arr[1].removed && !arr[1].version) {
            this.error(
              `No description file or no version in description file (usually package.json) of ${arr[0]}. Add version to description file, or manually specify version in shared config.`
            )
          }
        }
      }
      ctx.shared = ctx.shared.filter(([, info]) => !info.removed)
      // assign version to monoRepo
      if (monoRepos.length > 0) {
        for (const monoRepo of monoRepos) {
          for (const id of monoRepo.arr) {
            try {
              const idResolve = await this.resolve(id)
              if (idResolve?.id) {
                ctx.shared.push([
                  `${monoRepo.root[0]}/${basename(id)}`,
                  // no version / generate: not provided to remotes, not in the local moduleMap
                  {
                    id: idResolve?.id,
                    import: monoRepo.root[1].import,
                    shareScope: monoRepo.root[1].shareScope,
                    root: monoRepo.root
                  } as ParsedShared
                ])
              }
            } catch (e) {
              //    ignore
            }
          }
        }
      }

      for (const sharedInfo of ctx.shared) {
        sharedInfo[1].emitFile = this.emitFile({
          type: 'chunk',
          id: sharedInfo[1].id ?? sharedInfo[1].packagePath,
          preserveSignature: 'strict',
          name: `__federation_shared_${sharedInfo[0]}`
        })
      }

      // Emitted last: Rollup starts loading an emitted chunk right away, and
      // __federation_fn_import refers to the shared chunks emitted above.
      if (ctx.isShared && isRemote) {
        this.emitFile({
          name: '__federation_fn_import',
          type: 'chunk',
          id: '__federation_fn_import',
          preserveSignature: 'strict'
        })
      }
    },

    outputOptions: function (outputOption) {
      // remove rollup generated empty imports,like import './filename.js'
      outputOption.hoistTransitiveImports = false
      return outputOption
    },

    generateBundle(options, bundle) {
      // a remote can skip shipping its own copy of a shared package (generate: false)
      if (!isRemote) return
      for (const sharedInfo of ctx.shared) {
        if (sharedInfo[1].generate === false && sharedInfo[1].emitFile) {
          delete bundle[this.getFileName(sharedInfo[1].emitFile)]
        }
      }
    }
  }
}
