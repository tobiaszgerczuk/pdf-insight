export function formatAmount(value: number, currency: string): string {
  try {
    return new Intl.NumberFormat('pl-PL', { style: 'currency', currency }).format(value)
  } catch {
    return `${value.toLocaleString('pl-PL')} ${currency}`
  }
}

export function formatDate(iso: string): string {
  const [year, month, day] = iso.split('-')
  return `${day}.${month}.${year}`
}

export function jsonFileName(pdfName: string): string {
  return `${pdfName.replace(/\.pdf$/i, '') || 'analiza'}.insight.json`
}

export function toJson(value: unknown): string {
  return JSON.stringify(value, null, 2)
}
