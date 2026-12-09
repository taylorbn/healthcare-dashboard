import { describe, expect, it } from 'vitest'

import { PATIENT_LIST_DEFAULTS, patientListSearchSchema, searchTokens } from './search-params'

const parse = (input: Record<string, unknown>) => patientListSearchSchema.parse(input)

describe('patientListSearchSchema', () => {
  it('fills in defaults', () => {
    expect(parse({})).toEqual(PATIENT_LIST_DEFAULTS)
  })

  it('keeps valid values', () => {
    const search = {
      page: 3,
      page_size: 25,
      q: 'smith',
      status: 'inactive',
      sort: 'age',
      order: 'desc',
    }
    expect(parse(search)).toEqual(search)
  })

  it.each([
    ['page', 0],
    ['page', 'abc'],
    ['page_size', 100],
    ['sort', 'mrn'],
    ['order', 'up'],
  ])('falls back to the default for invalid %s', (key, value) => {
    expect(parse({ [key]: value })).toEqual(PATIENT_LIST_DEFAULTS)
  })

  it('drops an invalid status or overlong search', () => {
    expect(parse({ status: 'deceased', q: 'x'.repeat(101) })).toEqual(PATIENT_LIST_DEFAULTS)
  })
})

describe('searchTokens', () => {
  it('splits, lowercases and drops blanks like the API', () => {
    expect(searchTokens('  Jo   SM ')).toEqual(['jo', 'sm'])
    expect(searchTokens(undefined)).toEqual([])
  })
})
