import { QueryClient } from '@tanstack/query-core'
import { describe, expect, test } from 'vitest'
import { GitHubStorage } from './ContentsgartenStorage'
import { GitHubApp } from './GitHubApp'
import { PerfContextImpl } from './PerfContextImpl'

const agent = 'Claude <noreply@anthropic.com>'

/** A storage on a fake GitHub, which remembers what is committed. */
function createStorage(graphqlAuthors: object[] = []) {
  const commits: string[] = []
  const octokit = {
    rest: {
      repos: {
        createOrUpdateFileContents: async ({
          message,
        }: {
          message: string
        }) => {
          commits.push(message)
          return {
            data: {
              content: { sha: 'r1' },
              commit: { author: { date: '2026-01-01T00:00:00Z' } },
            },
          }
        },
        getContent: async () => ({ data: { content: '', sha: 'r1' } }),
        listCommits: async () => ({
          data: [
            {
              author: { login: 'wiki[bot]' },
              commit: { message: commits.at(-1), author: {} },
            },
          ],
        }),
      },
    },
    request: async (route: string, params: { user_id?: number }) =>
      route === 'POST /graphql'
        ? {
            data: {
              data: {
                repository: {
                  object: {
                    history: {
                      nodes: [{ authors: { nodes: graphqlAuthors } }],
                    },
                  },
                },
              },
            },
          }
        : { data: { login: `user-${params.user_id}` } },
  }
  const queryClient = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity } },
  })
  queryClient.setQueryData(['octokit', 'owner/repo'], octokit)
  return {
    commits,
    ctx: { queryClient, app: { queryClient }, perf: new PerfContextImpl() },
    storage: new GitHubStorage({
      repo: 'owner/repo',
      branch: 'main',
      app: {} as GitHubApp,
    }),
  }
}

describe('GitHubStorage', () => {
  const content = Buffer.from('Hello')

  test('keeps all co-authors in one block, with the user first', async () => {
    const { storage, ctx, commits } = createStorage()
    const save = (options: { userId?: number; coAuthor?: string }) =>
      storage.putFile(ctx, 'a.md', { content, message: 'Hi', ...options })
    await save({ userId: 42, coAuthor: agent })
    await save({ userId: 42 })
    await save({ coAuthor: agent })
    await save({})
    const user = 'User <42+username@users.noreply.github.com>'
    expect(commits).toEqual([
      `Hi\n\n\nCo-authored-by: ${user}\nCo-authored-by: ${agent}`,
      `Hi\n\n\nCo-authored-by: ${user}`,
      `Hi\n\n\nCo-authored-by: ${agent}`,
      'Hi',
    ])
  })

  test('says that the user made the change, not the co-author', async () => {
    const { storage, ctx } = createStorage()
    const saved = await storage.putFile(ctx, 'a.md', {
      content,
      message: 'Hi',
      userId: 42,
      coAuthor: agent,
    })
    const read = await storage.getFile(ctx, 'a.md')
    expect(saved.lastModifiedBy).toEqual(['user-42'])
    expect(read?.lastModifiedBy).toEqual(['user-42'])
  })

  test('does not ask GitHub for a username that is known', async () => {
    const { storage, ctx } = createStorage()
    const saved = await storage.putFile(ctx, 'a.md', {
      content,
      message: 'Hi',
      userId: 42,
      username: 'someone',
    })
    expect(saved.lastModifiedBy).toEqual(['someone'])
    expect(ctx.perf.toMessageArray().join()).not.toContain(
      'resolveGitHubUsernameFromId',
    )
  })

  test('lists contributors when GitHub does not know an author', async () => {
    const { storage, ctx } = createStorage([
      { user: { login: 'someone', avatarUrl: '' } },
      { user: null },
    ])
    const { contributors } = await storage.listContributors(ctx, 'a.md')
    expect(contributors.map((c) => c.login)).toEqual(['someone'])
  })
})
