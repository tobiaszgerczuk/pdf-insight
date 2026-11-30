import { splitIntoChunks } from '../lib/chunk'
import {
  analyzeRequestSchema,
  errorBodySchema,
  MAX_CHUNK_CHARS,
  MAX_TOTAL_CHARS,
  type AnalyzeRequest,
} from '../lib/protocol'
import { analysisSchema, modelOutputSchema, type Analysis, type ModelOutput } from '../lib/schema'

export class ApiError extends Error {}

const API_URL = import.meta.env.VITE_API_URL

export interface AnalyzeInput {
  fileName: string
  pages: number
  text: string
}

export interface AnalyzeOutcome {
  analysis: Analysis
  /** True when the text was longer than the limit and only the beginning was analysed. */
  truncated: boolean
}

async function post(request: AnalyzeRequest, signal?: AbortSignal): Promise<ModelOutput> {
  if (!API_URL) throw new ApiError('Brak konfiguracji adresu API (VITE_API_URL).')
  analyzeRequestSchema.parse(request)

  let response: Response
  try {
    response = await fetch(`${API_URL.replace(/\/$/, '')}/analyze`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(request),
      ...(signal ? { signal } : {}),
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error
    throw new ApiError('Nie udało się połączyć z serwerem. Sprawdź połączenie z internetem.')
  }

  const body: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const parsedError = errorBodySchema.safeParse(body)
    throw new ApiError(
      parsedError.success
        ? parsedError.data.error.message
        : `Serwer zwrócił błąd (HTTP ${response.status}).`,
    )
  }
  const parsed = modelOutputSchema.safeParse((body as { result?: unknown } | null)?.result)
  if (!parsed.success) throw new ApiError('Odpowiedź AI ma niepoprawny format. Spróbuj ponownie.')
  return parsed.data
}

export async function analyzeDocument(
  input: AnalyzeInput,
  onProgress?: (done: number, total: number) => void,
  signal?: AbortSignal,
): Promise<AnalyzeOutcome> {
  const truncated = input.text.length > MAX_TOTAL_CHARS
  const chunks = splitIntoChunks(input.text.slice(0, MAX_TOTAL_CHARS), MAX_CHUNK_CHARS)

  const partials: ModelOutput[] = []
  for (const [index, chunk] of chunks.entries()) {
    onProgress?.(index + 1, chunks.length)
    partials.push(await post({ mode: 'analyze', text: chunk }, signal))
  }

  let merged = partials[0]
  if (partials.length > 1) {
    onProgress?.(chunks.length, chunks.length)
    merged = await post({ mode: 'merge', partials }, signal)
  }
  if (!merged) throw new ApiError('Dokument nie zawiera tekstu do analizy.')

  // Validate the final object (including the fields set by the client) before it is shown.
  const analysis = analysisSchema.safeParse({
    ...merged,
    document: { ...merged.document, fileName: input.fileName, pages: input.pages },
  })
  if (!analysis.success) throw new ApiError('Odpowiedź AI ma niepoprawny format. Spróbuj ponownie.')
  return { analysis: analysis.data, truncated }
}
