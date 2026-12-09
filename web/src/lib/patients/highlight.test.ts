import { describe, expect, it } from 'vitest'

import { highlightPrefix } from './highlight'

describe('highlightPrefix', () => {
  it('marks a matching prefix, case-insensitively', () => {
    expect(highlightPrefix('Stella', ['st'])).toEqual([
      { text: 'St', match: true },
      { text: 'ella', match: false },
    ])
  })

  it('does not mark a match in the middle, like the API', () => {
    expect(highlightPrefix('Christopher', ['st'])).toEqual([{ text: 'Christopher', match: false }])
  })

  it('uses the longest matching word', () => {
    expect(highlightPrefix('Smith', ['s', 'smi'])[0]).toEqual({ text: 'Smi', match: true })
  })

  it('marks the whole name when fully matched', () => {
    expect(highlightPrefix('Ann', ['ann'])).toEqual([{ text: 'Ann', match: true }])
  })

  it('treats regex characters literally', () => {
    expect(highlightPrefix('(Ann)', ['(a'])[0]).toEqual({ text: '(A', match: true })
    expect(highlightPrefix('Ann', ['.*'])).toEqual([{ text: 'Ann', match: false }])
  })
})
