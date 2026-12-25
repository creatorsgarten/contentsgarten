import type {
  ContentsgartenRequestContext,
  ContentsgartenAppContext,
} from './ContentsgartenContext'
import { QueryClient } from '@tanstack/query-core'
import type { ContentsgartenConfig } from './ContentsgartenConfig'
import { PerfContextImpl } from './PerfContextImpl'

export class Contentsgarten {
  private globalContext: ContentsgartenAppContext
  constructor(config: ContentsgartenConfig) {
    this.globalContext = {
      queryClient: new QueryClient({
        defaultOptions: { queries: { staleTime: Infinity } },
      }),
      ...config,
      pageFilePrefix: config.pageFilePrefix ?? 'wiki/',
      pageFileExtension: config.pageFileExtension ?? '.md.liquid',
    }
  }

  createContext(input: CreateContextInput): ContentsgartenRequestContext {
    return {
      app: this.globalContext,
      queryClient: new QueryClient({
        defaultOptions: { queries: { staleTime: Infinity } },
      }),
      authToken: input.authToken,
      perf: new PerfContextImpl(),
    }
  }
}

interface CreateContextInput {
  /** Bearer token */
  authToken?: string
}
