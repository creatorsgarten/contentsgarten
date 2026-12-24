import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'

for (const [from, to] of [
  ['/', '/wiki'],
  ['/wiki', '/wiki'],
  ['/wiki/MainPage', '/wiki/MainPage'],
  ['/wiki/Events/bkkjs25', '/wiki/Events/bkkjs25'],
  ['/wiki/Special/AllPages', '/wiki/Special/AllPages'],
  ['/wiki/Ring?redirect=no', '/wiki/Ring?redirect=no'],
  ['/wiki/%E0%B8%81', '/wiki/%E0%B8%81'],
]) {
  test(`${from} leads to creatorsgarten.org`, async ({ request }) => {
    const response = await request.get(from, { maxRedirects: 0 })
    expect(response.status()).toBe(302)
    expect(response.headers().location).toBe(`https://creatorsgarten.org${to}`)
  })
}

test('Saves a page and reads it back', async ({ request }) => {
  const pageRef = 'Playground/' + randomUUID()
  const newContent = '# Hello\n\n[[MainPage]]'
  const params = { pageRef }

  const refused = await request.put('/api/wiki/page', {
    params,
    data: { newContent },
  })
  expect(refused.status()).toBe(403)

  // Sign in as a user of the fake backend
  const headers = { authorization: 'Bearer fake:1' }
  const permission = await request.get('/api/wiki/page-permission', {
    params,
    headers,
  })
  expect(await permission.json()).toEqual({ granted: true })
  const saved = await request.put('/api/wiki/page', {
    params,
    headers,
    data: {
      newContent,
      summary: 'Say hello',
      coAuthor: 'Claude <noreply@anthropic.com>',
    },
  })
  expect(saved.ok()).toBe(true)
  const { revision } = await saved.json()

  const response = await request.get('/api/wiki/page', {
    params: { ...params, render: 'true' },
  })
  const page = await response.json()
  expect(page).toMatchObject({
    status: 200,
    file: { content: newContent, revision },
  })
  expect(page.rendered.html).toContain('href="/wiki/MainPage"')
})

test('Finds pages', async ({ request }) => {
  const response = await request.get('/api/wiki/pages', {
    params: { q: JSON.stringify({ match: { type: 'Event' } }) },
  })
  expect(await response.json()).toEqual({ count: 0, results: [] })
})

test('API documentation describes the REST API', async ({ request }) => {
  expect(await (await request.get('/api')).text()).toContain(
    '/api/wiki/openapi/json',
  )
  const response = await request.get('/api/doc')
  expect(response.ok()).toBe(true)
  const spec = await response.json()
  expect(Object.keys(spec.paths)).toContain('/api/wiki/page')
})

test('RPC API still answers plain HTTP requests', async ({ request }) => {
  const response = await request.get('/api/contentsgarten/search', {
    params: { input: JSON.stringify({ match: { type: 'Event' } }) },
  })
  expect(await response.json()).toEqual({
    result: { data: { count: 0, results: [] } },
  })
})
