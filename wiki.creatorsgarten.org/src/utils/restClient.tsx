import { QueryClientProvider } from '@tanstack/react-query'
import type { FC, ReactNode } from 'react'
import createClient from 'openapi-fetch'
import { auth } from './auth'
import type { paths } from './contentsgarten-openapi-schema'
import { queryClient } from './react-query'

/**
 * REST API client for use in browser code. Talks to the REST API mounted by
 * this app at `/api/wiki` (see `src/pages/api/wiki/[...path].ts`).
 */
export const restClient = createClient<paths>({ baseUrl: '/api/wiki' })

restClient.use({
  async onRequest({ request }) {
    await auth.loadedPromise.catch(() => {})
    const idToken = await auth.getCurrentUser()?.getIdToken()
    if (idToken) {
      request.headers.set('Authorization', `Bearer ${idToken}`)
    }
    return request
  },
})

export const pageQueryKey = (pageRef: string) =>
  ['contentsgarten', 'page', pageRef] as const

export interface ApiProvider {
  children: ReactNode
}
export const ApiProvider: FC<ApiProvider> = (props) => {
  return (
    <QueryClientProvider client={queryClient}>
      {props.children}
    </QueryClientProvider>
  )
}
