import type { Contentsgarten } from 'contentsgarten'
import { Env } from 'lazy-strict-env'
import { z } from 'zod'
import { createFirebaseAuth } from './firebaseAuth.server'

export const config = {
  testing: Env(
    z.object({
      BACKEND: z
        .union([z.enum(['real', 'fake']), z.string().url()])
        .default('real'),
    }),
  ),
  credentials: Env(
    z.object({
      GH_APP_ID: z.coerce.number(),
      GH_APP_PRIVATE_KEY: z.string(),
      GH_REPO: z
        .string()
        .regex(/^[^/\s]+\/[^/\s]+$/, 'Must be <owner>/<repo> format'),

      REDIS_URL: z.string(),
      CACHE_SIGNING_KEY: z.string(),
      MONGO_URI: z.string(),
    }),
  ),
}

let instance: Promise<Contentsgarten> | undefined

export function getInstance() {
  if (instance) {
    return instance
  }
  const contentsgarten =
    config.testing.BACKEND === 'fake'
      ? createFakeInstance()
      : createStandloneInstance()
  instance = contentsgarten
  return contentsgarten
}

export function isTestMode() {
  return config.testing.BACKEND === 'fake'
}

async function createFakeInstance() {
  const { testing } = await import('contentsgarten')
  return testing.createFakeInstance()
}

async function createStandloneInstance() {
  const { createContentsgarten } = await import('contentsgarten')
  const contentsgarten = createContentsgarten({
    auth: createFirebaseAuth('creatorsgarten-wiki'),
    github: {
      auth: {
        appId: config.credentials.GH_APP_ID,
        privateKey: Buffer.from(
          config.credentials.GH_APP_PRIVATE_KEY,
          'base64',
        ).toString(),
      },
      repo: config.credentials.GH_REPO,
      branch: 'main',
    },
    mongodb: {
      uri: config.credentials.MONGO_URI,
      database: 'contentsgarten_wiki',
    },
    authorizer: (ctx) => {
      if (ctx.user.id === 193136) {
        return { granted: true }
      }
      return {
        granted: false,
        reason: 'Right now only @dtinth can edit this wiki.',
      }
    },
  })
  return contentsgarten
}
