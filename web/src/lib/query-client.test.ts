import { describe, expect, it } from 'vitest'

import { ApiError } from '@/lib/api/errors'

import { shouldRetry } from './query-client'

describe('shouldRetry', () => {
  it.each([400, 404, 422])('never retries client errors (%i)', (status) => {
    expect(shouldRetry(0, new ApiError(status, 'x'))).toBe(false)
  })

  it.each([
    ['server error', new ApiError(503, 'x')],
    ['unreachable server', new ApiError(0, 'x')],
    ['unexpected error', new Error('x')],
  ])('retries a %s, up to twice', (_, error) => {
    expect(shouldRetry(0, error)).toBe(true)
    expect(shouldRetry(1, error)).toBe(true)
    expect(shouldRetry(2, error)).toBe(false)
  })
})
