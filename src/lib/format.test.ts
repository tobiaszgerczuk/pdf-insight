import { describe, expect, it } from 'vitest'
import { formatDate, jsonFileName } from './format'

describe('format', () => {
  it('turns ISO dates into dd.mm.yyyy', () => {
    expect(formatDate('2026-03-12')).toBe('12.03.2026')
  })
  it('derives the JSON file name from the PDF name', () => {
    expect(jsonFileName('Umowa 14.PDF')).toBe('Umowa 14.insight.json')
    expect(jsonFileName('.pdf')).toBe('analiza.insight.json')
  })
})
