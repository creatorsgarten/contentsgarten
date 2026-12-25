import test, { expect } from '@playwright/test'
import { generateKeyPairSync } from 'crypto'
import { SignJWT, createLocalJWKSet } from 'jose'
import { createFirebaseAuth } from '../app/utils/firebaseAuth.server'

const google = generateKeyPairSync('rsa', { modulusLength: 2048 })
const stranger = generateKeyPairSync('rsa', { modulusLength: 2048 })

/** The same check as the live site, but with a key that this test knows. */
const auth = createFirebaseAuth(
  'my-project',
  createLocalJWKSet({
    keys: [{ ...google.publicKey.export({ format: 'jwk' }), kid: 'key1' }],
  }),
)

const claims = {
  iss: 'https://securetoken.google.com/my-project',
  aud: 'my-project',
  sub: 'firebase-uid',
  exp: Math.floor(Date.now() / 1000) + 300,
  name: 'Someone',
  firebase: { identities: { 'github.com': ['193136'] } },
}

const createToken = (
  payload: object,
  { kid = 'key1', key = google.privateKey } = {},
) =>
  new SignJWT({ ...payload })
    .setProtectedHeader({ alg: 'RS256', kid })
    .sign(key)

test('Accepts someone who signed in with GitHub', async () => {
  expect(await auth.getAuthState(await createToken(claims))).toMatchObject({
    authenticated: true,
    user: { id: 193136, name: 'Someone', uid: 'firebase-uid' },
    claims,
  })
})

for (const [name, createBadToken] of [
  ['no token', () => undefined],
  ['something that is not a token', () => 'hello'],
  ['an expired token', () => createToken({ ...claims, exp: 1 })],
  ['a bad signature', () => createToken(claims, { key: stranger.privateKey })],
  ['an unknown key ID', () => createToken(claims, { kid: 'key2' })],
  [
    'a token for another project',
    () =>
      createToken({
        ...claims,
        iss: 'https://securetoken.google.com/other',
        aud: 'other',
      }),
  ],
  [
    'someone who signed in without GitHub',
    () => createToken({ ...claims, firebase: { identities: {} } }),
  ],
] as const) {
  test(`Refuses ${name}`, async () => {
    expect(await auth.getAuthState(await createBadToken())).toMatchObject({
      authenticated: false,
      reason: expect.any(String),
    })
  })
}
