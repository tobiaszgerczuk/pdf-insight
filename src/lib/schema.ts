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

const resultFields = {
  summary: z.string().min(20).max(1500),
  keyPoints: z.array(z.string().min(1)).min(3).max(7),
  entities: z.object({
    organizations: z.array(z.string().min(1)),
    people: z.array(z.string().min(1)),
  }),
  amounts: z.array(
    z.object({
      value: z.number().finite(),
      currency: z.string().regex(/^[A-Z]{3}$/, 'Kod waluty ISO 4217'),
      context: z.string().min(1),
    }),
  ),
  dates: z.array(z.object({ date: isoDate, context: z.string().min(1) })),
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
