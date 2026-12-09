import { keepPreviousData, queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'

import { apiClient } from './client'
import { dashboardKeys } from './dashboard'
import { isNotFound, unwrap } from './errors'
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

/**
 * After a patient is saved: show the saved record straight away (no refetch
 * flash on the detail page), and refresh what it feeds: list rows (name,
 * status, order), dashboard counts, and the patient's summary.
 */
function useApplySavedPatient() {
  const queryClient = useQueryClient()
  return (patient: PatientDetail) => {
    queryClient.setQueryData(patientKeys.detail(patient.id), patient)
    return Promise.all([
      queryClient.invalidateQueries({ queryKey: patientKeys.lists() }),
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all }),
      queryClient.invalidateQueries({ queryKey: patientKeys.summary(patient.id) }),
    ])
  }
}

// No onError toasts and no retries: the form shows failures next to the
// unsaved values, and re-sending a create that may have reached the server
// could duplicate the patient.

export function useCreatePatient() {
  const applySaved = useApplySavedPatient()
  return useMutation({
    mutationFn: (body: PatientWrite) => unwrap(apiClient.POST('/patients', { body })),
    onSuccess: applySaved,
  })
}

export function useUpdatePatient(id: string) {
  const applySaved = useApplySavedPatient()
  return useMutation({
    mutationFn: (body: PatientWrite) =>
      unwrap(
        apiClient.PUT('/patients/{patient_id}', { params: { path: { patient_id: id } }, body }),
      ),
    onSuccess: applySaved,
  })
}

/**
 * Soft-delete a patient. Already deleted (404) counts as success: it's the
 * outcome the user wanted. The caller removes the patient's cached queries
 * once it has navigated away (removing them while the page is mounted
 * would refetch them and flash "not found").
 */
export function useDeletePatient(id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      try {
        await unwrap(
          apiClient.DELETE('/patients/{patient_id}', { params: { path: { patient_id: id } } }),
        )
      } catch (error) {
        if (!isNotFound(error)) throw error
      }
    },
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: patientKeys.lists() }),
        queryClient.invalidateQueries({ queryKey: dashboardKeys.all }),
      ]),
    onError: (error) => toast.error("Couldn't delete the patient", { description: error.message }),
  })
}
