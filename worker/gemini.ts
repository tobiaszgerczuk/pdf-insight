import { modelOutputSchema, type ModelOutput } from '../src/lib/schema'
import { SYSTEM_INSTRUCTION } from './prompt'

export class UpstreamError extends Error {}

interface GeminiResponse {
  candidates?: { content?: { parts?: { text?: string }[] } }[]
}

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
          thinkingConfig: { thinkingBudget: 0 },
        },
      }),
      signal: AbortSignal.timeout(50_000),
    },
  )
  if (!response.ok) throw new UpstreamError(`Gemini HTTP ${response.status}`)
  const data = (await response.json()) as GeminiResponse
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text
  if (!text) throw new UpstreamError('Empty model response')
  return JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, ''))
}

/** Calls the model, validates the answer and retries once when it is not valid JSON for the schema. */
export async function generateStructured(
  prompt: string,
  apiKey: string,
  model: string,
): Promise<ModelOutput> {
  let lastError: unknown
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const raw = await callGemini(prompt, apiKey, model)
      const parsed = modelOutputSchema.safeParse(raw)
      if (parsed.success) return parsed.data
      lastError = parsed.error
    } catch (error) {
      if (error instanceof UpstreamError) throw error
      lastError = error // malformed JSON, timeout: worth one more try
    }
  }
  throw new UpstreamError(`Invalid model output: ${String(lastError)}`)
}
