import createClient from 'openapi-fetch'
import { handleRestRequest } from './contentsgarten'
import type { paths } from './contentsgarten-openapi-schema'

/**
 * REST API client for use in server-side code. Requests are handled in-process
 * and never go over the network (unless `BACKEND=production`).
 */
export const serverRestClient = createClient<paths>({
  baseUrl: 'http://localhost/api/wiki',
  fetch: handleRestRequest,
})
