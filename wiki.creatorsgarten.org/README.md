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
