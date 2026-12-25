# wiki.creatorsgarten.org

The API of the [Creatorsgarten wiki](https://creatorsgarten.org/wiki). It has no pages of its own: people read and edit the wiki on creatorsgarten.org, and old links lead there.

| Path                  | What it is                                       |
| --------------------- | ------------------------------------------------ |
| `/api/wiki`           | REST API. `/api` describes it.                   |
| `/api/contentsgarten` | Older RPC API, for apps that have not moved yet  |
| `/wiki/*`             | Redirects to the same page on creatorsgarten.org |

To run it without credentials, from the root of the repository:

```bash
pnpm turbo build --filter=creatorsgarten-wiki
cd wiki.creatorsgarten.org
BACKEND=fake pnpm dev
pnpm exec playwright test
```

A push to `main` deploys it.

## Who still uses the older API?

`src/utils/usageLog.ts` writes a `[wiki-api-usage]` line to the server log for each use of the RPC API, and for each older kind of token sent to the REST API. Each caller is also reported to Sentry once a day, in the issue "Still in use". Its `usage.*` tags tell the callers apart.

## Who can edit

`src/utils/authorizer.ts` decides who can edit. creatorsgarten.org keeps the list of people in the "creators" team, and sends an edit token with each page that it saves. The token is signed, works only on this server, and expires after a few minutes. With any other token, this server asks GitHub about the team itself.
