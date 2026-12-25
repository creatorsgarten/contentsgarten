import {
  createContentsgarten,
  handleContentsgartenRestRequest,
} from 'contentsgarten'
import { createHmac, generateKeyPairSync, sign } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { createSiteAuth } from '../src/utils/auth'
import { authorizer } from '../src/utils/authorizer'

const site = generateKeyPairSync('rsa', { modulusLength: 2048 })
const stranger = generateKeyPairSync('rsa', { modulusLength: 2048 })

/** The same setup as the live server, but with a key that this test knows. */
const wiki = createContentsgarten({
  github: { auth: { appId: 1, privateKey: '' }, repo: 'a/b', branch: 'main' },
  mongodb: { uri: 'mongodb://localhost' },
  auth: createSiteAuth({
    keys: [{ ...site.publicKey.export({ format: 'jwk' }), kid: 'riffy1' }],
  }),
  authorizer,
})
const handle = handleContentsgartenRestRequest(wiki, '/api/wiki')

const editToken = {
  iss: 'https://creatorsgarten.org',
  aud: 'https://wiki.creatorsgarten.org',
  scope: 'wiki:edit',
  exp: Math.floor(Date.now() / 1000) + 300,
  sub: 'someone-id',
  name: 'Someone',
  connections: { github: { id: 1, username: 'someone' } },
}

const siteHeader = { alg: 'RS256', kid: 'riffy1' }
const encode = (value: object) =>
  Buffer.from(JSON.stringify(value)).toString('base64url')

function createToken(
  claims: object,
  { header = siteHeader as object, key = site.privateKey } = {},
) {
  const data = `${encode(header)}.${encode(claims)}`
  const signature = sign('sha256', Buffer.from(data), key)
  return `${data}.${signature.toString('base64url')}`
}

/** Uses our public key, which anyone can read, as if it were a password. */
function createTokenFromPublicKey() {
  const data = `${encode({ ...siteHeader, alg: 'HS256' })}.${encode(editToken)}`
  const secret = site.publicKey.export({ format: 'pem', type: 'spki' })
  return `${data}.${createHmac('sha256', secret).update(data).digest('base64url')}`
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

test('An edit token says who the user is', async () => {
  const response = await send('GET', 'user', createToken(editToken))
  expect(await response.json()).toEqual({
    authenticated: true,
    user: { id: 1, name: 'Someone', uid: 'someone-id' },
  })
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
  ['a bad signature', createToken(editToken, { key: stranger.privateKey })],
  [
    'an unknown key ID',
    createToken(editToken, { header: { ...siteHeader, kid: 'other' } }),
  ],
  ['no key ID', createToken(editToken, { header: { alg: 'RS256' } })],
  ['another algorithm', createTokenFromPublicKey()],
  ['no signature', `${encode({ alg: 'none' })}.${encode(editToken)}.`],
  ['no GitHub account', createToken({ ...editToken, connections: {} })],
  ['something that is not a token', 'hello'],
] as const) {
  test(`Cannot save with ${name}`, async () => {
    const permission = await send('GET', 'page-permission', token)
    expect(permission.status).toBe(200)
    expect(await permission.json()).toMatchObject({ granted: false })
    const saved = await send('PUT', 'page', token)
    expect(saved.status).toBe(403)
    expect(await saved.text()).not.toContain('revision')
  })
}
