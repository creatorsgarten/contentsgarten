import type { APIRoute } from 'astro'

/** People read and edit the wiki on creatorsgarten.org, at the same paths. */
export const ALL: APIRoute = ({ url, redirect }) =>
  redirect(`https://creatorsgarten.org${url.pathname}${url.search}`)
