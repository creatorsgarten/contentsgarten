import type { APIRoute } from 'astro'

export const GET: APIRoute = ({ redirect }) =>
  redirect('https://creatorsgarten.org/wiki')
