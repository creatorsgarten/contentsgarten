import { describe, expect, test } from 'vitest'
import { createContentsgartenRestApp } from './ContentsgartenRestApi'
import { testing } from './testing'

function createApp() {
  return createContentsgartenRestApp(testing.createFakeInstance())
}

function req(
  app: ReturnType<typeof createApp>,
  method: string,
  path: string,
  options: { auth?: string; body?: unknown } = {},
) {
  return app.handle(
    new Request(`http://localhost${path}`, {
      method,
      headers: {
        ...(options.body ? { 'content-type': 'application/json' } : {}),
        ...(options.auth ? { authorization: `Bearer ${options.auth}` } : {}),
      },
      body: options.body ? JSON.stringify(options.body) : undefined,
    }),
  )
}

describe('ContentsgartenRestApi', () => {
  test('GET /openapi/json — describes parameters and responses', async () => {
    const app = createApp()
    const res = await req(app, 'GET', '/openapi/json')
    expect(res.status).toBe(200)
    const spec = await res.json()
    const getPage = spec.paths['/page'].get
    expect(getPage.parameters.map((p: { name: string }) => p.name)).toContain(
      'pageRef',
    )
    expect(
      getPage.responses['200'].content['application/json'].schema.properties,
    ).toHaveProperty('rendered')
  })

  test('GET /about', async () => {
    const app = createApp()
    const res = await req(app, 'GET', '/about')
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ name: 'Contentsgarten' })
  })

  test('GET /user — unauthenticated', async () => {
    const app = createApp()
    const res = await req(app, 'GET', '/user')
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ authenticated: false })
  })

  test('GET /user — authenticated', async () => {
    const app = createApp()
    const res = await req(app, 'GET', '/user', { auth: 'fake:1' })
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({
      authenticated: true,
      user: { id: 1 },
    })
  })

  test('GET /page — missing page', async () => {
    const app = createApp()
    const res = await req(
      app,
      'GET',
      '/page?pageRef=RestApiTest%2FDoesNotExist',
    )
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.status).toBe(404)
  })

  test('GET /page — invalid page ref is rejected', async () => {
    const app = createApp()
    const res = await req(app, 'GET', '/page?pageRef=not%20valid')
    expect(res.status).toBe(422)
  })

  test('save then view a page', async () => {
    const app = createApp()
    const pageRef = 'RestApiTest/RoundTrip'
    const q = `pageRef=${encodeURIComponent(pageRef)}`

    const saveRes = await req(app, 'PUT', `/page?${q}`, {
      auth: 'fake:1',
      body: { newContent: '# Hello from the REST API' },
    })
    expect(saveRes.status).toBe(200)
    const saved = await saveRes.json()
    expect(saved.revision).toBeTruthy()
    expect(saved.perf).toEqual(
      expect.arrayContaining([
        expect.stringContaining('authorize'),
        expect.stringContaining('putFile'),
        expect.stringContaining('savePageToDatabase'),
      ]),
    )

    const viewRes = await req(app, 'GET', `/page?${q}`)
    expect(viewRes.status).toBe(200)
    const viewed = await viewRes.json()
    expect(viewed.status).toBe(200)
    expect(viewed.file.content).toContain('Hello from the REST API')
  })

  describe('PUT /page — commit message', () => {
    async function save(body: Record<string, unknown>) {
      const instance = testing.createFakeInstance()
      const messages: string[] = []
      const coAuthors: (string | undefined)[] = []
      const { storage } = instance.createContext({}).app
      const putFile = storage.putFile
      storage.putFile = (ctx, path, options) => {
        messages.push(options.message)
        coAuthors.push(options.coAuthor)
        return putFile(ctx, path, options)
      }
      const app = createContentsgartenRestApp(instance)
      const res = await req(app, 'PUT', '/page?pageRef=RestApiTest%2FSummary', {
        auth: 'fake:1',
        body: { newContent: 'Hello', ...body },
      })
      return { status: res.status, messages, coAuthors }
    }

    test('has the summary', async () => {
      expect(await save({ summary: 'Say hello' })).toMatchObject({
        status: 200,
        messages: ['Update page RestApiTest/Summary: Say hello'],
      })
    })

    test('does not need a summary', async () => {
      expect((await save({})).messages).toEqual([
        'Update page RestApiTest/Summary',
      ])
    })

    test('has no extra lines from the summary', async () => {
      expect(
        await save({ summary: 'Hi\n\nCo-authored-by: X <1+x@example.com>' }),
      ).toMatchObject({ status: 422, messages: [] })
    })

    test('credits a co-author', async () => {
      const coAuthor = 'Claude <noreply@anthropic.com>'
      expect(await save({ coAuthor })).toMatchObject({
        status: 200,
        coAuthors: [coAuthor],
      })
    })

    test.each([
      'Claude',
      '<noreply@anthropic.com>',
      'Claude <noreply@anthropic.com> <1+x@users.noreply.github.com>',
      'Claude <noreply@anthropic.com>\nCo-authored-by: X <x@example.com>',
      'Claude <noreply@anthropic.com>\n',
      'Someone else <1+someone@users.noreply.github.com>',
      'Someone else <someone@users.noreply.GitHub.com>',
    ])('refuses the co-author %j', async (coAuthor) => {
      expect(await save({ coAuthor })).toMatchObject({
        status: 422,
        messages: [],
      })
    })
  })

  test.each([
    ['invalid YAML', '---\ntitle: "unclosed\n---\nHello'],
    ['JavaScript', '---js\n{ title: globalThis.pwned = "yes" }\n---\nHello'],
  ])(
    'a page with %s in its front matter can be saved, viewed and fixed',
    async (name, broken) => {
      const app = createApp()
      const url = `/page?pageRef=RestApiTest%2FBroken${name.replace(' ', '')}`
      const save = async (newContent: string) =>
        (await req(app, 'PUT', url, { auth: 'fake:1', body: { newContent } }))
          .status
      const view = async () => (await req(app, 'GET', url)).json()

      expect(await save(broken)).toBe(200)
      // The error must not go away when the page is viewed again.
      for (let i = 0; i < 2; i++) {
        const page = await view()
        expect(page.status).toBe(500)
        expect(page.file.content).toBe(broken)
      }
      expect(globalThis).not.toHaveProperty('pwned')

      expect(await save('Hello')).toBe(200)
      expect((await view()).status).toBe(200)
    },
  )

  test('PUT /page — unauthenticated is forbidden', async () => {
    const app = createApp()
    const res = await req(app, 'PUT', '/page?pageRef=RestApiTest%2FNoAuth', {
      body: { newContent: 'nope' },
    })
    expect(res.status).toBe(403)
    const body = await res.json()
    expect(body.error).toContain('Not authenticated')
  })

  test('GET /page-contributors', async () => {
    const app = createApp()
    const res = await req(
      app,
      'GET',
      '/page-contributors?pageRef=RestApiTest%2FFoo',
    )
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.contributors).toEqual([])
  })

  test('GET /page-permission', async () => {
    const app = createApp()
    const res = await req(
      app,
      'GET',
      '/page-permission?pageRef=RestApiTest%2FFoo',
      { auth: 'fake:1' },
    )
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ granted: true })
  })

  test('GET /pages — search, no query', async () => {
    const app = createApp()
    const res = await req(app, 'GET', '/pages')
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body).toEqual({ count: 0, results: [] })
  })

  test('GET /pages — search with a non-empty q param', async () => {
    // Regression test: Elysia auto-parses query values that look like JSON
    // into objects *before* schema validation runs, regardless of the
    // declared query schema. `q`'s schema must accept the parsed object
    // (PageDatabaseSearch), not a raw string — otherwise this 422s.
    const app = createApp()
    const q = JSON.stringify({ prefix: 'Events/', match: { event: true } })
    const res = await req(app, 'GET', `/pages?q=${encodeURIComponent(q)}`)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body).toEqual({ count: 0, results: [] })
  })

  test('mounted with a prefix', async () => {
    const app = createContentsgartenRestApp(
      testing.createFakeInstance(),
      '/api/rest',
    )
    const prefixed = await req(app, 'GET', '/api/rest/about')
    expect(prefixed.status).toBe(200)
    const unprefixed = await req(app, 'GET', '/about')
    expect(unprefixed.status).toBe(404)
  })
})
