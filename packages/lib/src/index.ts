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

import type { Plugin } from 'vite'
import { dirname } from 'path'
import type { VitePluginFederationOptions } from '../types'
import type { PluginHooks } from '../types/pluginHooks'
import { createContext, DEFAULT_ENTRY_FILENAME } from './public'
import { prodSharedPlugin } from './prod/shared-production'
import { prodExposePlugin } from './prod/expose-production'
import { prodRemotePlugin } from './prod/remote-production'
import { devRemotePlugin } from './dev/remote-development'

const VIRTUAL_PREFIX = '\0virtual:'

// One plugin that forwards to the build or dev sub-plugins: which set applies is
// only known once Vite calls `config` (or Rollup calls `options`).
export default function federation(
  options: VitePluginFederationOptions
): Plugin {
  options.filename = options.filename || DEFAULT_ENTRY_FILENAME

  let ctx: ReturnType<typeof createContext> | undefined
  let pluginList: PluginHooks[] = []
  let virtualFiles: NonNullable<PluginHooks['virtualFiles']> = {}

  function registerPlugins(isBuild: boolean) {
    ctx = createContext(options)
    pluginList = isBuild
      ? [
          prodSharedPlugin(ctx),
          prodExposePlugin(options, ctx),
          prodRemotePlugin(options, ctx)
        ]
      : [devRemotePlugin(options, ctx)]
    virtualFiles = Object.assign({}, ...pluginList.map((p) => p.virtualFiles))
    return ctx
  }

  // a sub-plugin hook may be a function or a { handler } object
  const hookFn = (plugin: PluginHooks, hook: keyof PluginHooks) => {
    const h = plugin[hook] as any
    return (typeof h === 'object' ? h?.handler : h) as
      | ((...args: unknown[]) => any)
      | undefined
  }

  // call a hook on every sub-plugin in order, awaiting async ones
  async function each(
    thisArg: unknown,
    hook: keyof PluginHooks,
    args: unknown[]
  ) {
    for (const plugin of pluginList) {
      await hookFn(plugin, hook)?.apply(thisArg, args)
    }
  }

  // first non-null result wins
  async function first(
    thisArg: unknown,
    hook: keyof PluginHooks,
    args: unknown[]
  ) {
    for (const plugin of pluginList) {
      const result = await hookFn(plugin, hook)?.apply(thisArg, args)
      if (result) return result
    }
    return null
  }

  return {
    name: 'originjs:federation',
    // for scenario vite.config.js build.cssCodeSplit: false
    // vite:css-post plugin will summarize all the styles in the style.xxxxxx.css file
    // so, this plugin need run after vite:css-post in post plugin list
    enforce: 'post',
    options(_options) {
      // plain Rollup has no `config` hook and always builds
      if (!ctx) registerPlugins(true)

      if (typeof _options.input === 'string') {
        _options.input = { index: _options.input }
      }
      _options.external = _options.external || []
      if (!Array.isArray(_options.external)) {
        _options.external = [_options.external as string]
      }
      for (const pluginHook of pluginList) {
        hookFn(pluginHook, 'options')?.call(this, _options)
      }
      return _options
    },
    async config(config, env) {
      registerPlugins(env.command === 'build').assetsDir =
        config?.build?.assetsDir ?? 'assets'
      await each(this, 'config', [config, env])
    },
    configResolved(config) {
      ctx!.config = config
    },
    async buildStart(inputOptions) {
      await each(this, 'buildStart', [inputOptions])
    },

    // 'pre' so shared names are claimed before vite:resolve maps them to node_modules
    resolveId: {
      order: 'pre',
      async handler(source, ...args) {
        const name = source.replace(/^\0?virtual:/, '')
        if (name in virtualFiles) {
          return { id: VIRTUAL_PREFIX + name, moduleSideEffects: true }
        }
        if (source === '__federation_fn_satisfy') {
          const federationId = (
            await this.resolve('@originjs/vite-plugin-federation')
          )?.id
          return await this.resolve(`${dirname(federationId!)}/satisfy.mjs`)
        }
        return first(this, 'resolveId', [source, ...args])
      }
    },

    async load(id, ...args) {
      if (id.startsWith(VIRTUAL_PREFIX)) {
        const name = id.slice(VIRTUAL_PREFIX.length)
        if (name in virtualFiles) return virtualFiles[name].call(this)
      }
      return first(this, 'load', [id, ...args])
    },

    async transform(code, id) {
      return first(this, 'transform', [code, id])
    },

    outputOptions(outputOptions) {
      for (const pluginHook of pluginList) {
        hookFn(pluginHook, 'outputOptions')?.call(this, outputOptions)
      }
      return outputOptions
    },

    async generateBundle(...args) {
      await each(this, 'generateBundle', args)
    }
  }
}
