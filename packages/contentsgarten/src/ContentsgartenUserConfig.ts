import { Authorizer } from './Authorizer'
import { ContentsgartenAuth } from './ContentsgartenAuth'

export interface ContentsgartenUserConfig {
  github: GitHubUserConfig
  mongodb: MongoDBUserConfig
  pageFilePrefix?: string
  pageFileExtension?: string
  /** Finds out who the user is, from the bearer token of a request. */
  auth: ContentsgartenAuth
  /** Decides what a user may do. */
  authorizer: Authorizer
}

interface GitHubUserConfig {
  auth: GitHubAppAuthUserConfig
  repo: string
  branch: string
}

interface GitHubAppAuthUserConfig {
  appId: number
  privateKey: string
}

interface MongoDBUserConfig {
  uri: string
  database?: string
}
