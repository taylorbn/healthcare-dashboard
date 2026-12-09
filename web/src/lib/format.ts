const DAY_MS = 24 * 60 * 60 * 1000

/**
 * Parse a date-only string ("1979-01-02") as a *local* calendar date.
 * `new Date("1979-01-02")` is midnight UTC, which displays as Jan 1 in any
 * timezone west of UTC.
 */
export function parseDateOnly(value: string): Date {
  const [year, month, day] = value.split('-').map(Number)
  return new Date(year, month - 1, day)
}

/** "Mar 4, 2026" from an ISO datetime or a date-only string. */
export function formatDate(value: string, locale?: string): string {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? parseDateOnly(value) : new Date(value)
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(date)
}

/** "Mar 4, 2026, 9:15 AM" in the viewer's timezone. */
export function formatDateTime(value: string, locale?: string): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(value),
  )
}

/** Coarse relative time for past dates: "today", "3 days ago", "9 mo. ago", "2 yr. ago". */
export function formatRelative(value: string, now: Date = new Date(), locale?: string): string {
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto', style: 'short' })
  const days = Math.round((new Date(value).getTime() - now.getTime()) / DAY_MS)
  const abs = Math.abs(days)
  if (abs < 30) return rtf.format(days, 'day')
  if (abs < 365) return rtf.format(Math.round(days / 30), 'month')
  return rtf.format(Math.round(days / 365), 'year')
}

/** "Doe, Jane" or "Jane Doe". */
export function formatName(
  patient: { first_name: string; last_name: string },
  order: 'last-first' | 'first-last' = 'first-last',
): string {
  return order === 'last-first'
    ? `${patient.last_name}, ${patient.first_name}`
    : `${patient.first_name} ${patient.last_name}`
}

export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return count === 1 ? singular : plural
}
