import {
  createContentsgarten,
  handleContentsgartenRestRequest,
} from 'contentsgarten'
import { generateKeyPairSync, sign } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { authorizer } from '../src/utils/authorizer'

const site = generateKeyPairSync('rsa', { modulusLength: 2048 })
const stranger = generateKeyPairSync('rsa', { modulusLength: 2048 })

/** The same setup as the live server, but with a key that this test knows. */
const wiki = createContentsgarten({
  firebase: { apiKey: '', authDomain: '', projectId: 'test' },
  github: { auth: { appId: 1, privateKey: '' }, repo: 'a/b', branch: 'main' },
  mongodb: { uri: 'mongodb://localhost' },
  customJwtAuth: {
    jwks: {
      keys: [{ ...site.publicKey.export({ format: 'jwk' }), kid: 'riffy1' }],
    },
  },
  authorizer,
} as Parameters<typeof createContentsgarten>[0])
const handle = handleContentsgartenRestRequest(wiki, '/api/wiki')

const editToken = {
  iss: 'https://creatorsgarten.org',
  aud: 'https://wiki.creatorsgarten.org',
  scope: 'wiki:edit',
  exp: Math.floor(Date.now() / 1000) + 300,
  name: 'Someone',
  connections: { github: { id: 1, username: 'someone' } },
}

function createToken(claims: object, key = site.privateKey) {
  const encode = (value: object) =>
    Buffer.from(JSON.stringify(value)).toString('base64url')
  const data = `${encode({ alg: 'RS256', kid: 'riffy1' })}.${encode(claims)}`
  const signature = sign('sha256', Buffer.from(data), key)
  return `${data}.${signature.toString('base64url')}`
}

const send = (method: string, path: string, token?: string) =>
  handle(
    new Request(`http://localhost/api/wiki/${path}?pageRef=MainPage`, {
      method,
      headers: {
        'content-type': 'application/json',
        ...(token && { authorization: `Bearer ${token}` }),
      },
      body: method === 'PUT' ? '{"newContent":"Hello"}' : undefined,
    }),
  )

test('An edit token is enough', async () => {
  const response = await send('GET', 'page-permission', createToken(editToken))
  expect(await response.json()).toMatchObject({ granted: true })
})

test('The username in an edit token is used', async () => {
  const authorize = (claims: unknown) =>
    authorizer({ claims } as Parameters<typeof authorizer>[0])
  expect(await authorize(editToken)).toEqual({
    granted: true,
    username: 'someone',
  })
  expect(await authorize({ ...editToken, connections: {} })).toEqual({
    granted: true,
    username: undefined,
  })
})

for (const [name, token] of [
  ['no token', undefined],
  ['no scope', createToken({ ...editToken, scope: undefined })],
  ['another scope', createToken({ ...editToken, scope: 'wiki:edit email' })],
  ['another audience', createToken({ ...editToken, aud: editToken.iss })],
  [
    'more audiences',
    createToken({ ...editToken, aud: [editToken.aud, 'other'] }),
  ],
  ['another issuer', createToken({ ...editToken, iss: 'https://example.com' })],
  ['an expired token', createToken({ ...editToken, exp: 1 })],
  ['a key that is not ours', createToken(editToken, stranger.privateKey)],
] as const) {
  test(`Cannot save with ${name}`, async () => {
    const permission = await send('GET', 'page-permission', token)
    expect(await permission.text()).not.toContain('"granted":true')
    const saved = await send('PUT', 'page', token)
    expect([403, 500]).toContain(saved.status)
    expect(await saved.text()).not.toContain('revision')
  })
}
