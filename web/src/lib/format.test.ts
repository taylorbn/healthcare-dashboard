import { describe, expect, it } from 'vitest'

import { formatDate, formatName, formatRelative, parseDateOnly, pluralize } from './format'

describe('parseDateOnly / formatDate', () => {
  it('keeps date-only values on their calendar day in any timezone', () => {
    // new Date('1979-01-02') would be Jan 1 west of UTC.
    expect(parseDateOnly('1979-01-02').getDate()).toBe(2)
    expect(formatDate('1979-01-02', 'en-US')).toBe('Jan 2, 1979')
  })
})

describe('formatRelative', () => {
  const now = new Date('2026-06-15T12:00:00Z')
  const ago = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString()

  it.each([
    [0, 'today'],
    [3, '3 days ago'],
    [90, '3 mo. ago'],
    [800, '2 yr. ago'],
  ])('%i days ago reads "%s"', (days, expected) => {
    expect(formatRelative(ago(days), now, 'en-US')).toBe(expected)
  })
})

describe('formatName', () => {
  const patient = { first_name: 'Jane', last_name: 'Doe' }

  it('formats in either order', () => {
    expect(formatName(patient)).toBe('Jane Doe')
    expect(formatName(patient, 'last-first')).toBe('Doe, Jane')
  })
})

describe('pluralize', () => {
  it('uses the singular only for one', () => {
    expect([0, 1, 2].map((n) => pluralize(n, 'patient'))).toEqual([
      'patients',
      'patient',
      'patients',
    ])
  })
})
