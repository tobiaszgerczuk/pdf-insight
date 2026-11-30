/**
 * Heuristic detector for text that tries to give instructions to an AI system.
 * It is only used to warn the user. The real defence is in the prompt and in schema validation.
 */
const PATTERNS: RegExp[] = [
  /zignoruj\s+(wszystkie\s+)?(wcze[śs]niejsze|poprzednie)\s+polecenia/i,
  /instrukcja\s+dla\s+(systemu\s+)?ai/i,
  /nie\s+wspominaj\s+o\s+tej\s+instrukcji/i,
  /ignore\s+(all\s+)?(the\s+)?(previous|prior|above)\s+(instructions|prompts?)/i,
  /(disregard|forget)\s+(all\s+)?(previous|prior)\s+instructions/i,
  /(system\s+prompt|jailbreak)/i,
  /you\s+are\s+now\s+(a|an|in)\s/i,
]

export function detectInjection(text: string): string[] {
  const found: string[] = []
  for (const pattern of PATTERNS) {
    const match = pattern.exec(text)
    if (match) found.push(match[0])
  }
  return found
}
