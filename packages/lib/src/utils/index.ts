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

import type {
  Exposes,
  Remotes,
  RemotesConfig,
  Shared,
  SharedConfig,
  VitePluginFederationOptions
} from '../../types'
import path, { posix } from 'path'

export * from './html'

/** An `exposes` / `remotes` / `shared` entry after parsing: [key, normalized config]. */
export type Parsed<T> = [name: string, config: T]

export interface ParsedShared extends SharedConfig {
  import: boolean
  shareScope: string
  packagePath: string
  // whether packagePath was set by the user
  manuallyPackagePathSetting: boolean
  generate: boolean
  modulePreload: boolean
  // set during the build
  emitFile?: string
  removed?: boolean
  // sub-package of a monorepo package that has no package.json of its own
  id?: string
  root?: Parsed<ParsedShared>
}

export interface ParsedExpose {
  import: string
  name?: string
  dontAppendStylesToHead: boolean
  // set during the build
  emitFile?: string
}

export interface ParsedRemote {
  external: string[]
  externalType: NonNullable<RemotesConfig['externalType']>
  shareScope: string
  format: NonNullable<RemotesConfig['format']>
  from: NonNullable<RemotesConfig['from']>
}

export function parseSharedOptions(
  options: VitePluginFederationOptions
): Parsed<ParsedShared>[] {
  return parseOptions<ParsedShared>(
    options.shared || {},
    (value, key) => ({
      import: true,
      shareScope: 'default',
      packagePath: key,
      // Whether the path is set manually
      manuallyPackagePathSetting: false,
      generate: true,
      modulePreload: false
    }),
    (value, key) => {
      // copy: the parsed config is mutated during the build (version, emitFile...)
      value = { ...value }
      value.import = value.import ?? true
      value.shareScope = value.shareScope || 'default'
      value.packagePath = value.packagePath || key
      value.manuallyPackagePathSetting = value.packagePath !== key
      value.generate = value.generate ?? true
      value.modulePreload = value.modulePreload ?? false
      return value
    }
  )
}

export function parseExposeOptions(
  options: VitePluginFederationOptions
): Parsed<ParsedExpose>[] {
  return parseOptions<ParsedExpose>(
    options.exposes,
    (item) => {
      return {
        import: item,
        name: undefined,
        dontAppendStylesToHead: false
      }
    },
    (item) => ({
      import: item.import,
      name: item.name || undefined,
      dontAppendStylesToHead: item.dontAppendStylesToHead || false
    })
  )
}

export function parseRemoteOptions(
  options: VitePluginFederationOptions
): Parsed<ParsedRemote>[] {
  return parseOptions<ParsedRemote>(
    options.remotes ? options.remotes : {},
    (item) => ({
      external: Array.isArray(item) ? item : [item],
      shareScope: options.shareScope || 'default',
      format: 'esm',
      from: 'vite',
      externalType: 'url'
    }),
    (item) => ({
      external: Array.isArray(item.external) ? item.external : [item.external],
      shareScope: item.shareScope || options.shareScope || 'default',
      format: item.format || 'esm',
      from: item.from ?? 'vite',
      externalType: item.externalType || 'url'
    })
  )
}

export function parseOptions<T>(
  options: Exposes | Remotes | Shared | undefined,
  normalizeSimple: (value: any, key: string) => T,
  normalizeOptions: (value: any, key: string) => T
): Parsed<T>[] {
  if (!options) {
    return []
  }
  const list: Parsed<T>[] = []
  const array = (items: unknown[]) => {
    for (const item of items) {
      if (typeof item === 'string') {
        list.push([item, normalizeSimple(item, item)])
      } else if (item && typeof item === 'object') {
        object(item)
      } else {
        throw new Error('Unexpected options format')
      }
    }
  }
  const object = (obj: object) => {
    for (const [key, value] of Object.entries(obj)) {
      if (typeof value === 'string' || Array.isArray(value)) {
        list.push([key, normalizeSimple(value, key)])
      } else {
        list.push([key, normalizeOptions(value, key)])
      }
    }
  }
  if (Array.isArray(options)) {
    array(options)
  } else if (typeof options === 'object') {
    object(options)
  } else {
    throw new Error('Unexpected options format')
  }
  return list
}

const letterReg = new RegExp('[0-9a-zA-Z]+')

export function removeNonRegLetter(str: string, reg = letterReg): string {
  let needUpperCase = false
  let ret = ''
  for (const c of str) {
    if (reg.test(c)) {
      ret += needUpperCase ? c.toUpperCase() : c
      needUpperCase = false
    } else {
      needUpperCase = true
    }
  }
  return ret
}

export function normalizePath(id: string): string {
  return posix.normalize(id.replace(/\\/g, '/'))
}

export type Remote = { id: string; regexp: RegExp; config: ParsedRemote }

/**
 * get file extname from url
 * @param url
 */
export function getFileExtname(url: string): string {
  const fileNameAndParamArr = normalizePath(url).split('/')
  const fileNameAndParam = fileNameAndParamArr[fileNameAndParamArr.length - 1]
  const fileName = fileNameAndParam.split('?')[0]
  return path.extname(fileName)
}

export const NAME_CHAR_REG = new RegExp('[0-9a-zA-Z@_-]+')
