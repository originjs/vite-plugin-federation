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
import type { VitePluginFederationOptions } from 'types'
import { walk } from 'estree-walker'
import MagicString from 'magic-string'
import { readFileSync } from 'fs'
import { posix } from 'path'
import type { Rollup } from 'vite'
import { getFileExtname, normalizePath, Parsed, ParsedShared } from '../utils'
import type { FederationContext } from '../public'
import type { PluginHooks } from '../../types/pluginHooks'
import {
  ProvidedShared,
  remoteRuntimeModules,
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
    virtualFiles: remoteRuntimeModules(
      ctx.remotes,
      async function (this: Rollup.PluginContext) {
        if (ctx.isHost) {
          await resolveSharedVersions.call(this, ctx.shared)
        }
        return devProvidedShared.call(this, ctx.shared)
      },
      options.shareScope || 'default'
    ),
    config(config: UserConfig) {
      // need to include remotes in the optimizeDeps.exclude
      if (remoteIds.length) {
        config.optimizeDeps ??= {}
        config.optimizeDeps.exclude = (
          config.optimizeDeps.exclude ?? []
        ).concat(remoteIds)
      }
    },
    transform(this: Rollup.TransformPluginContext, code: string, id: string) {
      // ignore some not need to handle file types
      const fileExtname = getFileExtname(id)
      if (!transformFileTypeSet.has((fileExtname ?? '').toLowerCase())) {
        return
      }
      if (!remoteIds.some((name) => code.includes(name))) return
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
    this: Rollup.PluginContext,
    shared: Parsed<ParsedShared>[]
  ) {
    for (const arr of shared) {
      if (!arr[1].version && !arr[1].manuallyPackagePathSetting) {
        const packageJsonPath = (await this.resolve(`${arr[0]}/package.json`))
          ?.id
        if (!packageJsonPath) {
          // a host that is a remote too keeps going without a version, as before
          if (ctx.isRemote) continue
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

  // shared packages are served by the dev server itself
  async function devProvidedShared(
    this: Rollup.PluginContext,
    shared: Parsed<ParsedShared>[]
  ): Promise<ProvidedShared[]> {
    const res: ProvidedShared[] = []
    if (!shared.length) return res
    const origin = ctx.config!.server.origin
    const base = ctx.config!.base
    const cwdPath = normalizePath(process.cwd())

    for (const [name, obj] of shared) {
      const moduleInfo = await this.resolve(obj.packagePath, undefined, {
        skipSelf: true
      })
      if (!moduleInfo) continue

      const moduleFilePath = normalizePath(moduleInfo.id)
      const pathname = moduleFilePath.startsWith(cwdPath)
        ? posix.join(base, moduleFilePath.slice(cwdPath.length))
        : `/@fs/${moduleInfo.id}`
      res.push({
        name,
        version: obj.version,
        url: origin
          ? JSON.stringify(origin + pathname)
          : `window.location.origin+${JSON.stringify(pathname)}`
      })
    }
    return res
  }
}
