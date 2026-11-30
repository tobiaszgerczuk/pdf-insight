import { describe, expect, it } from 'vitest'
import { splitIntoChunks } from './chunk'

describe('splitIntoChunks', () => {
  it('returns one chunk for short text', () => {
    expect(splitIntoChunks('Krótki tekst.', 1000)).toEqual(['Krótki tekst.'])
  })

  it('returns no chunks for empty text', () => {
    expect(splitIntoChunks('   ', 1000)).toEqual([])
  })

  it('never exceeds maxChars and loses no words', () => {
    const text = Array.from({ length: 200 }, (_, i) => `Zdanie numer ${i}.`).join(' ')
    const chunks = splitIntoChunks(text, 300)
    expect(chunks.length).toBeGreaterThan(1)
    for (const chunk of chunks) expect(chunk.length).toBeLessThanOrEqual(300)
    expect(chunks.join(' ').split(/\s+/)).toEqual(text.split(/\s+/))
  })

  it('prefers paragraph boundaries', () => {
    const paragraph = 'a'.repeat(60)
    const chunks = splitIntoChunks(`${paragraph}\n\n${paragraph}\n\n${paragraph}`, 150)
    expect(chunks).toEqual([`${paragraph}\n\n${paragraph}`, paragraph])
  })

  it('hard-cuts text without any separator', () => {
    const chunks = splitIntoChunks('x'.repeat(250), 100)
    expect(chunks.map((c) => c.length)).toEqual([100, 100, 50])
  })
})
