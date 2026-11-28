/**
 * Article view helpers (migration 062) — server-only.
 *
 * A "viewer" is a (client IP, user-agent) pair, hashed with
 * SHA-256 so the raw IP is never stored. Web Crypto is used
 * instead of node:crypto: it runs in the Node runtime and in
 * Cloudflare Workers alike.
 */

/** User-agent tokens that mark a request as a bot or crawler. */
const BOT_TOKENS = [
  'bot',
  'crawler',
  'spider',
  'slurp',
  'duckduckbot',
  'baiduspider',
  'yandexbot',
  'sogou',
  'exabot',
  'facebot',
  'facebookexternalhit',
  'twitterbot',
  'linkedinbot',
  'whatsapp',
  'telegram',
  'discordbot',
  'slackbot',
  'embedly',
  'pinterest',
  'headless',
  'phantomjs',
  'selenium',
  'playwright',
  'puppeteer',
  'curl',
  'wget',
  'python-requests',
  'python-urllib',
  'axios',
  'postman',
  'httpclient',
  'ahrefs',
  'semrush',
  'mj12bot',
  'dotbot',
  'petalbot',
]

/** True for bots, crawlers, link previewers and scripted clients. */
export function isBotUserAgent(userAgent: string): boolean {
  const ua = userAgent.trim().toLowerCase()
  // No user-agent at all is a script, not a reader.
  if (!ua) return true
  return BOT_TOKENS.some((token) => ua.includes(token))
}

/** Pseudonymous viewer id for the dedupe ledger (never a raw IP). */
export async function viewerHash(ip: string, userAgent: string): Promise<string> {
  const bytes = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(`${ip}|${userAgent}`),
  )
  return Array.from(new Uint8Array(bytes))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}
