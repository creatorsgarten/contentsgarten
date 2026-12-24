import * as Sentry from '@sentry/astro'

Sentry.init({
  dsn: 'https://2adf8e5d748fd0b91803700de355d8bf@o4506355720323072.ingest.sentry.io/4506405274058752',
  enabled: import.meta.env.PROD && process.env.BACKEND !== 'fake',
})
