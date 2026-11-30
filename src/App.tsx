import { useCallback, useState } from 'react'
import { Dropzone } from './components/Dropzone'
import { History } from './components/History'
import { ResultView } from './components/ResultView'
import { useAnalysis } from './hooks/useAnalysis'
import { clearHistory, loadHistory, removeFromHistory, type HistoryEntry } from './lib/history'

export default function App() {
  const [history, setHistory] = useState<HistoryEntry[]>(() => loadHistory())
  const onHistory = useCallback((entries: HistoryEntry[]) => setHistory(entries), [])
  const { state, run, retry, show, reset } = useAnalysis(onHistory)
  const busy = state.status === 'working'

  return (
    <div className="page">
      <header className="site-header">
        <h1>PDF Insight</h1>
        <p>Wgraj PDF, a dostaniesz krótkie podsumowanie i uporządkowane dane w formacie JSON.</p>
      </header>

      <main>
        <Dropzone disabled={busy} onFile={(file) => void run(file)} />
        <p className="privacy">
          Treść pliku jest wysyłana do zewnętrznego API AI (Google Gemini) w celu analizy. Nie
          wgrywaj dokumentów, których nie wolno przekazywać dalej.
        </p>

        <div aria-live="polite">
          {busy && (
            <p className="status" role="status">
              <span className="spinner" aria-hidden="true" /> {state.message}
            </p>
          )}
          {state.status === 'error' && (
            <div className="notice notice--error" role="alert">
              <p>{state.message}</p>
              <button type="button" className="btn" onClick={retry}>
                Spróbuj ponownie
              </button>
            </div>
          )}
          {state.status === 'idle' && (
            <p className="empty">Nie wybrano jeszcze żadnego pliku. Wyniki pojawią się tutaj.</p>
          )}
        </div>

        {state.status === 'done' && (
          <>
            <ResultView
              analysis={state.analysis}
              truncated={state.truncated}
              injection={state.injection}
            />
            <button type="button" className="btn" onClick={reset}>
              Wyczyść wynik
            </button>
          </>
        )}

        <History
          entries={history}
          onOpen={show}
          onRemove={(id) => setHistory(removeFromHistory(id))}
          onClear={() => {
            clearHistory()
            setHistory([])
          }}
        />
      </main>
    </div>
  )
}
