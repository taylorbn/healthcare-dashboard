/** A failed API call. `status` is the HTTP status, or 0 when the server
 * couldn't be reached at all (network failure, CORS rejection). */
export class ApiError extends Error {
  readonly status: number
  readonly body: unknown

  constructor(status: number, message: string, body?: unknown, options?: ErrorOptions) {
    super(message, options)
    this.name = 'ApiError'
    this.status = status
    this.body = body
  }
}

export function isNotFound(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404
}

function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError'
}

/** FastAPI errors are `{"detail": string}`, or `{"detail": [...]}` for 422s. */
function messageFrom(body: unknown): string {
  const detail = (body as { detail?: unknown } | undefined)?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) return 'The request was invalid'
  return 'Request failed'
}

interface FetchResult<T> {
  data?: T
  error?: unknown
  response: Response
}

/**
 * Resolve an openapi-fetch call to its data, or throw an `ApiError`.
 *
 * Aborts are rethrown untouched: TanStack Query treats them as cancellations
 * (a superseded search), not failures.
 */
export async function unwrap<T>(request: Promise<FetchResult<T>>): Promise<T> {
  let result: FetchResult<T>
  try {
    result = await request
  } catch (cause) {
    if (isAbort(cause)) throw cause
    throw new ApiError(0, 'Unable to reach the server', undefined, { cause })
  }

  const { data, error, response } = result
  if (!response.ok) throw new ApiError(response.status, messageFrom(error), error)
  return data as T
}
