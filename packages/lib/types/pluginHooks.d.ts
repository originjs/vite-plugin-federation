import type { Plugin as VitePlugin, Rollup } from 'vite'
export interface PluginHooks extends VitePlugin {
  // virtual module name -> code, generated when the module is loaded
  virtualFiles?: Record<
    string,
    (this: Rollup.PluginContext) => string | Promise<string>
  >
}
