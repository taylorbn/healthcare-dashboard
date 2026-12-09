export type PageItem = number | 'ellipsis'

/**
 * Page numbers to show: first, last, and the current page ±1, with
 * ellipses for gaps. A gap of exactly one page shows that page instead
 * (an ellipsis would hide nothing). E.g. page 5 of 10 → 1 … 4 5 6 … 10.
 */
export function pageWindow(current: number, total: number): PageItem[] {
  if (total <= 0) return []
  const pages = new Set([1, total, current - 1, current, current + 1])
  const sorted = [...pages].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b)

  const items: PageItem[] = []
  sorted.forEach((page, index) => {
    const previous = sorted[index - 1]
    if (previous !== undefined && page - previous === 2) items.push(previous + 1)
    else if (previous !== undefined && page - previous > 2) items.push('ellipsis')
    items.push(page)
  })
  return items
}
