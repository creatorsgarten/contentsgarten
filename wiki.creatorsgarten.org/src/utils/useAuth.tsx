import { useQuery } from '@tanstack/react-query'
import { auth } from './auth'
import { restClient } from './restClient'

export function useAuth() {
  const authStateQuery = useQuery({
    queryKey: ['auth', 'user'],
    queryFn: async () => {
      await auth.loadedPromise
      return auth.getCurrentUser()
    },
  })
  const userInfoQuery = useQuery({
    queryKey: ['contentsgarten', 'user'],
    queryFn: async () => {
      const { data, error } = await restClient.GET('/user')
      if (error) throw error
      return data
    },
    enabled: !!authStateQuery.data,
  })
  return {
    state: (() => {
      if (authStateQuery.isLoading) return 'loading'
      if (!authStateQuery.data) return 'unauthenticated'
      if (userInfoQuery.isLoading) return 'loading'
      return userInfoQuery.data?.authenticated
        ? 'authenticated'
        : 'unauthenticated'
    })(),
    name: userInfoQuery.data?.authenticated
      ? userInfoQuery.data.user.name
      : undefined,
  } as const
}
