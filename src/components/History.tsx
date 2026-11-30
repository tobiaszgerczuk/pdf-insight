import type { HistoryEntry } from '../lib/history'
import type { Analysis } from '../lib/schema'

interface Props {
  entries: HistoryEntry[]
  onOpen: (analysis: Analysis) => void
  onRemove: (id: string) => void
  onClear: () => void
}

export function History({ entries, onOpen, onRemove, onClear }: Props) {
  if (entries.length === 0) return null
  return (
    <section className="history" aria-labelledby="h-history">
      <div className="row">
        <h2 id="h-history">Ostatnie analizy</h2>
        <button type="button" className="btn btn--ghost" onClick={onClear}>
          Wyczyść historię
        </button>
      </div>
      <p className="muted">Zapisane tylko w tej przeglądarce (bez treści pliku PDF).</p>
      <ul className="history__list">
        {entries.map((entry) => (
          <li key={entry.id}>
            <button type="button" className="history__open" onClick={() => onOpen(entry.analysis)}>
              <strong>{entry.analysis.document.title ?? entry.analysis.document.fileName}</strong>
              <span className="muted">
                {entry.analysis.document.fileName} ·{' '}
                {new Date(entry.savedAt).toLocaleString('pl-PL', {
                  dateStyle: 'short',
                  timeStyle: 'short',
                })}
              </span>
            </button>
            <button
              type="button"
              className="btn btn--ghost"
              aria-label={`Usuń z historii: ${entry.analysis.document.fileName}`}
              onClick={() => onRemove(entry.id)}
            >
              Usuń
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
