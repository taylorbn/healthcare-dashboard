import { queryOptions } from '@tanstack/react-query'

import { apiClient } from './client'
import { unwrap } from './errors'
import { patientKeys } from './patients'
import type { components } from './schema'

export type Note = components['schemas']['NoteRead']
export type NoteAppointment = components['schemas']['NoteAppointment']

export function notesQueryOptions(patientId: string) {
  return queryOptions({
    queryKey: patientKeys.notes(patientId),
    queryFn: ({ signal }) =>
      unwrap(
        apiClient.GET('/patients/{patient_id}/notes', {
          params: { path: { patient_id: patientId } },
          signal,
        }),
      ),
  })
}
