import { z } from 'zod'

/**
 * Finds out who sent a request. The engine does not know any sign-in service.
 * Each project passes its own `auth` to `createContentsgarten`.
 */
export interface ContentsgartenAuth {
  /**
   * Checks the bearer token of a request, if it has one. This must check
   * everything that makes the token valid, for example its signature and expiry.
   *
   * When the token is not good enough, return `authenticated: false` with a
   * `reason`. An error thrown here is answered as a server error (500).
   */
  getAuthState(authToken?: string): Promise<AuthState>
}

export const User = z
  .object({
    id: z.number().describe('Numeric ID, represents the user from GitHub API'),
    name: z.string().describe('Display name of the user'),
    uid: z
      .string()
      .describe('ID of the user in the service that they signed in with'),
  })
  .describe('A user object')
export type User = z.infer<typeof User>

export type AuthState = AuthStateAuthenticated | AuthStateUnauthenticated

export interface AuthStateAuthenticated {
  authenticated: true
  user: User
  /** Passed to the `authorizer`, so that it can decide what the user may do. */
  claims?: unknown
}

export interface AuthStateUnauthenticated {
  authenticated: false
  reason: string
}
