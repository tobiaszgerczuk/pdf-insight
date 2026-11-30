import { describe, expect, it } from 'vitest'
import { analysisSchema, modelOutputSchema, sanitizeModelOutput } from './schema'

const valid = {
  document: {
    fileName: 'umowa.pdf',
    pages: 4,
    language: 'pl',
    type: 'umowa',
    title: 'Umowa serwisowa',
    date: '2026-09-01',
  },
  summary: 'Umowa określa zasady świadczenia usług serwisowych. Obowiązuje przez 12 miesięcy.',
  keyPoints: ['Okres umowy 12 mies.', 'Wynagrodzenie 12 500 PLN', 'SLA 99,5%'],
  entities: { organizations: ['Przykład sp. z o.o.'], people: [] },
  amounts: [{ value: 12500, currency: 'PLN', context: 'wynagrodzenie' }],
  dates: [{ date: '2026-10-01', context: 'termin płatności' }],
  keywords: ['serwis', 'SLA'],
}

describe('analysisSchema', () => {
  it('accepts the example from the brief', () => {
    expect(analysisSchema.safeParse(valid).success).toBe(true)
  })

  it('accepts null date and title and empty lists', () => {
    const result = analysisSchema.safeParse({
      ...valid,
      document: { ...valid.document, date: null, title: null },
      entities: { organizations: [], people: [] },
      amounts: [],
      dates: [],
      keywords: [],
    })
    expect(result.success).toBe(true)
  })

  it('allows additional fields (the brief permits adding, not removing)', () => {
    expect(analysisSchema.safeParse({ ...valid, extra: 1 }).success).toBe(true)
  })

  it.each([
    ['unknown document type', { document: { ...valid.document, type: 'pismo' } }],
    ['language longer than ISO 639-1', { document: { ...valid.document, language: 'pol' } }],
    ['non-ISO date', { document: { ...valid.document, date: '01.09.2026' } }],
    ['impossible calendar date', { document: { ...valid.document, date: '2026-02-30' } }],
    ['lowercase currency', { amounts: [{ value: 1, currency: 'pln', context: 'x' }] }],
    ['amount as string', { amounts: [{ value: '12500', currency: 'PLN', context: 'x' }] }],
    ['fewer than 3 key points', { keyPoints: ['a', 'b'] }],
    ['more than 7 key points', { keyPoints: Array.from({ length: 8 }, (_, i) => `p${i}`) }],
    ['empty summary', { summary: '' }],
    ['date in dates list not ISO', { dates: [{ date: '1 października', context: 'x' }] }],
  ])('rejects %s', (_name, patch) => {
    expect(analysisSchema.safeParse({ ...valid, ...patch }).success).toBe(false)
  })

  it('rejects a missing required section', () => {
    const withoutKeywords: Record<string, unknown> = { ...valid }
    delete withoutKeywords['keywords']
    expect(analysisSchema.safeParse(withoutKeywords).success).toBe(false)
  })
})

describe('modelOutputSchema', () => {
  it('does not require fileName and pages from the model', () => {
    const document: Record<string, unknown> = { ...valid.document }
    delete document['fileName']
    delete document['pages']
    expect(modelOutputSchema.safeParse({ ...valid, document }).success).toBe(true)
  })
})

describe('sanitizeModelOutput', () => {
  it('drops list items that are not valid amounts or dates', () => {
    const cleaned = sanitizeModelOutput({
      ...valid,
      amounts: [
        { value: 12500, currency: 'PLN', context: 'ok' },
        { value: 99.5, currency: '%', context: 'dostępność' },
        { value: 8, currency: 'h', context: 'czas' },
      ],
      dates: [
        { date: '2026-10-01', context: 'ok' },
        { date: 'wrzesień', context: 'zła' },
      ],
    }) as { amounts: unknown[]; dates: unknown[] }
    expect(cleaned.amounts).toHaveLength(1)
    expect(cleaned.dates).toHaveLength(1)
  })

  it('trims keyPoints to 7 but never repairs a missing section', () => {
    const many = Array.from({ length: 9 }, (_, i) => `p${i}`)
    const cleaned = sanitizeModelOutput({ ...valid, keyPoints: many }) as { keyPoints: string[] }
    expect(cleaned.keyPoints).toHaveLength(7)
    expect(modelOutputSchema.safeParse(sanitizeModelOutput({ summary: 'x' })).success).toBe(false)
  })

  it('caps amounts and dates at 25 items', () => {
    const amounts = Array.from({ length: 40 }, (_, i) => ({
      value: i,
      currency: 'PLN',
      context: 'x',
    }))
    const cleaned = sanitizeModelOutput({ ...valid, amounts }) as { amounts: unknown[] }
    expect(cleaned.amounts).toHaveLength(25)
  })

  it('passes non-objects through untouched', () => {
    expect(sanitizeModelOutput(null)).toBeNull()
    expect(sanitizeModelOutput([1])).toEqual([1])
  })
})
