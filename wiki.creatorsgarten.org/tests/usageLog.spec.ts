import { expect, test } from '@playwright/test'
import { describeUsage } from '../src/utils/usageLog'

const base = 'https://wiki.creatorsgarten.org/api'

function createToken(claims: object) {
  const encode = (value: object) =>
    Buffer.from(JSON.stringify(value)).toString('base64url')
  return `Bearer ${encode({ alg: 'RS256' })}.${encode(claims)}.signature`
}

test('Recognizes a Cloudflare worker that uses the RPC API', () => {
  const request = new Request(`${base}/contentsgarten/search?input=private`, {
    headers: { 'cf-worker': 'grtn.org' },
  })
  expect(describeUsage(request, 'rpc')).toEqual({
    api: 'rpc',
    operation: 'GET search',
    from: 'grtn.org',
    client: 'unknown',
    token: 'none',
  })
})

test('Ignores reading through the REST API without a token', () => {
  const request = new Request(`${base}/wiki/pages`)
  expect(describeUsage(request, 'rest')).toBeUndefined()
})

const editToken = {
  iss: 'https://creatorsgarten.org',
  aud: 'https://wiki.creatorsgarten.org',
  scope: 'wiki:edit',
}

test('Ignores edit tokens, except on the RPC API', () => {
  const headers = { authorization: createToken(editToken) }
  const rest = new Request(`${base}/wiki/page`, { method: 'PUT', headers })
  expect(describeUsage(rest, 'rest')).toBeUndefined()
  const rpc = new Request(`${base}/contentsgarten/save`, { headers })
  expect(describeUsage(rpc, 'rpc')?.token).toBe('edit token')
})

for (const [claims, kind] of [
  [
    { iss: 'https://creatorsgarten.org', aud: 'https://example.com/private' },
    'creatorsgarten.org, for example.com',
  ],
  [
    { iss: 'https://creatorsgarten.org', aud: 'private' },
    'creatorsgarten.org, for an app without a web address',
  ],
  [{ iss: 'https://securetoken.google.com/private' }, 'Firebase'],
  [{ iss: 'https://private.example.com' }, 'other issuer'],
] as const) {
  test(`Tells the kind of token without who it is from: ${kind}`, () => {
    const request = new Request(`${base}/wiki/page?pageRef=private`, {
      method: 'PUT',
      headers: {
        authorization: createToken({ ...claims, name: 'private', sub: '1' }),
        cookie: 'private',
        referer: 'https://creatorsgarten.org/wiki/private',
        'user-agent': 'Mozilla/5.0 (private)',
      },
    })
    expect(describeUsage(request, 'rest')).toEqual({
      api: 'rest',
      operation: 'PUT page',
      from: 'creatorsgarten.org',
      client: 'Mozilla/5.0',
      token: kind,
    })
  })
}

test('Copes with tokens that are not a JWT', () => {
  for (const token of ['fake:1', 'a.b.c', 'a.bnVsbA.c']) {
    const request = new Request(`${base}/wiki/user`, {
      headers: { authorization: `Bearer ${token}` },
    })
    expect(describeUsage(request, 'rest')?.token).toBe('not a JWT')
  }
})
