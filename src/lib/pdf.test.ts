import { describe, expect, it } from 'vitest'
import { joinItems, validateFile } from './pdf'

const item = (str: string, x: number, y = 100, width = str.length * 5) => ({
  str,
  hasEOL: false,
  width,
  height: 10,
  transform: [10, 0, 0, 10, x, y],
})

describe('joinItems', () => {
  it('keeps a word together when the font splits it at diacritics', () => {
    const items = [item('wy', 0), item('łą', 10), item('cznie', 20), item('do', 50)]
    expect(joinItems(items)).toBe('wyłącznie do')
  })

  it('starts a new line when the baseline changes', () => {
    expect(joinItems([item('a', 0, 100), item('b', 0, 80)])).toBe('a\nb')
  })

  it('ignores marked-content items without text', () => {
    expect(joinItems([{ type: 'beginMarkedContent' }, item('x', 0)])).toBe('x')
  })
})

describe('validateFile', () => {
  it('accepts a PDF', () => {
    expect(() =>
      validateFile(new File(['%PDF-1.7'], 'a.pdf', { type: 'application/pdf' })),
    ).not.toThrow()
  })
  it('rejects other types', () => {
    expect(() => validateFile(new File(['x'], 'a.txt', { type: 'text/plain' }))).toThrow(/PDF/)
  })
  it('rejects files over 10 MB', () => {
    const big = new File([new Uint8Array(10 * 1024 * 1024 + 1)], 'a.pdf', {
      type: 'application/pdf',
    })
    expect(() => validateFile(big)).toThrow(/10 MB/)
  })
  it('rejects empty files', () => {
    expect(() => validateFile(new File([], 'a.pdf', { type: 'application/pdf' }))).toThrow(/pusty/)
  })
})
