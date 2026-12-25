# contentsgarten

## 3.0.0-next.1

### Major Changes

- Replaced the tRPC-based API with a REST API powered by Elysia. An OpenAPI specification is available.
- 0fac530: The engine is smaller. It has one API, and it does not know any sign-in service.

  **Sign-in:** `createContentsgarten` takes one `auth`, which finds out who sent a request from its bearer token. The `firebase` and `customJwtAuth` settings are gone.

  ```ts
  import { createContentsgarten } from 'contentsgarten'
  import { createRemoteJWKSet, jwtVerify } from 'jose'

  const keys = createRemoteJWKSet(new URL('https://example.com/jwks.json'))

  createContentsgarten({
    auth: {
      async getAuthState(authToken) {
        if (!authToken) return { authenticated: false, reason: 'No token' }
        try {
          const { payload } = await jwtVerify(authToken, keys, {
            algorithms: ['RS256'],
            issuer: 'https://example.com',
            audience: 'my-wiki',
          })
          return {
            authenticated: true,
            // `id` is the numeric GitHub ID, which commits are credited to.
            user: {
              id: Number(payload.github_id),
              name: String(payload.name),
              uid: String(payload.sub),
            },
            claims: payload,
          }
        } catch (error) {
          return { authenticated: false, reason: String(error) }
        }
      },
    },
    // `authorizer` still decides what a user may do, and gets `user` and `claims`.
    // …
  })
  ```

  For Firebase, copy [`firebaseAuth.server.ts`](https://github.com/creatorsgarten/contentsgarten/blob/main/contentsgarten.netlify.app/app/utils/firebaseAuth.server.ts). For your own public keys, in place of `customJwtAuth`, see [`auth.ts`](https://github.com/creatorsgarten/contentsgarten/blob/main/wiki.creatorsgarten.org/src/utils/auth.ts).

  **tRPC API:** `handleContentsgartenRequest` and `ContentsgartenRouter` are gone. Use `handleContentsgartenRestRequest`, which answers at different paths. The answer is no longer inside `result.data`.

  - `search` is now `GET /pages?q=…`
  - `view` is now `GET /page`
  - `getContributors` is now `GET /page-contributors`
  - `getEditPermission` is now `GET /page-permission`
  - `userInfo` is now `GET /user`
  - `save` is now `PUT /page`

  **GitHub team check:** `gitHub.isUserInTeam` is gone from the authorizer. Decide from the `claims` of the token, or ask GitHub in your own code. `teamResolver` is gone from the options of `Contentsgarten`. Delete that line.

  **Helper packages:** `@contentsgarten/client-utils` and `@contentsgarten/server-utils` get no more releases. Use the Firebase SDK directly instead of the first, and call `handleContentsgartenRestRequest` from your own server code instead of the second.

### Minor Changes

- 8d5fda7: An authorizer can return the `username` of the user, so that saving a page does not have to ask GitHub for it.
- 101fb77: `PUT /page` accepts a `coAuthor`, who is credited in the commit next to the user.
- 2545a8c: `PUT /page` accepts a `summary`, which is added to the commit message.

### Patch Changes

- 2545a8c: A page whose front matter is not valid YAML can now be loaded and saved, so it can be fixed. Viewing it always shows the error.
- c38d90d: Fixed the generated OpenAPI specification having no parameters and empty response schemas. This broke when zod was upgraded to version 4, which `zod-to-json-schema` does not support.
- Fixed the REST API's `GET /pages` (search) endpoint always rejecting any non-empty `q` query parameter with a 422. Elysia parses query values that look like JSON into objects before schema validation runs, but the route declared `q` as a plain string — so any real query (only the empty/default case worked) failed validation.
- 2545a8c: Front matter that starts with `---js` is no longer run as code. Such a page now shows an error.
- 9c7b58e: Removed dependencies that were not used: `@keyv/redis`, `keyv`, `js-yaml`, `json-buffer` and `openapi-trpc`.
- 9c51832: `PUT /page` now returns `perf` timings for each save step.
- Updated dependencies [98776f4]
  - @contentsgarten/markdown@2.0.1-next.0

## 3.0.0-next.0

### Major Changes

- 5030f1c: Replaced the tRPC-based API with a REST API powered by Elysia. An OpenAPI specification is available.

### Patch Changes

- 2e7216c: Fixed the REST API's `GET /pages` (search) endpoint always rejecting any non-empty `q` query parameter with a 422. Elysia parses query values that look like JSON into objects before schema validation runs, but the route declared `q` as a plain string — so any real query (only the empty/default case worked) failed validation.

## 2.1.0

### Minor Changes

- beeacd2: Added `getContributors` API

## 2.0.1

### Patch Changes

- Updated dependencies [85edb28]
- Updated dependencies [85edb28]
- Updated dependencies [85edb28]
  - @contentsgarten/markdown@2.0.0

## 2.0.0

### Major Changes

- 4d47bab: Removed the ACL system, in favor of simple code-based configuration.

  In previous versions, granting edit access to the wiki is done by creating a `contentsgarten.config.yml` with configuration like this:

  ```yaml
  policies:
    - name: Allow anyone in "creators" team to edit the page contents
      permission: edit
      team: creatorsgarten/creators
  ```

  Now, the authorization logic is configured directly in the code. When calling `createContentsgarten`, you can pass in a `authorizer` function that determines whether the user can edit the wiki or not.

  ```js
      authorizer: async ({ gitHub, user }) => {
        if (await gitHub.isUserInTeam(user, 'creatorsgarten', 'creators')) {
          return { granted: true }
        }
        return {
          granted: false,
          reason: 'You should be in the "creators" team to edit the wiki.',
        }
      },
  ```

  This eliminated ~400 lines of code and the error messages are now more user-friendly.

### Minor Changes

- 2226727: Allow starting pageRef with a number

### Patch Changes

- 2226727: Fixed an issue where the page cache data is not purged from the memory cache after saving a page via an API.

## 1.8.1

### Patch Changes

- @contentsgarten/markdown@1.1.3

## 1.8.0

### Minor Changes

- 4e5fa18: Search API: Added ability to search by `pageRef`.

  - `{"pageRef":"MainPage"}` — Looks up a single page.
  - `{"pageRef":["MainPage","Syntax"]}` — Looks up multiple pages.

- 4e5fa18: Search API: Added ability to match pages that contains a property (of any value).

  - `{"match":{"event":true}}` — Looks up pages that have an `event` property with any value.

## 1.7.0

### Minor Changes

- 060294f: **Syntax change:** `query` method to be changed to `search` instead due to method conflicts with `@trpc/client`

## 1.6.0

### Minor Changes

- f47e19a: **Syntax change:** The `getpage` filter has been renamed to `get_page`.
- aebab74: The `view` method now returns a `perf` array which contains the performance logs
- cfd983a: Added redirection support. By setting `redirect: target` in the frontmatter, will cause `status` to be 301 and `targetPageRef` to be the page to redirect to. Consumers should handle this new status and redirect the user accordingly. Consumers can choose to handle `?redirect=no` to prevent redirection (thus allowing the page to be easily edited) like in MediaWiki.
- aebab74: Add a `query` API to query pages from the page database.
- f47e19a: Added `get_subpages` and `query_pages` Liquid filters.
- cfd983a: **Syntax change:** The [`jekyllInclude`](https://liquidjs.com/tutorials/options.html#Jekyll-include) option in Liquid.js has been turned off.

### Patch Changes

- cfd983a: Fixed a bug where authorship information is temporarily lost when saving a page.
  - @contentsgarten/markdown@1.1.2

## 1.5.0

### Minor Changes

- cac978d: Added an _experimental_ `getpage` Liquid filter to query the existence of another page or access its front-matter.

### Patch Changes

- 4fbf8a7: Fixed a bug where special pages do not return HTML content despite `render` flag set to true.
  - @contentsgarten/markdown@1.1.1

## 1.4.0

### Minor Changes

- 08d7777: Added a `render` option to the `view` procedure. When `true`, contentsgarten will render Markdown into HTML and include the rendered content in `rendered` output. In addition, it will also include a list of `headings`.

  Consumers no longer have to parse Markdown into HTML themselves, as it is now done by contentsgarten.

### Patch Changes

- Updated dependencies [08d7777]
- Updated dependencies [08d7777]
- Updated dependencies [08d7777]
  - @contentsgarten/markdown@1.1.0

## 1.3.0

### Minor Changes

- c7a92f4: expose lastModified and lastModifiedBy from view API

## 1.2.0

### Minor Changes

- f245bdf: expose frontMatter

## 1.1.0

### Minor Changes

- 5422e86: add frontmatter data to local cache, so that they can be queried easily in the db
- 574962d: add frontmatter support
- 6a26671: removed legacyCache option
