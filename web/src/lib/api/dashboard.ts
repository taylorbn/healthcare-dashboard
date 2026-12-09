import { queryOptions } from '@tanstack/react-query'

import { apiClient } from './client'
import { unwrap } from './errors'
import type { components } from './schema'

export type DashboardSummary = components['schemas']['DashboardSummary']

export const dashboardKeys = {
  all: ['dashboard'] as const,
  summary: () => [...dashboardKeys.all, 'summary'] as const,
}

export function dashboardSummaryQueryOptions() {
  return queryOptions({
    queryKey: dashboardKeys.summary(),
    queryFn: ({ signal }) => unwrap(apiClient.GET('/dashboard/summary', { signal })),
  })
}
