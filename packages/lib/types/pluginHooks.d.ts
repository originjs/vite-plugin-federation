import type { PluginContext } from 'rollup'
import { Plugin as VitePlugin } from 'vite'
export interface PluginHooks extends VitePlugin {
  // virtual module name -> code, generated when the module is loaded
  virtualFiles?: Record<
    string,
    (this: PluginContext) => string | Promise<string>
  >
}
