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
import type { OutputChunk } from 'rollup'
import type { VitePluginFederationOptions } from 'types'
import type { PluginHooks } from '../../types/pluginHooks'

// Final chunk file names are only known in generateBundle, so remoteEntry carries
// one token per exposed module and generateBundle swaps in the real values.
const exposePathToken = (i: number) => `__federation_expose_${i}__`
const exposeCssToken = (i: number) => `__federation_expose_css_${i}__`

export function prodExposePlugin(
  options: VitePluginFederationOptions,
  ctx: FederationContext
): PluginHooks {
  const remoteEntryId = `__remoteEntryHelper__${options.filename}`
  let remoteEntryRef: string | undefined

  const remoteEntryCode = () => {
    const moduleMap = ctx.expose
      .map(
        ([key, config]: any, i) => `
${JSON.stringify(key)}:()=>{
  dynamicLoadingCss('${exposeCssToken(
    i
  )}', ${!!config.dontAppendStylesToHead}, ${JSON.stringify(key)})
  return __federation_import('${exposePathToken(
    i
  )}').then(module =>Object.keys(module).every(item => exportSet.has(item)) ? () => module.default : () => module)},`
      )
      .join('')
    // language=JS
    return `
      const currentImports = {}
      const exportSet = new Set(['Module', '__esModule', 'default', '_export_sfc', '__tla']);
      let moduleMap = {${moduleMap}}
      const seen = {}
      export const dynamicLoadingCss = (cssFilePaths, dontAppendStylesToHead, exposeItemName) => {
        if (!cssFilePaths.length) return;
        const metaUrl = import.meta.url;
        if (typeof metaUrl === 'undefined') {
          console.warn('The remote style takes effect only when the build.target option in the vite.config.ts file is higher than that of "es2020".');
          return;
        }

        const curUrl = metaUrl.substring(0, metaUrl.lastIndexOf(${JSON.stringify(
          options.filename
        )}));
        const base = ${JSON.stringify(ctx.config?.base || '')};

        cssFilePaths.forEach(cssPath => {
         let href = '';
         const baseUrl = base || curUrl;
         if (baseUrl) {
           const trimmer = {
             trailing: (path) => (path.endsWith('/') ? path.slice(0, -1) : path),
             leading: (path) => (path.startsWith('/') ? path.slice(1) : path)
           }
           const isAbsoluteUrl = (url) => url.startsWith('http') || url.startsWith('//');

           const cleanBaseUrl = trimmer.trailing(baseUrl);
           const cleanCssPath = trimmer.leading(cssPath);
           const cleanCurUrl = trimmer.trailing(curUrl);

           if (isAbsoluteUrl(baseUrl)) {
             href = [cleanBaseUrl, cleanCssPath].filter(Boolean).join('/');
           } else {
            if (cleanCurUrl.includes(cleanBaseUrl)) {
              href = [cleanCurUrl, cleanCssPath].filter(Boolean).join('/');
            } else {
              href = [cleanCurUrl + cleanBaseUrl, cleanCssPath].filter(Boolean).join('/');
            }
           }
         } else {
           href = cssPath;
         }

          if (dontAppendStylesToHead) {
            const key = 'css__' + ${JSON.stringify(
              options.name
            )} + '__' + exposeItemName;
            window[key] = window[key] || [];
            window[key].push(href);
            return;
          }

          if (href in seen) return;
          seen[href] = true;

          const element = document.createElement('link');
          element.rel = 'stylesheet';
          element.href = href;
          document.head.appendChild(element);
        });
      };
      async function __federation_import(name) {
        // vite-plugin-top-level-await: exports are only set once module.__tla settles
        currentImports[name] ??= import(name).then(async m => (await m.__tla, m))
        return currentImports[name]
      };
      export const get =(module) => {
        if(!moduleMap[module]) throw new Error('Can not find remote module ' + module)
        return moduleMap[module]();
      };
      export const init =(shareScope) => {
        globalThis.__federation_shared__= globalThis.__federation_shared__|| {};
        Object.entries(shareScope).forEach(([key, value]) => {
          for (const [versionKey, versionValue] of Object.entries(value)) {
            const scope = versionValue.scope || 'default'
            globalThis.__federation_shared__[scope] = globalThis.__federation_shared__[scope] || {};
            const shared= globalThis.__federation_shared__[scope];
            (shared[key] = shared[key]||{})[versionKey] = versionValue;
          }
        });
      }`
  }

  return {
    name: 'originjs:expose-production',
    virtualFiles: { [remoteEntryId]: remoteEntryCode },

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
      for (const expose of ctx.expose as any[]) {
        expose[1].emitFile = this.emitFile({
          type: 'chunk',
          id: expose[1].import,
          name: `__federation_expose_${removeNonRegLetter(
            expose[0],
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
      ] as OutputChunk
      const config = ctx.config
      const base = config?.base?.replace(/\/+$/, '')
      const cssFiles = Object.keys(bundle).filter((name) =>
        name.endsWith('.css')
      )

      // css files the chunk (and everything it imports) needs
      const cssOf = (chunk: OutputChunk): string[] => {
        // when build.cssCodeSplit: false, all files are aggregated into style.xxxxxxxx.css
        if (config && !config.build.cssCodeSplit) return cssFiles
        const css = new Set<string>()
        const visited = new Set<string>()
        const visit = (fileName: string) => {
          const dep = bundle[fileName] as any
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
      ;(ctx.expose as any[]).forEach((expose, i) => {
        const chunk = bundle[
          this.getFileName(expose[1].emitFile)
        ] as OutputChunk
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
