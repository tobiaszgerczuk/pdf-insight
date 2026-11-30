import { modelOutputSchema, sanitizeModelOutput, type ModelOutput } from '../src/lib/schema'
import { SYSTEM_INSTRUCTION } from './prompt'

export class UpstreamError extends Error {
  readonly status: number | undefined
  constructor(message: string, status?: number) {
    super(message)
    this.status = status
  }
}

interface GeminiResponse {
  candidates?: { content?: { parts?: { text?: string }[] } }[]
}

/** Gemini 2.5 takes a thinking budget, Gemini 3.x takes a thinking level. Extraction needs little reasoning. */
export function thinkingConfigFor(model: string): Record<string, unknown> {
  return model.startsWith('gemini-2.5') ? { thinkingBudget: 0 } : { thinkingLevel: 'minimal' }
}

/** Errors that are quick and model-specific, so trying the next model makes sense. */
const FALLBACK_STATUSES = new Set([404, 429, 503])

async function callGemini(prompt: string, apiKey: string, model: string): Promise<unknown> {
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0,
          responseMimeType: 'application/json',
          maxOutputTokens: 8192,
          // Extraction does not need long reasoning; it keeps the answer well under 30 s.
          thinkingConfig: thinkingConfigFor(model),
        },
      }),
      signal: AbortSignal.timeout(40_000),
    },
  )
  if (!response.ok) {
    console.error('gemini http status', response.status)
    throw new UpstreamError(`Gemini HTTP ${response.status}`, response.status)
  }
  const data = (await response.json()) as GeminiResponse
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text
  if (!text) throw new UpstreamError('Empty model response')
  return JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, ''))
}

/** Calls the model, validates the answer and retries once when it is not valid JSON for the schema. */
async function generateWithModel(
  prompt: string,
  apiKey: string,
  model: string,
): Promise<ModelOutput> {
  let lastError: unknown
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const raw = await callGemini(prompt, apiKey, model)
      const parsed = modelOutputSchema.safeParse(sanitizeModelOutput(raw))
      if (parsed.success) return parsed.data
      lastError = parsed.error
      // Log only the validation paths and messages, never the document text or the key.
      console.error(
        'model output rejected',
        attempt,
        parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).slice(0, 5),
      )
    } catch (error) {
      if (error instanceof UpstreamError) throw error
      // A timeout must not be retried: the client would wait twice as long. Bad JSON is worth one retry.
      if (error instanceof DOMException && error.name === 'TimeoutError') {
        throw new UpstreamError('Gemini timeout', 504)
      }
      lastError = error
      console.error('model call failed', attempt, error instanceof Error ? error.name : 'unknown')
    }
  }
  throw new UpstreamError(`Invalid model output: ${String(lastError)}`)
}

/** Tries the models in order. Each model has its own free daily quota, so a 429 moves on to the next one. */
export async function generateStructured(
  prompt: string,
  apiKey: string,
  models: string[],
): Promise<ModelOutput> {
  let lastError: UpstreamError = new UpstreamError('No model configured')
  for (const model of models) {
    try {
      return await generateWithModel(prompt, apiKey, model)
    } catch (error) {
      if (!(error instanceof UpstreamError)) throw error
      lastError = error
      if (error.status === undefined || !FALLBACK_STATUSES.has(error.status)) throw error
    }
  }
  throw lastError
}
