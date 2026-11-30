import { analysisSchema, type Analysis } from './schema'

const KEY = 'pdf-insight:history:v1'
export const MAX_HISTORY = 5

export interface HistoryEntry {
  id: string
  savedAt: string
  analysis: Analysis
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

function defaultStore(): Store | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

export function loadHistory(store: Store | null = defaultStore()): HistoryEntry[] {
  if (!store) return []
  try {
    const raw: unknown = JSON.parse(store.getItem(KEY) ?? '[]')
    if (!Array.isArray(raw)) return []
    const entries: HistoryEntry[] = []
    for (const item of raw as unknown[]) {
      const candidate = item as { id?: unknown; savedAt?: unknown; analysis?: unknown }
      const parsed = analysisSchema.safeParse(candidate.analysis)
      if (
        parsed.success &&
        typeof candidate.id === 'string' &&
        typeof candidate.savedAt === 'string'
      ) {
        entries.push({ id: candidate.id, savedAt: candidate.savedAt, analysis: parsed.data })
      }
    }
    return entries.slice(0, MAX_HISTORY)
  } catch {
    return []
  }
}

function persist(entries: HistoryEntry[], store: Store | null): void {
  if (!store) return
  try {
    store.setItem(KEY, JSON.stringify(entries))
  } catch {
    // Storage full or blocked: history is a convenience, so ignore.
  }
}

export function addToHistory(
  analysis: Analysis,
  store: Store | null = defaultStore(),
  now: Date = new Date(),
): HistoryEntry[] {
  const entry: HistoryEntry = { id: `${now.getTime()}`, savedAt: now.toISOString(), analysis }
  const next = [entry, ...loadHistory(store)].slice(0, MAX_HISTORY)
  persist(next, store)
  return next
}

export function removeFromHistory(
  id: string,
  store: Store | null = defaultStore(),
): HistoryEntry[] {
  const next = loadHistory(store).filter((entry) => entry.id !== id)
  persist(next, store)
  return next
}

export function clearHistory(store: Store | null = defaultStore()): void {
  store?.removeItem(KEY)
}
