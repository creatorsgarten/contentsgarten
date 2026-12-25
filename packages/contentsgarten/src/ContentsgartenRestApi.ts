import { openapi } from '@elysiajs/openapi'
import { Elysia } from 'elysia'
import { omit } from 'lodash-es'
import { z } from 'zod'
import { Contentsgarten } from './Contentsgarten'
import { User } from './ContentsgartenAuth'
import { PageDatabaseSearch } from './ContentsgartenPageDatabase'
import { authorize, resolveAuthState } from './ContentsgartenRequestHelpers'
import { LaxPageRefRegex, PageRefRegex } from './PageRefRegex'
import {
  GetPageResult,
  getPage,
  invalidateCachedPageFile,
  pageRefToFilePath,
  savePageToDatabase,
} from './getPage'
import { cache } from './cache'

const LaxPageRef = z.string().regex(LaxPageRefRegex)
const PageRef = z.string().regex(PageRefRegex)

const CoAuthor = z
  .string()
  .max(120)
  .regex(
    /^[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N} ._()/+-]* <[\w.+-]+@[\w-]+(\.[\w-]+)+>$/u,
    'Must look like: Name <email@example.com>',
  )
  .refine(
    (coAuthor) => !/github\.com>$/i.test(coAuthor),
    'Must not be a GitHub address, because those credit a GitHub user',
  )
  .describe(
    'Who else to credit in the commit, such as the agent that made the change ' +
      'for the user. For example: Claude <noreply@anthropic.com>',
  )

const UserInfoResult = z.union([
  z.object({ authenticated: z.literal(true), user: User }),
  z.object({
    authenticated: z.literal(false),
    reason: z.string(),
  }),
])

const ViewResult = GetPageResult.merge(z.object({ perf: z.array(z.string()) }))

const ContributorsResult = z.object({
  contributors: z.array(
    z.object({
      login: z.string(),
      avatarUrl: z.string(),
      contributions: z.number(),
    }),
  ),
  perf: z.array(z.string()),
})

const PermissionResult = z.object({
  granted: z.boolean(),
  reason: z.string().optional(),
})

const SearchResult = z.object({
  count: z.number(),
  results: z.array(
    z.object({
      lastModified: z.date().nullable(),
      pageRef: z.string(),
      frontMatter: z.record(z.string(), z.any()),
    }),
  ),
  explain: z.any().optional(),
})

/**
 * Builds the Elysia app for the REST API. Exported (in addition to the
 * WinterCG handler below) so a build script can call `.handle()` directly
 * to export a static OpenAPI spec without starting a server.
 */
export function createContentsgartenRestApp(core: Contentsgarten, prefix = '') {
  return new Elysia({ prefix })
    .use(
      openapi({
        mapJsonSchema: {
          zod: (schema: z.ZodType) =>
            z.toJSONSchema(schema, {
              target: 'draft-7',
              io: 'input',
              // `z.date()` has no JSON Schema equivalent; it is serialized as an
              // ISO 8601 string.
              unrepresentable: 'any',
              override: ({ zodSchema, jsonSchema }) => {
                if (zodSchema._zod.def.type === 'date') {
                  jsonSchema.type = 'string'
                  jsonSchema.format = 'date-time'
                }
              },
            }),
        },
        documentation: {
          info: { title: 'Contentsgarten', version: '1' },
          components: {
            securitySchemes: {
              bearerAuth: { type: 'http', scheme: 'bearer' },
            },
          },
        },
      }),
    )
    .derive(({ headers }) => ({
      ctx: core.createContext({
        authToken: headers.authorization?.split(' ').pop(),
      }),
    }))
    .get('/about', () => ({ name: 'Contentsgarten' }), {
      response: { 200: z.object({ name: z.string() }) },
      detail: { summary: 'Returns information about the instance' },
    })
    .get(
      '/user',
      async ({ ctx }) => {
        return resolveAuthState(ctx)
      },
      {
        response: { 200: UserInfoResult },
        detail: { summary: 'Returns the info of the authenticated user' },
      },
    )
    .get(
      '/page',
      async ({ ctx, query }) => {
        const pageRef = query.pageRef
        const withFile = query.withFile !== 'false'
        const revalidate = query.revalidate === 'true'
        const render = query.render === 'true'
        const page = await getPage(ctx, pageRef, revalidate, render)
        const result: GetPageResult = withFile ? page : omit(page, 'file')
        return { ...result, perf: ctx.perf.toMessageArray() }
      },
      {
        query: z.object({
          pageRef: LaxPageRef,
          withFile: z.string().optional(),
          revalidate: z.string().optional(),
          render: z.string().optional(),
        }),
        response: { 200: ViewResult },
        detail: { summary: 'Returns the page information' },
      },
    )
    .get(
      '/page-contributors',
      async ({ ctx, query }) => {
        const pageRef = query.pageRef
        const filePath = pageRefToFilePath(ctx, pageRef)
        const result = await cache(
          ctx,
          `contributors:${filePath}`,
          async () => {
            return ctx.app.storage.listContributors(ctx, filePath)
          },
          300e3,
        )
        return { ...result, perf: ctx.perf.toMessageArray() }
      },
      {
        query: z.object({ pageRef: LaxPageRef }),
        response: { 200: ContributorsResult },
        detail: { summary: 'Returns the contributors of a page' },
      },
    )
    .get(
      '/page-permission',
      async ({ ctx, query }) => {
        const pageRef = query.pageRef
        const authState = await resolveAuthState(ctx)
        return authorize(ctx, authState, pageRef)
      },
      {
        query: z.object({ pageRef: PageRef }),
        response: { 200: PermissionResult },
        detail: {
          summary:
            'Checks whether the authenticated user is allowed to edit a page',
        },
      },
    )
    .put(
      '/page',
      async ({ ctx, query, body, status }) => {
        const pageRef = query.pageRef
        const filePath = pageRefToFilePath(ctx, pageRef)
        const authState = await ctx.perf.measure('resolveAuthState', () =>
          resolveAuthState(ctx),
        )
        const userId = authState.authenticated ? authState.user.id : undefined
        const authz = await ctx.perf.measure('authorize', () =>
          authorize(ctx, authState, pageRef),
        )
        if (!authz.granted) {
          return status(403, {
            error: `You are not allowed to edit this page: ${authz.reason}`,
          })
        }
        const result = await ctx.perf.measure('putFile', () =>
          ctx.app.storage.putFile(ctx, filePath, {
            content: Buffer.from(body.newContent),
            revision: body.oldRevision,
            message:
              `Update page ${pageRef}` +
              (body.summary ? `: ${body.summary}` : ''),
            userId,
            username: authz.username,
            coAuthor: body.coAuthor,
          }),
        )
        await savePageToDatabase(ctx, pageRef, {
          content: Buffer.from(body.newContent),
          revision: result.revision,
          lastModified: result.lastModified,
          lastModifiedBy: result.lastModifiedBy,
        })
        await ctx.perf.measure('invalidateCachedPageFile', () =>
          invalidateCachedPageFile(ctx, pageRef),
        )
        return { revision: result.revision, perf: ctx.perf.toMessageArray() }
      },
      {
        query: z.object({ pageRef: PageRef }),
        body: z.object({
          summary: z
            .string()
            .max(300)
            .regex(/^[^\r\n]*$/, 'Must be a single line')
            .optional()
            .describe('What changed and why. Added to the commit message.'),
          coAuthor: CoAuthor.optional(),
          newContent: z.string(),
          oldRevision: z.string().optional(),
        }),
        response: {
          200: z.object({
            revision: z.string().optional(),
            perf: z.array(z.string()).optional(),
          }),
          403: z.object({ error: z.string() }),
        },
        detail: { summary: 'Attempts to save changes to a page' },
      },
    )
    .get(
      '/pages',
      async ({ ctx, query }) => {
        return ctx.app.pageDatabase.queryPages(query.q ?? {})
      },
      {
        query: z.object({
          q: PageDatabaseSearch.optional().describe(
            'JSON-encoded search query, matching the shape of PageDatabaseSearch',
          ),
        }),
        response: { 200: SearchResult },
        detail: {
          summary:
            'Runs a query against the pages in database. Most recently updated pages are returned first.',
        },
      },
    )
}

/**
 * Creates a WinterCG-compliant request handler (`(request: Request) =>
 * Promise<Response>`) for the REST API, ready to be mounted on any
 * fetch-compatible server/runtime (Bun, Node, Astro, Next.js, Deno,
 * Cloudflare Workers, etc). `prefix` should match the path the handler is
 * mounted at (e.g. `/api/rest`), so incoming request URLs are matched
 * correctly.
 */
export function handleContentsgartenRestRequest(
  core: Contentsgarten,
  prefix = '',
) {
  const app = createContentsgartenRestApp(core, prefix)
  return (request: Request) => app.handle(request)
}
