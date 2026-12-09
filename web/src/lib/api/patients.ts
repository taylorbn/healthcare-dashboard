import { keepPreviousData, queryOptions } from '@tanstack/react-query'

import { apiClient } from './client'
import { unwrap } from './errors'
import type { components, paths } from './schema'

export type PatientListParams = NonNullable<paths['/patients']['get']['parameters']['query']>
export type PatientListItem = components['schemas']['PatientListItem']
export type PatientDetail = components['schemas']['PatientDetail']
export type PatientStatus = components['schemas']['PatientStatus']
export type PatientWrite = components['schemas']['PatientWrite']
export type BloodType = components['schemas']['BloodType']
export type USState = components['schemas']['USState']
export type PatientSort = components['schemas']['PatientSort']
export type SortOrder = components['schemas']['SortOrder']

/** Hierarchical keys, so mutations can invalidate e.g. every list at once
 * (`patientKeys.lists()`) without touching cached details. */
export const patientKeys = {
  all: ['patients'] as const,
  lists: () => [...patientKeys.all, 'list'] as const,
  list: (params: PatientListParams) => [...patientKeys.lists(), params] as const,
  details: () => [...patientKeys.all, 'detail'] as const,
  detail: (id: string) => [...patientKeys.details(), id] as const,
  // Nested under the patient's detail key, so one invalidation of a patient
  // reaches its notes, appointments and summary too.
  notes: (id: string) => [...patientKeys.detail(id), 'notes'] as const,
  appointments: (id: string) => [...patientKeys.detail(id), 'appointments'] as const,
  summary: (id: string) => [...patientKeys.detail(id), 'summary'] as const,
}

export function patientListQueryOptions(params: PatientListParams) {
  return queryOptions({
    queryKey: patientKeys.list(params),
    // `signal` aborts the request when its key is superseded (e.g. the search
    // changed), rather than letting a stale response race the new one.
    queryFn: ({ signal }) =>
      unwrap(apiClient.GET('/patients', { params: { query: params }, signal })),
    // Keep showing the previous page/search while the next one loads.
    placeholderData: keepPreviousData,
  })
}

export function patientQueryOptions(id: string) {
  return queryOptions({
    queryKey: patientKeys.detail(id),
    queryFn: ({ signal }) =>
      unwrap(
        apiClient.GET('/patients/{patient_id}', { params: { path: { patient_id: id } }, signal }),
      ),
  })
}
