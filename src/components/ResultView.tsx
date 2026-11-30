import { useState } from 'react'
import { downloadText } from '../lib/download'
import { formatAmount, formatDate, jsonFileName, toJson } from '../lib/format'
import type { Analysis } from '../lib/schema'

interface Props {
  analysis: Analysis
  truncated: boolean
  injection: string[]
}

function Chips({ items }: { items: string[] }) {
  if (items.length === 0) return <p className="muted">Brak danych.</p>
  return (
    <ul className="chips">
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  )
}

export function ResultView({ analysis, truncated, injection }: Props) {
  const [copied, setCopied] = useState(false)
  const json = toJson(analysis)
  const { document: doc } = analysis

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(json)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  return (
    <article className="result" aria-labelledby="result-title">
      {injection.length > 0 && (
        <p className="notice notice--warn" role="status">
          W dokumencie znaleziono fragment przypominający polecenie dla systemu AI („{injection[0]}
          ”). Potraktowano go jako zwykłą treść i zignorowano. Sprawdź podsumowanie.
        </p>
      )}
      {truncated && (
        <p className="notice notice--warn" role="status">
          Dokument jest bardzo długi, więc przeanalizowano tylko jego początek.
        </p>
      )}

      <header className="result__header">
        <h2 id="result-title">{doc.title ?? doc.fileName}</h2>
        <ul className="meta">
          <li>Typ: {doc.type}</li>
          <li>Język: {doc.language}</li>
          <li>Strony: {doc.pages}</li>
          {doc.date && <li>Data: {formatDate(doc.date)}</li>}
        </ul>
      </header>

      <section aria-labelledby="h-summary">
        <h3 id="h-summary">Podsumowanie</h3>
        <p>{analysis.summary}</p>
      </section>

      <section aria-labelledby="h-points">
        <h3 id="h-points">Najważniejsze punkty</h3>
        <ul className="list">
          {analysis.keyPoints.map((point) => (
            <li key={point}>{point}</li>
          ))}
        </ul>
      </section>

      <div className="grid">
        <section aria-labelledby="h-orgs">
          <h3 id="h-orgs">Organizacje</h3>
          <Chips items={analysis.entities.organizations} />
        </section>
        <section aria-labelledby="h-people">
          <h3 id="h-people">Osoby</h3>
          <Chips items={analysis.entities.people} />
        </section>
      </div>

      <section aria-labelledby="h-amounts">
        <h3 id="h-amounts">Kwoty</h3>
        {analysis.amounts.length === 0 ? (
          <p className="muted">Brak danych.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">Kwota</th>
                  <th scope="col">Czego dotyczy</th>
                </tr>
              </thead>
              <tbody>
                {analysis.amounts.map((amount, index) => (
                  <tr key={`${amount.context}-${amount.value}-${index}`}>
                    <td className="nowrap">{formatAmount(amount.value, amount.currency)}</td>
                    <td>{amount.context}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section aria-labelledby="h-dates">
        <h3 id="h-dates">Daty</h3>
        {analysis.dates.length === 0 ? (
          <p className="muted">Brak danych.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">Data</th>
                  <th scope="col">Czego dotyczy</th>
                </tr>
              </thead>
              <tbody>
                {analysis.dates.map((entry, index) => (
                  <tr key={`${entry.date}-${entry.context}-${index}`}>
                    <td className="nowrap">{formatDate(entry.date)}</td>
                    <td>{entry.context}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section aria-labelledby="h-keywords">
        <h3 id="h-keywords">Słowa kluczowe</h3>
        <Chips items={analysis.keywords} />
      </section>

      <section aria-labelledby="h-json">
        <div className="row">
          <h3 id="h-json">Dane JSON</h3>
          <div className="row__actions">
            <button type="button" className="btn" onClick={() => void copy()}>
              {copied ? 'Skopiowano' : 'Kopiuj'}
            </button>
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => downloadText(jsonFileName(doc.fileName), json)}
            >
              Pobierz .json
            </button>
          </div>
        </div>
        <pre className="json" tabIndex={0} aria-label="Podgląd JSON">
          <code>{json}</code>
        </pre>
      </section>
    </article>
  )
}
