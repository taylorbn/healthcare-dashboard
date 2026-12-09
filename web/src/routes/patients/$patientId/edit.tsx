import { createFileRoute, notFound } from '@tanstack/react-router'

import { EditPatientPage } from '@/components/patients/edit-patient-page'
import { PatientDetailError } from '@/components/patients/patient-detail/patient-detail-error'
import { PatientNotFound } from '@/components/patients/patient-detail/patient-not-found'
import { pageTitle } from '@/lib/app'
import { isNotFound } from '@/lib/api/errors'
import { patientQueryOptions } from '@/lib/api/patients'
import { isUuid } from '@/lib/uuid'

export const Route = createFileRoute('/patients/$patientId/edit')({
  staticData: { crumb: 'Edit' },
  loader: async ({ context: { queryClient }, params: { patientId } }) => {
    if (!isUuid(patientId)) return // the parent route renders not-found
    try {
      // Edit from the current record, not a cached copy: someone may have
      // changed it since it was last loaded.
      await queryClient.fetchQuery({ ...patientQueryOptions(patientId), staleTime: 0 })
    } catch (error) {
      if (isNotFound(error)) throw notFound()
      throw error
    }
  },
  head: () => ({ meta: [{ title: pageTitle('Edit patient') }] }),
  component: EditPage,
  errorComponent: PatientDetailError,
  notFoundComponent: PatientNotFound,
})

function EditPage() {
  const { patientId } = Route.useParams()
  return <EditPatientPage patientId={patientId} />
}
