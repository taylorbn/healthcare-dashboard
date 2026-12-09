import { queryOptions } from '@tanstack/react-query'

import { apiClient } from './client'
import { unwrap } from './errors'
import { patientKeys } from './patients'
import type { components } from './schema'

/** `linkable` is decided by the server (clinic-local day), never recomputed
 * in the browser, whose timezone may differ from the clinic's. */
export type Appointment = components['schemas']['AppointmentRead']

export function appointmentsQueryOptions(patientId: string) {
  return queryOptions({
    queryKey: patientKeys.appointments(patientId),
    queryFn: ({ signal }) =>
      unwrap(
        apiClient.GET('/patients/{patient_id}/appointments', {
          params: { path: { patient_id: patientId } },
          signal,
        }),
      ),
  })
}
