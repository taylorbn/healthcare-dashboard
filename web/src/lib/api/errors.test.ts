import { describe, expect, it } from 'vitest'

import { ApiError, isNotFound, unwrap, validationIssues } from './errors'

function result<T>(status: number, body: { data?: T; error?: unknown }) {
  return Promise.resolve({ ...body, response: new Response(null, { status }) })
}

describe('unwrap', () => {
  it('returns data from a successful response', async () => {
    await expect(unwrap(result(200, { data: { id: 1 } }))).resolves.toEqual({ id: 1 })
  })

  it('throws an ApiError carrying the status and the API detail', async () => {
    const error = await unwrap(result(404, { error: { detail: 'Patient not found' } })).catch(
      (e: unknown) => e,
    )

    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 404, message: 'Patient not found' })
  })

  it('summarizes validation errors and keeps the field details on body', async () => {
    const detail = [{ loc: ['body', 'phone'], msg: 'bad', type: 'value_error' }]

    const error = await unwrap(result(422, { error: { detail } })).catch((e: unknown) => e)

    expect(error).toMatchObject({ status: 422, message: 'The request was invalid' })
    expect((error as ApiError).body).toEqual({ detail })
  })

  it('reports an unreachable server as status 0', async () => {
    const error = await unwrap(Promise.reject(new TypeError('Failed to fetch'))).catch(
      (e: unknown) => e,
    )

    expect(error).toMatchObject({ status: 0, message: 'Unable to reach the server' })
  })

  it('lets aborts through untouched, as cancellations', async () => {
    const abort = new DOMException('Aborted', 'AbortError')

    await expect(unwrap(Promise.reject(abort))).rejects.toBe(abort)
  })
})

describe('isNotFound', () => {
  it('matches only 404 ApiErrors', () => {
    expect(isNotFound(new ApiError(404, 'x'))).toBe(true)
    expect(isNotFound(new ApiError(500, 'x'))).toBe(false)
    expect(isNotFound(new Error('x'))).toBe(false)
  })
})

describe('validationIssues', () => {
  const detail = [{ loc: ['body', 'phone'], msg: 'bad', type: 'value_error' }]

  it("returns a 422's field issues", () => {
    expect(validationIssues(new ApiError(422, 'invalid', { detail }))).toEqual(detail)
  })

  it('ignores malformed entries', () => {
    const body = { detail: [...detail, { msg: 'no loc' }, 'text'] }
    expect(validationIssues(new ApiError(422, 'invalid', body))).toEqual(detail)
  })

  it('returns [] for other errors', () => {
    expect(validationIssues(new ApiError(400, 'bad', { detail }))).toEqual([])
    expect(validationIssues(new ApiError(422, 'invalid', { detail: 'text' }))).toEqual([])
    expect(validationIssues(new Error('boom'))).toEqual([])
  })
})
