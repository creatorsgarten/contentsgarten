---
'contentsgarten': major
---

The engine is smaller. It has one API, and it does not know any sign-in service.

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
