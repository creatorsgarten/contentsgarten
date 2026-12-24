import { describe, expect, test } from 'vitest'
import { handleContentsgartenRequest } from './Contentsgarten'
import { testing } from './testing'

/**
 * Projects outside this repository call the RPC API with plain HTTP requests
 * instead of a tRPC client, for example grtn.org and creatorsgarten/discussions
 * (`search`). These tests pin the request and response shapes they rely on.
 */
describe('RPC API over plain HTTP', () => {
  const instance = testing.createFakeInstance()
  const call = (path: string, init?: RequestInit) =>
    handleContentsgartenRequest(
      instance,
      new Request(`http://localhost/api/contentsgarten/${path}`, init),
      '/api/contentsgarten',
    )
  const get = (procedure: string, input?: unknown) =>
    call(
      procedure +
        (input === undefined
          ? ''
          : '?' + new URLSearchParams({ input: JSON.stringify(input) })),
    )

  test('query without input', async () => {
    const res = await get('about')
    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toBe('no-store')
    expect(await res.json()).toEqual({
      result: { data: { name: 'Contentsgarten' } },
    })
  })

  test.each([
    [{}],
    [{ prefix: 'Events/' }],
    [{ match: { 'event.site': true, type: ['a', 'b'] } }],
  ])('search %j', async (input) => {
    const res = await get('search', input)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({
      result: { data: { count: 0, results: [] } },
    })
  })

  test('invalid input is rejected', async () => {
    const res = await get('search', { prefix: 'no trailing slash' })
    expect(res.status).toBe(400)
  })

  test('save, then view', async () => {
    const pageRef = 'RpcTest/RoundTrip'
    const saved = await call('save', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: 'Bearer fake:1',
      },
      body: JSON.stringify({
        pageRef,
        newContent: '---\ntitle: Hello\n---\nHello from RPC',
      }),
    })
    expect(saved.status).toBe(200)
    const { revision } = (await saved.json()).result.data
    expect(revision).toEqual(expect.any(String))

    const viewed = await get('view', { pageRef, withFile: true, render: true })
    expect(viewed.status).toBe(200)
    expect((await viewed.json()).result.data).toMatchObject({
      status: 200,
      pageRef,
      frontMatter: { title: 'Hello' },
      file: { revision },
      rendered: { html: expect.stringContaining('Hello from RPC') },
    })
  })
})
