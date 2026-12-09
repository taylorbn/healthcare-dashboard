import { useQuery } from '@tanstack/react-query'

import { apiClient } from './client'
import { unwrap } from './errors'

const HEALTH_POLL_MS = 30_000

export function useHealth() {
  return useQuery({
    queryKey: ['health'],
    queryFn: ({ signal }) => unwrap(apiClient.GET('/health', { signal })),
    refetchInterval: HEALTH_POLL_MS,
    // A status indicator should report an outage promptly, not after retries.
    retry: false,
  })
}
