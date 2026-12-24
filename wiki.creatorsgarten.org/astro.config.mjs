import { defineConfig } from 'astro/config'

import sentry from '@sentry/astro'
import node from '@astrojs/node'
import react from '@astrojs/react'
import tailwindcss from '@tailwindcss/vite'

// https://astro.build/config
export default defineConfig({
  output: 'server',
  adapter: node({
    mode: 'standalone',
  }),
  integrations: [
    react(),
    // The DSN is set in `sentry.client.config.ts` and `sentry.server.config.ts`
    sentry({
      project: 'contentsgarten',
      authToken: process.env.SENTRY_AUTH_TOKEN,
    }),
  ],

  vite: {
    plugins: [tailwindcss()],
    ssr: {
      external: ['contentsgarten', '@contentsgarten/html'],
    },
    server: {
      watch: {
        ignored: ['!**/node_modules/contentsgarten/**'],
      },
    },
  },
  server: {
    port: 18572,
  },
})
