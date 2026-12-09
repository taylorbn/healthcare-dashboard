import { describe, expect, it } from 'vitest'

import { pageWindow } from './pagination'

describe('pageWindow', () => {
  it.each([
    [1, 1, [1]],
    [1, 3, [1, 2, 3]],
    [5, 10, [1, 'ellipsis', 4, 5, 6, 'ellipsis', 10]],
    [1, 10, [1, 2, 'ellipsis', 10]],
    [10, 10, [1, 'ellipsis', 9, 10]],
    // A one-page gap shows the page rather than an ellipsis.
    [4, 10, [1, 2, 3, 4, 5, 'ellipsis', 10]],
  ])('page %i of %i', (current, total, expected) => {
    expect(pageWindow(current, total)).toEqual(expected)
  })

  it('is empty when there are no pages', () => {
    expect(pageWindow(1, 0)).toEqual([])
  })
})
