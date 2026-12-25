import { ContentsgartenStorage } from './ContentsgartenStorage'
import { ContentsgartenAuth } from './ContentsgartenAuth'
import { ContentsgartenPageDatabase } from './ContentsgartenPageDatabase'
import { Authorizer } from './Authorizer'

export interface ContentsgartenConfig {
  storage: ContentsgartenStorage
  pageDatabase: ContentsgartenPageDatabase
  auth: ContentsgartenAuth
  pageFilePrefix?: string
  pageFileExtension?: string
  authorizer: Authorizer
}
