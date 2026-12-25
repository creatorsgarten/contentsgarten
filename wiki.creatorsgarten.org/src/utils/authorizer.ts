import type { ContentsgartenUserConfig } from 'contentsgarten'

/**
 * Decides who may edit the wiki.
 *
 * creatorsgarten.org knows who is in the "creators" team. When it saves a page,
 * it sends an edit token: a short-lived token that is only for this server and
 * says that its user may edit. No other token is enough.
 *
 * The signature and the expiry have been checked before this runs.
 */
export const authorizer: ContentsgartenUserConfig['authorizer'] = async ({
  claims,
}) =>
  isEditToken(claims)
    ? { granted: true, username: getUsername(claims) }
    : {
        granted: false,
        reason: 'Edit the wiki on https://creatorsgarten.org/wiki',
      }

interface EditTokenClaims {
  iss: 'https://creatorsgarten.org'
  aud: 'https://wiki.creatorsgarten.org'
  scope: 'wiki:edit'
  connections?: { github?: { username?: unknown } }
}

function isEditToken(claims: unknown): claims is EditTokenClaims {
  const { iss, aud, scope } = (claims ?? {}) as Record<string, unknown>
  return (
    iss === 'https://creatorsgarten.org' &&
    aud === 'https://wiki.creatorsgarten.org' &&
    // Only creatorsgarten.org itself can put this in a token.
    scope === 'wiki:edit'
  )
}

function getUsername(claims: EditTokenClaims) {
  const username = claims.connections?.github?.username
  return typeof username === 'string' && username ? username : undefined
}
