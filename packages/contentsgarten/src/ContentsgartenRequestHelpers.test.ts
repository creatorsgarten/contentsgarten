import { describe, expect, test } from 'vitest'
import { getGitHubUsernameFromAuthState } from './ContentsgartenRequestHelpers'

const user = { id: 42, name: 'Someone', uid: 'u1' }

describe('getGitHubUsernameFromAuthState', () => {
  test('reads the username from Authgarten claims', () => {
    expect(
      getGitHubUsernameFromAuthState({
        authenticated: true,
        user,
        claims: { connections: { github: { id: 42, username: 'someone' } } },
      }),
    ).toBe('someone')
  })

  test('ignores a username that belongs to another GitHub id', () => {
    expect(
      getGitHubUsernameFromAuthState({
        authenticated: true,
        user,
        claims: { connections: { github: { id: 7, username: 'other' } } },
      }),
    ).toBeUndefined()
  })

  test('returns undefined when the token has no GitHub connection', () => {
    expect(
      getGitHubUsernameFromAuthState({
        authenticated: true,
        user,
        claims: { firebase: {} },
      }),
    ).toBeUndefined()
    expect(
      getGitHubUsernameFromAuthState({ authenticated: true, user }),
    ).toBeUndefined()
  })

  test('returns undefined when not authenticated', () => {
    expect(
      getGitHubUsernameFromAuthState({
        authenticated: false,
        reason: 'No credential provided',
      }),
    ).toBeUndefined()
  })
})
