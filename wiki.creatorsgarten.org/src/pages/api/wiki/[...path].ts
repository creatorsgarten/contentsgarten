import type { APIRoute } from 'astro'
import { handleRestRequest } from '../../../utils/contentsgarten'

export const ALL: APIRoute = ({ request }) => handleRestRequest(request)
