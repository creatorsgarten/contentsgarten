import type { ContentsgartenAuth } from 'contentsgarten'
import {
  createRemoteJWKSet,
  jwtVerify,
  type JWTPayload,
  type JWTVerifyGetKey,
} from 'jose'

/** The keys that Firebase signs ID tokens with. */
const firebaseKeys = createRemoteJWKSet(
  new URL(
    'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com',
  ),
)

/**
 * Accepts people who signed in with GitHub, through a Firebase project.
 *
 * https://firebase.google.com/docs/auth/admin/verify-id-tokens
 */
export function createFirebaseAuth(
  projectId: string,
  keys: JWTVerifyGetKey = firebaseKeys,
): ContentsgartenAuth {
  return {
    async getAuthState(authToken) {
      if (!authToken) {
        return { authenticated: false, reason: 'No credential provided' }
      }
      try {
        const { payload } = await jwtVerify<FirebaseClaims>(authToken, keys, {
          algorithms: ['RS256'],
          issuer: `https://securetoken.google.com/${projectId}`,
          audience: projectId,
        })
        const id = Number(payload.firebase?.identities?.['github.com']?.[0])
        if (!id) {
          return {
            authenticated: false,
            reason: 'The current user did not log in with GitHub',
          }
        }
        const uid = payload.sub ?? ''
        return {
          authenticated: true,
          user: { id, name: payload.name || payload.email || uid, uid },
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

interface FirebaseClaims extends JWTPayload {
  name?: string
  email?: string
  firebase?: { identities?: { 'github.com'?: string[] } }
}
