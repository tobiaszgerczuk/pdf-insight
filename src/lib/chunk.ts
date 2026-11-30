/**
 * Splits text into chunks of at most `maxChars`, preferring paragraph, then line, then sentence
 * boundaries so a chunk does not end in the middle of a clause.
 */
export function splitIntoChunks(text: string, maxChars: number): string[] {
  if (maxChars < 100) throw new RangeError('maxChars must be at least 100')
  const chunks: string[] = []
  let rest = text.trim()
  while (rest.length > maxChars) {
    const window = rest.slice(0, maxChars)
    const cut = findCut(window)
    chunks.push(rest.slice(0, cut).trim())
    rest = rest.slice(cut).trim()
  }
  if (rest.length > 0) chunks.push(rest)
  return chunks
}

function findCut(window: string): number {
  const minCut = Math.floor(window.length * 0.5)
  for (const separator of ['\n\n', '\n', '. ']) {
    const index = window.lastIndexOf(separator)
    if (index >= minCut) return index + separator.length
  }
  return window.length
}
