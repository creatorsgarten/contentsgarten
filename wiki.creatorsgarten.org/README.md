# wiki.creatorsgarten.org

The API of the [Creatorsgarten wiki](https://creatorsgarten.org/wiki). It has no pages of its own: people read and edit the wiki on creatorsgarten.org, and old links lead there.

| Path        | What it is                                       |
| ----------- | ------------------------------------------------ |
| `/api/wiki` | REST API. `/api` describes it.                   |
| `/wiki/*`   | Redirects to the same page on creatorsgarten.org |

To run it without credentials, from the root of the repository:

```bash
pnpm turbo build --filter=creatorsgarten-wiki
cd wiki.creatorsgarten.org
BACKEND=fake pnpm dev
pnpm exec playwright test
```

A push to `main` deploys it.

## Who can edit

`src/utils/authorizer.ts` decides who can edit. creatorsgarten.org keeps the list of people in the "creators" team, and sends an edit token with each page that it saves. The token is signed, works only on this server, and expires after a few minutes. This server accepts no other token. Reading and searching need none.
