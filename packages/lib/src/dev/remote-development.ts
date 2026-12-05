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

import type { UserConfig } from 'vite'
import type { ConfigTypeSet, VitePluginFederationOptions } from 'types'
import { walk } from 'estree-walker'
import MagicString from 'magic-string'
import { readFileSync } from 'fs'
import { posix } from 'path'
import type { AcornNode, PluginContext, TransformPluginContext } from 'rollup'
import { getFileExtname, normalizePath, REMOTE_FROM_PARAMETER } from '../utils'
import type { FederationContext } from '../public'
import type { PluginHooks } from '../../types/pluginHooks'
import {
  remoteRuntimeCode,
  rewriteRemoteImport,
  RUNTIME_IMPORT
} from '../remote'

export function devRemotePlugin(
  options: VitePluginFederationOptions,
  ctx: FederationContext
): PluginHooks {
  const needHandleFileType = [
    '.js',
    '.ts',
    '.jsx',
    '.tsx',
    '.mjs',
    '.cjs',
    '.vue',
    '.svelte'
  ]
  const transformFileTypeSet = new Set(
    (options.transformFileTypes ?? [])
      .concat(needHandleFileType)
      .map((item) => item.toLowerCase())
  )
  const remoteIds = ctx.remotes.map((r) => r.id)

  return {
    name: 'originjs:remote-development',
    virtualFiles: {
      async __federation__(this: PluginContext) {
        if (ctx.isHost && !ctx.isRemote) {
          await resolveSharedVersions.call(this, ctx.shared)
        }
        const scopeCode = await devSharedScopeCode.call(this, ctx.shared)
        return remoteRuntimeCode(
          ctx.remotes,
          scopeCode.join(','),
          options.shareScope || 'default'
        )
      }
    },
    config(config: UserConfig) {
      // need to include remotes in the optimizeDeps.exclude
      if (remoteIds.length) {
        config.optimizeDeps ??= {}
        config.optimizeDeps.exclude = (
          config.optimizeDeps.exclude ?? []
        ).concat(remoteIds)
      }
    },
    transform(this: TransformPluginContext, code: string, id: string) {
      // ignore some not need to handle file types
      const fileExtname = getFileExtname(id)
      if (!transformFileTypeSet.has((fileExtname ?? '').toLowerCase())) {
        return
      }
      if (!remoteIds.some((name) => code.includes(name))) return
      let ast: AcornNode | null = null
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
      walk(ast, {
        enter(node: any) {
          if (
            rewriteRemoteImport(node, magicString, ctx.remotes, seenRemotes)
          ) {
            requiresRuntime = true
          }
        }
      })
      if (!requiresRuntime) return
      magicString.prepend(RUNTIME_IMPORT)
      return {
        code: magicString.toString(),
        map: magicString.generateMap({ hires: true })
      }
    }
  }

  async function resolveSharedVersions(
    this: PluginContext,
    shared: (string | ConfigTypeSet)[]
  ) {
    for (const arr of shared as any[]) {
      if (!arr[1].version && !arr[1].manuallyPackagePathSetting) {
        const packageJsonPath = (await this.resolve(`${arr[0]}/package.json`))
          ?.id
        if (!packageJsonPath) {
          this.error(
            `No description file or no version in description file (usually package.json) of ${arr[0]}(${packageJsonPath}). Add version to description file, or manually specify version in shared config.`
          )
        } else {
          const json = JSON.parse(
            readFileSync(packageJsonPath, { encoding: 'utf-8' })
          )
          arr[1].version = json.version
        }
      }
    }
  }

  async function devSharedScopeCode(
    this: PluginContext,
    shared: (string | ConfigTypeSet)[]
  ): Promise<string[]> {
    const res: string[] = []
    if (shared.length) {
      const serverConfiguration = ctx.config!.server
      const base = ctx.config!.base
      const cwdPath = normalizePath(process.cwd())

      for (const item of shared as any[]) {
        const moduleInfo = await this.resolve(item[1].packagePath, undefined, {
          skipSelf: true
        })

        if (!moduleInfo) continue

        const moduleFilePath = normalizePath(moduleInfo.id)
        const idx = moduleFilePath.indexOf(cwdPath)

        const relativePath =
          idx === 0
            ? posix.join(base, moduleFilePath.slice(cwdPath.length))
            : null

        const sharedName = item[0]
        const obj = item[1]
        if (typeof obj === 'object') {
          const origin = serverConfiguration.origin
          const pathname = relativePath ?? `/@fs/${moduleInfo.id}`
          const url = origin
            ? `'${origin}${pathname}'`
            : `window.location.origin+'${pathname}'`
          res.push(
            `'${sharedName}':{'${obj.version}':{get:()=> get(${url}, ${REMOTE_FROM_PARAMETER})}}`
          )
        }
      }
    }
    return res
  }
}
