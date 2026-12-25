import type { ContentsgartenUserConfig } from 'contentsgarten'

/**
 * Decides who may edit the wiki.
 *
 * creatorsgarten.org knows who is in the "creators" team. When it saves a page,
 * it sends an edit token: a short-lived token that is only for this server and
 * says that its user may edit. For any other token, ask GitHub about the team.
 */
export const authorizer: ContentsgartenUserConfig['authorizer'] = async ({
  gitHub,
  user,
  claims,
}) => {
  if (isEditToken(claims)) {
    return { granted: true, username: getUsername(claims) }
  }
  if (await gitHub.isUserInTeam(user, 'creatorsgarten', 'creators')) {
    return { granted: true }
  }
  return {
    granted: false,
    reason:
      'You should be in the "creators" team to edit the wiki. To join, submit a PR to https://github.com/creatorsgarten/configuration/blob/main/index.ts',
  }
}

export interface EditTokenClaims {
  iss: 'https://creatorsgarten.org'
  aud: 'https://wiki.creatorsgarten.org'
  scope: 'wiki:edit'
  connections?: { github?: { username?: unknown } }
}

/**
 * This only reads the claims. The signature and the expiry must have been
 * checked before, as they are when an authorizer runs.
 */
export function isEditToken(claims: unknown): claims is EditTokenClaims {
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
