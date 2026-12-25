import type { ContentsgartenAuth } from 'contentsgarten'
import {
  createLocalJWKSet,
  decodeProtectedHeader,
  jwtVerify,
  type JSONWebKeySet,
  type JWTPayload,
} from 'jose'

/**
 * Accepts tokens that creatorsgarten.org signed with one of these keys.
 *
 * This says who the user is. `authorizer` decides if they may edit.
 */
export function createSiteAuth(jwks: JSONWebKeySet): ContentsgartenAuth {
  const getKey = createLocalJWKSet(jwks)
  const kids = new Set(jwks.keys.map((key) => key.kid).filter(Boolean))

  return {
    async getAuthState(authToken) {
      if (!authToken) {
        return { authenticated: false, reason: 'No credential provided' }
      }
      try {
        const { kid } = decodeProtectedHeader(authToken)
        if (!kid || !kids.has(kid)) {
          return { authenticated: false, reason: 'Unrecognized key ID' }
        }
        // Checks the signature and the expiry.
        const { payload } = await jwtVerify<SiteTokenClaims>(
          authToken,
          getKey,
          { algorithms: ['RS256'] },
        )
        const id = Number(payload.connections?.github?.id)
        if (!id) {
          return {
            authenticated: false,
            reason: 'The current user did not connect a GitHub account',
          }
        }
        return {
          authenticated: true,
          user: { id, name: payload.name ?? '', uid: payload.sub ?? '' },
          claims: payload,
        }
      } catch (error) {
        return {
          authenticated: false,
          reason: `Error while verifying credential: ${error}`,
        }
      }
    },
  }
}

interface SiteTokenClaims extends JWTPayload {
  name?: string
  connections?: { github?: { id?: number } }
}
