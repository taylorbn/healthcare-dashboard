import { createFileRoute, notFound } from '@tanstack/react-router'

import { PatientDetailError } from '@/components/patients/patient-detail/patient-detail-error'
import { PatientDetailPending } from '@/components/patients/patient-detail/patient-detail-pending'
import { PatientDetailView } from '@/components/patients/patient-detail/patient-detail-view'
import { PatientNotFound } from '@/components/patients/patient-detail/patient-not-found'
import { pageTitle } from '@/lib/app'
import { isNotFound } from '@/lib/api/errors'
import { patientQueryOptions } from '@/lib/api/patients'
import { formatName } from '@/lib/format'
import { isUuid } from '@/lib/uuid'

export const Route = createFileRoute('/patients/$patientId')({
  loader: async ({ context: { queryClient }, params: { patientId } }) => {
    // A malformed id can't exist; skip the request (the API would 422).
    if (!isUuid(patientId)) throw notFound()
    try {
      const patient = await queryClient.ensureQueryData(patientQueryOptions(patientId))
      return { crumb: formatName(patient) }
    } catch (error) {
      if (isNotFound(error)) throw notFound()
      throw error
    }
  },
  head: ({ loaderData }) => ({ meta: [{ title: pageTitle(loaderData?.crumb ?? 'Patient') }] }),
  component: PatientPage,
  pendingComponent: PatientDetailPending,
  // Only show the skeleton for slow loads; hover-preloading usually wins.
  pendingMs: 150,
  errorComponent: PatientDetailError,
  notFoundComponent: PatientNotFound,
})

function PatientPage() {
  const { patientId } = Route.useParams()
  return <PatientDetailView patientId={patientId} />
}
