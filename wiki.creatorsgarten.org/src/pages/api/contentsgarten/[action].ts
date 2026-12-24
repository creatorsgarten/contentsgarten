import type { APIRoute } from 'astro'
import { handleContentsgartenRequest } from 'contentsgarten'
import {
  config,
  getInstance,
  proxyToProduction,
} from '../../../utils/contentsgarten'
import { logUsage } from '../../../utils/usageLog'

export const ALL: APIRoute = async ({ request }) => {
  logUsage(request, 'rpc')
  if (config.testing.BACKEND === 'production') {
    return proxyToProduction(request)
  }

  return handleContentsgartenRequest(
    getInstance(),
    request,
    '/api/contentsgarten',
  )
}
