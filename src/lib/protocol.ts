import { z } from 'zod'
import { modelOutputSchema } from './schema'

/** Contract between the frontend and the Cloudflare Worker. Shared so both sides validate the same shape. */
export const MAX_CHUNK_CHARS = 30_000
export const MAX_TOTAL_CHARS = 240_000
export const MAX_PARTIALS = 8

export const analyzeRequestSchema = z.discriminatedUnion('mode', [
  z.object({
    mode: z.literal('analyze'),
    text: z
      .string()
      .min(1)
      .max(MAX_CHUNK_CHARS + 1_000),
  }),
  z.object({
    mode: z.literal('merge'),
    partials: z.array(modelOutputSchema).min(2).max(MAX_PARTIALS),
  }),
])

export type AnalyzeRequest = z.infer<typeof analyzeRequestSchema>

export const errorBodySchema = z.object({
  error: z.object({ code: z.string(), message: z.string() }),
})
