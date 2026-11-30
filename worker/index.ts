import { analyzeRequestSchema } from '../src/lib/protocol'
import { generateStructured, UpstreamError } from './gemini'
import { buildAnalyzePrompt, buildMergePrompt } from './prompt'

interface RateLimiter {
  limit(options: { key: string }): Promise<{ success: boolean }>
}

interface Env {
  GEMINI_API_KEY: string
  /** Comma-separated model names, tried in order (each model has its own free quota). */
  GEMINI_MODELS?: string
  /** Comma-separated list of allowed browser origins, e.g. https://user.github.io */
  ALLOWED_ORIGINS: string
  RATE_LIMITER?: RateLimiter
}

const MAX_BODY_BYTES = 400_000
const FALLBACK_LIMIT = 10 // requests per minute per IP when the rate-limit binding is missing
const hits = new Map<string, number[]>()

function fallbackLimit(key: string): boolean {
  const now = Date.now()
  const recent = (hits.get(key) ?? []).filter((t) => now - t < 60_000)
  recent.push(now)
  hits.set(key, recent)
  return recent.length <= FALLBACK_LIMIT
}

function json(body: unknown, status: number, origin: string | null): Response {
  const headers: Record<string, string> = { 'content-type': 'application/json; charset=utf-8' }
  if (origin) {
    headers['access-control-allow-origin'] = origin
    headers['vary'] = 'Origin'
  }
  return new Response(JSON.stringify(body), { status, headers })
}

const fail = (code: string, message: string, status: number, origin: string | null) =>
  json({ error: { code, message } }, status, origin)

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const origin = request.headers.get('origin')
    const allowed = env.ALLOWED_ORIGINS.split(',').map((o) => o.trim())
    const originOk = origin !== null && allowed.includes(origin)

    if (request.method === 'OPTIONS') {
      if (!originOk) return new Response(null, { status: 403 })
      return new Response(null, {
        status: 204,
        headers: {
          'access-control-allow-origin': origin,
          'access-control-allow-methods': 'POST, OPTIONS',
          'access-control-allow-headers': 'content-type',
          'access-control-max-age': '600',
          vary: 'Origin',
        },
      })
    }

    const { pathname } = new URL(request.url)
    if (pathname !== '/analyze' || request.method !== 'POST') {
      return fail('not_found', 'Nie znaleziono.', 404, null)
    }
    if (!originOk) return fail('forbidden_origin', 'Niedozwolone źródło żądania.', 403, null)

    const ip = request.headers.get('cf-connecting-ip') ?? 'unknown'
    const allowedByLimiter = env.RATE_LIMITER
      ? (await env.RATE_LIMITER.limit({ key: ip })).success
      : fallbackLimit(ip)
    if (!allowedByLimiter) {
      return fail('rate_limited', 'Zbyt wiele żądań. Spróbuj ponownie za minutę.', 429, origin)
    }

    const declared = Number(request.headers.get('content-length') ?? '0')
    if (declared > MAX_BODY_BYTES) {
      return fail('too_large', 'Żądanie jest za duże.', 413, origin)
    }
    const raw = await request.text()
    if (new TextEncoder().encode(raw).length > MAX_BODY_BYTES) {
      return fail('too_large', 'Żądanie jest za duże.', 413, origin)
    }

    let payload: unknown
    try {
      payload = JSON.parse(raw)
    } catch {
      return fail('bad_request', 'Nieprawidłowy JSON.', 400, origin)
    }
    const parsed = analyzeRequestSchema.safeParse(payload)
    if (!parsed.success) return fail('bad_request', 'Nieprawidłowe żądanie.', 400, origin)

    const prompt =
      parsed.data.mode === 'analyze'
        ? buildAnalyzePrompt(parsed.data.text)
        : buildMergePrompt(parsed.data.partials)

    try {
      const result = await generateStructured(
        prompt,
        env.GEMINI_API_KEY,
        (env.GEMINI_MODELS ?? 'gemini-2.5-flash')
          .split(',')
          .map((m) => m.trim())
          .filter(Boolean),
      )
      return json({ result }, 200, origin)
    } catch (error) {
      if (!(error instanceof UpstreamError)) throw error
      if (error.status === 429) {
        return fail(
          'ai_rate_limited',
          'Limit darmowego API AI został chwilowo wyczerpany. Spróbuj ponownie za minutę.',
          429,
          origin,
        )
      }
      return fail(
        'upstream_error',
        'Usługa AI zwróciła błąd lub niepoprawną odpowiedź. Spróbuj ponownie.',
        502,
        origin,
      )
    }
  },
}
