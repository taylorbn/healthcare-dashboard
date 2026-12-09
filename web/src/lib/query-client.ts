import { QueryClient } from '@tanstack/react-query'

import { ApiError } from '@/lib/api/errors'

const MAX_RETRIES = 2

/** Retry transient failures (network, 5xx) but never client errors: a 404 or
 * 422 won't succeed on a second attempt. */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  const isClientError = error instanceof ApiError && error.status >= 400 && error.status < 500
  return !isClientError && failureCount < MAX_RETRIES
}

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: shouldRetry,
        staleTime: 30_000,
        // Clinical data is edited deliberately, not continuously; refetching
        // on every tab switch would mostly add noise. Revisit with real-time.
        refetchOnWindowFocus: false,
      },
    },
  })
}
