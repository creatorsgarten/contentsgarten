import * as Sentry from '@sentry/astro'
import { isEditToken } from './authorizer'

/**
 * Finds out who still uses the RPC API, and which kinds of token are in use, so
 * we know what can be removed.
 *
 * Every use is written to the server log. The log is lost on each deployment,
 * so each caller is also reported to Sentry, at most once a day.
 *
 * It must recognize programs, not people. Never add a token, a claim that says
 * who the user is, an IP address, or a full URL.
 */
export function logUsage(request: Request, api: 'rpc' | 'rest') {
  try {
    const usage = describeUsage(request, api)
    if (!usage) return
    console.log(`[wiki-api-usage] ${JSON.stringify(usage)}`)
    reportOncePerDay(usage)
  } catch (error) {
    console.error('[wiki-api-usage] Unable to log', error)
  }
}

export interface Usage {
  api: 'rpc' | 'rest'
  /** Such as `GET search` */
  operation: string
  /** The Cloudflare worker or the website that sent the request, if known */
  from: string
  /** The program that sent the request, without details of the device */
  client: string
  /** The kind of token, as the token itself says */
  token: string
}

export function describeUsage(
  request: Request,
  api: Usage['api'],
): Usage | undefined {
  const token = describeToken(request.headers.get('authorization'))
  // This is how everyone should read and edit the wiki.
  if (api === 'rest' && (token === 'none' || token === 'edit token')) return

  const { headers } = request
  const { pathname } = new URL(request.url)
  return {
    api,
    operation: clean(`${request.method} ${pathname.split('/')[3] ?? ''}`),
    from: clean(
      headers.get('cf-worker') ||
        getHost(headers.get('origin')) ||
        getHost(headers.get('referer')) ||
        'unknown',
    ),
    client: clean(headers.get('user-agent')?.split(' ')[0] || 'unknown'),
    token,
  }
}

function describeToken(authorization: string | null): string {
  const token = authorization?.split(' ').pop()
  if (!token) return 'none'
  const claims = readClaims(token)
  if (!claims) return 'not a JWT'
  if (isEditToken(claims)) return 'edit token'
  const issuer = getHost(claims.iss)
  if (issuer === 'securetoken.google.com') return 'Firebase'
  if (issuer !== 'creatorsgarten.org') return 'other issuer'
  const audience = getHost(claims.aud) || 'an app without a web address'
  return clean(`creatorsgarten.org, for ${audience}`)
}

function readClaims(token: string): { iss?: unknown; aud?: unknown } | null {
  try {
    const payload = Buffer.from(token.split('.')[1], 'base64url').toString()
    return JSON.parse(payload)
  } catch {
    return null
  }
}

/** Only the host, because the rest of a URL can say what a person looks at. */
function getHost(url: unknown): string | undefined {
  if (typeof url !== 'string' || !URL.canParse(url)) return
  return new URL(url).host || undefined
}

/** Callers choose these values, so keep them short and on one line. */
function clean(value: string) {
  return value.replace(/[^\w ./:,()-]/g, '?').slice(0, 80)
}

const lastReported = new Map<string, number>()
const day = 24 * 60 * 60 * 1000

function reportOncePerDay(usage: Usage) {
  const key = JSON.stringify([usage.api, usage.from, usage.client, usage.token])
  const now = Date.now()
  if (now - (lastReported.get(key) ?? 0) < day) return
  // Do not let made-up callers fill the memory or Sentry.
  if (!lastReported.has(key) && lastReported.size >= 100) return
  lastReported.set(key, now)

  const event: Sentry.Event = {
    // Sentry drops an event that has the same message as the one before it.
    message: `Still in use: ${JSON.stringify(usage)}`,
    level: 'info',
    // One issue. Its tags tell the callers apart.
    fingerprint: ['wiki-api-usage'],
    tags: Object.fromEntries(
      Object.entries(usage).map(([name, value]) => [`usage.${name}`, value]),
    ),
  }
  // The current scopes hold the request, and Sentry would add its address,
  // headers and cookies to the event. New scopes hold nothing.
  Sentry.withIsolationScope(new Sentry.Scope(), () =>
    Sentry.getClient()?.captureEvent(event, {}, new Sentry.Scope()),
  )
}
