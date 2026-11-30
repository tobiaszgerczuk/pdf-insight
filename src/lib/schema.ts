import { z } from 'zod'

export const DOCUMENT_TYPES = ['faktura', 'umowa', 'oferta', 'raport', 'inne'] as const

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Data musi mieć format RRRR-MM-DD')
  .refine((value) => {
    const parsed = new Date(`${value}T00:00:00Z`)
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
  }, 'Nieprawidłowa data kalendarzowa')

const documentSchema = z.object({
  fileName: z.string().min(1),
  pages: z.number().int().positive(),
  language: z.string().regex(/^[a-z]{2}$/, 'Kod języka ISO 639-1'),
  type: z.enum(DOCUMENT_TYPES),
  title: z.string().min(1).nullable(),
  date: isoDate.nullable(),
})

export const amountSchema = z.object({
  value: z.number().finite(),
  currency: z.string().regex(/^[A-Z]{3}$/, 'Kod waluty ISO 4217'),
  context: z.string().min(1),
})

export const dateEntrySchema = z.object({ date: isoDate, context: z.string().min(1) })

const resultFields = {
  summary: z.string().min(20).max(1500),
  keyPoints: z.array(z.string().min(1)).min(3).max(7),
  entities: z.object({
    organizations: z.array(z.string().min(1)),
    people: z.array(z.string().min(1)),
  }),
  amounts: z.array(amountSchema),
  dates: z.array(dateEntrySchema),
  keywords: z.array(z.string().min(1)),
}

/** Full result, as shown in the UI and exported to .json. */
export const analysisSchema = z.object({ document: documentSchema, ...resultFields })

/** What the model returns. fileName and pages are known to the client, so the model never sets them. */
export const modelOutputSchema = z.object({
  document: documentSchema.omit({ fileName: true, pages: true }),
  ...resultFields,
})

export type Analysis = z.infer<typeof analysisSchema>
export type ModelOutput = z.infer<typeof modelOutputSchema>

const MAX_LIST_ITEMS = 25

/**
 * Removes single list items that break the schema (e.g. a percentage put into amounts) and trims
 * keyPoints, so one bad item does not discard an otherwise correct answer. Nothing is repaired or
 * guessed: invalid items are dropped. Everything else is still validated strictly afterwards.
 */
export function sanitizeModelOutput(raw: unknown): unknown {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return raw
  const output: Record<string, unknown> = { ...raw }
  if (Array.isArray(output['amounts'])) {
    output['amounts'] = output['amounts']
      .filter((item) => amountSchema.safeParse(item).success)
      .slice(0, MAX_LIST_ITEMS)
  }
  if (Array.isArray(output['dates'])) {
    output['dates'] = output['dates']
      .filter((item) => dateEntrySchema.safeParse(item).success)
      .slice(0, MAX_LIST_ITEMS)
  }
  if (Array.isArray(output['keyPoints']) && output['keyPoints'].length > 7) {
    output['keyPoints'] = output['keyPoints'].slice(0, 7)
  }
  return output
}
