import { MongoClient } from 'mongodb'
import { Contentsgarten } from './Contentsgarten'
import { GitHubStorage } from './ContentsgartenStorage'
import { ContentsgartenUserConfig } from './ContentsgartenUserConfig'
import { GitHubApp } from './GitHubApp'
import { MongoDBPageDatabase } from './ContentsgartenPageDatabase'

export function createContentsgarten(
  config: ContentsgartenUserConfig,
): Contentsgarten {
  const gitHubApp = new GitHubApp(config.github.auth)
  const mongo = new MongoClient(config.mongodb.uri)
  const db = config.mongodb.database
    ? mongo.db(config.mongodb.database)
    : mongo.db()
  const contentsgarten = new Contentsgarten({
    storage: new GitHubStorage({
      repo: config.github.repo,
      branch: config.github.branch,
      app: gitHubApp,
    }),
    pageDatabase: new MongoDBPageDatabase(db),
    auth: config.auth,
    pageFileExtension: config.pageFileExtension,
    pageFilePrefix: config.pageFilePrefix,
    authorizer: async (ctx) => {
      const result = await config.authorizer(ctx)
      if (!result) {
        return {
          granted: false,
          reason: `The configured authorizer returns an unexpected value: \`${result}\`.`,
        }
      }
      return result
    },
  })
  return contentsgarten
}
