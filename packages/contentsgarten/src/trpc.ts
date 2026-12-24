import { initTRPC } from '@trpc/server'
import type { ContentsgartenRequestContext } from './ContentsgartenContext'

export interface OperationMeta {
  /** Short description of what the procedure does */
  summary?: string
}

export const t = initTRPC
  .context<ContentsgartenRequestContext>()
  .meta<OperationMeta>()
  .create()
