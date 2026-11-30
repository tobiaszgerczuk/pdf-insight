import { useCallback, useRef, useState } from 'react'
import { analyzeDocument, ApiError } from '../api/analyze'
import { addToHistory } from '../lib/history'
import { detectInjection } from '../lib/injection'
import { extractText, PdfError } from '../lib/pdf'
import type { Analysis } from '../lib/schema'
import type { HistoryEntry } from '../lib/history'

export type State =
  | { status: 'idle' }
  | { status: 'working'; message: string }
  | { status: 'error'; message: string }
  | { status: 'done'; analysis: Analysis; truncated: boolean; injection: string[] }

export function useAnalysis(onHistory: (entries: HistoryEntry[]) => void) {
  const [state, setState] = useState<State>({ status: 'idle' })
  const lastFile = useRef<File | null>(null)

  const run = useCallback(
    async (file: File) => {
      lastFile.current = file
      setState({ status: 'working', message: 'Odczytuję tekst z PDF…' })
      try {
        const { pages, text } = await extractText(file, (page, total) =>
          setState({
            status: 'working',
            message: `Odczytuję tekst z PDF (strona ${page} z ${total})…`,
          }),
        )
        const injection = detectInjection(text)
        const { analysis, truncated } = await analyzeDocument(
          { fileName: file.name, pages, text },
          (done, total) =>
            setState({
              status: 'working',
              message:
                total > 1
                  ? `Analiza AI: fragment ${done} z ${total}…`
                  : 'Analiza AI… zwykle trwa kilka–kilkanaście sekund.',
            }),
        )
        onHistory(addToHistory(analysis))
        setState({ status: 'done', analysis, truncated, injection })
      } catch (error) {
        const message =
          error instanceof PdfError || error instanceof ApiError
            ? error.message
            : 'Wystąpił nieoczekiwany błąd. Spróbuj ponownie.'
        setState({ status: 'error', message })
      }
    },
    [onHistory],
  )

  const retry = useCallback(() => {
    if (lastFile.current) void run(lastFile.current)
  }, [run])

  const show = useCallback((analysis: Analysis) => {
    setState({ status: 'done', analysis, truncated: false, injection: [] })
  }, [])

  const reset = useCallback(() => setState({ status: 'idle' }), [])

  return { state, run, retry, show, reset }
}
