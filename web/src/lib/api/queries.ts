import { useQuery } from '@tanstack/react-query'

import { apiClient } from './client'
import { unwrap } from './errors'

export function useHealth() {
  return useQuery({
    queryKey: ['health'],
    queryFn: ({ signal }) => unwrap(apiClient.GET('/health', { signal })),
  })
}
