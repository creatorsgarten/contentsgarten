import type { APIRoute } from 'astro'

/** This URL used to serve the OpenAPI document of the tRPC-based API. */
export const GET: APIRoute = ({ redirect }) =>
  redirect('/api/wiki/openapi/json', 301)
