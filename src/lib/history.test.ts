import { beforeEach, describe, expect, it } from 'vitest'
import { addToHistory, clearHistory, loadHistory, MAX_HISTORY, removeFromHistory } from './history'
import type { Analysis } from './schema'

function memoryStore() {
  const data = new Map<string, string>()
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  }
}

const sample = (name: string): Analysis => ({
  document: { fileName: name, pages: 1, language: 'pl', type: 'inne', title: null, date: null },
  summary: 'Krótkie podsumowanie dokumentu testowego.',
  keyPoints: ['a', 'b', 'c'],
  entities: { organizations: [], people: [] },
  amounts: [],
  dates: [],
  keywords: [],
})

describe('history', () => {
  let store: ReturnType<typeof memoryStore>
  beforeEach(() => {
    store = memoryStore()
  })

  it('stores newest first and caps the length', () => {
    for (let i = 0; i < MAX_HISTORY + 2; i++) {
      addToHistory(sample(`f${i}.pdf`), store, new Date(2026, 0, 1, 0, 0, i))
    }
    const list = loadHistory(store)
    expect(list).toHaveLength(MAX_HISTORY)
    expect(list[0]?.analysis.document.fileName).toBe(`f${MAX_HISTORY + 1}.pdf`)
  })

  it('removes one entry and clears all', () => {
    const first = addToHistory(sample('a.pdf'), store)[0]
    if (!first) throw new Error('entry not saved')
    addToHistory(sample('b.pdf'), store, new Date(Date.now() + 1000))
    expect(removeFromHistory(first.id, store)).toHaveLength(1)
    clearHistory(store)
    expect(loadHistory(store)).toEqual([])
  })

  it('ignores corrupted or schema-invalid storage content', () => {
    store.setItem('pdf-insight:history:v1', 'not json')
    expect(loadHistory(store)).toEqual([])
    store.setItem(
      'pdf-insight:history:v1',
      JSON.stringify([{ id: '1', savedAt: 'x', analysis: {} }]),
    )
    expect(loadHistory(store)).toEqual([])
  })
})
