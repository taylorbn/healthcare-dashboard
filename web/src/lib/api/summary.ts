import { queryOptions } from '@tanstack/react-query'

import { apiClient } from './client'
import { unwrap } from './errors'
import { patientKeys } from './patients'
import type { components } from './schema'

export type PatientSummary = components['schemas']['PatientSummary']
export type SummaryNoteExcerpt = components['schemas']['SummaryNoteExcerpt']

export function summaryQueryOptions(patientId: string) {
  return queryOptions({
    queryKey: patientKeys.summary(patientId),
    queryFn: ({ signal }) =>
      unwrap(
        apiClient.GET('/patients/{patient_id}/summary', {
          params: { path: { patient_id: patientId } },
          signal,
        }),
      ),
  })
}
