import { expect, test } from '@playwright/test'
import { authorizer } from '../src/utils/authorizer'

const editToken = {
  iss: 'https://creatorsgarten.org',
  aud: 'https://wiki.creatorsgarten.org',
  scope: 'wiki:edit',
  connections: { github: { id: 1, username: 'someone' } },
}

/** Asks for permission, and counts how often GitHub is asked about the team. */
async function authorize(claims: unknown, isInTeam: boolean) {
  let teamChecks = 0
  const result = await authorizer({
    user: { id: 1, name: 'Someone', uid: '1' },
    action: { type: 'edit', pageRef: 'MainPage' },
    gitHub: {
      isUserInTeam: async () => {
        teamChecks++
        return isInTeam
      },
    },
    claims,
  })
  return { ...result, teamChecks }
}

test('An edit token is enough', async () => {
  expect(await authorize(editToken, false)).toEqual({
    granted: true,
    username: 'someone',
    teamChecks: 0,
  })
})

test('Without a username, an edit token still works', async () => {
  const { connections, ...claims } = editToken
  expect(await authorize(claims, false)).toMatchObject({ granted: true })
})

for (const [name, claims] of [
  ['no claims', undefined],
  ['no scope', { ...editToken, scope: undefined }],
  ['another scope', { ...editToken, scope: 'wiki:edit email' }],
  ['another audience', { ...editToken, aud: 'https://creatorsgarten.org' }],
  ['more audiences', { ...editToken, aud: [editToken.aud, 'other'] }],
  ['another issuer', { ...editToken, iss: 'https://example.com' }],
] as const) {
  test(`A token with ${name} needs the team check`, async () => {
    expect(await authorize(claims, true)).toEqual({
      granted: true,
      teamChecks: 1,
    })
    expect(await authorize(claims, false)).toMatchObject({
      granted: false,
      reason: expect.stringContaining('"creators" team'),
      teamChecks: 1,
    })
  })
}
