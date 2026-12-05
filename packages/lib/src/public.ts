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

import type { VitePluginFederationOptions } from 'types'
import type { ResolvedConfig } from 'vite'
import {
  Parsed,
  ParsedExpose,
  ParsedRemote,
  ParsedShared,
  parseExposeOptions,
  parseRemoteOptions,
  parseSharedOptions,
  Remote
} from './utils'

export const DEFAULT_ENTRY_FILENAME = 'remoteEntry.js'

// State of one federation() instance for one build. Created per build so that
// several builds (or several plugin instances) in one process never share it.
export interface FederationContext {
  expose: Parsed<ParsedExpose>[]
  remote: Parsed<ParsedRemote>[]
  shared: Parsed<ParsedShared>[]
  remotes: Remote[]
  isHost: boolean
  isRemote: boolean
  isShared: boolean
  assetsDir: string
  config?: ResolvedConfig
}

const escapeRegExp = (str: string) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

export function createContext(
  options: VitePluginFederationOptions
): FederationContext {
  const expose = parseExposeOptions(options)
  const remote = parseRemoteOptions(options)
  const shared = parseSharedOptions(options)
  return {
    expose,
    remote,
    shared,
    remotes: remote.map((item) => ({
      id: item[0],
      regexp: new RegExp(`^${escapeRegExp(item[0])}/.+`),
      config: item[1]
    })),
    isHost: remote.length > 0,
    isRemote: expose.length > 0,
    isShared: shared.length > 0,
    assetsDir: ''
  }
}
