import type { AuthorizerResult } from './Authorizer'
import { AuthState } from './ContentsgartenAuth'
import type { ContentsgartenRequestContext } from './ContentsgartenContext'

export async function resolveAuthState(ctx: ContentsgartenRequestContext) {
  return ctx.queryClient.fetchQuery({
    queryKey: ['authState'],
    queryFn: async () => {
      return ctx.app.auth.getAuthState(ctx.authToken)
    },
  })
}

export async function authorize(
  ctx: ContentsgartenRequestContext,
  authState: AuthState,
  pageRef: string,
): Promise<AuthorizerResult> {
  if (!authState.authenticated) {
    return {
      granted: false,
      reason: 'Not authenticated',
    }
  }
  return ctx.app.authorizer({
    action: {
      type: 'edit',
      pageRef,
    },
    user: authState.user,
    claims: authState.claims,
  })
}
