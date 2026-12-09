import { createFileRoute } from '@tanstack/react-router'

import { PatientDetailView } from '@/components/patients/patient-detail/patient-detail-view'
import { notesQueryOptions } from '@/lib/api/notes'
import { patientQueryOptions } from '@/lib/api/patients'
import { summaryQueryOptions } from '@/lib/api/summary'
import { isUuid } from '@/lib/uuid'

export const Route = createFileRoute('/patients/$patientId/')({
  loader: async ({ context: { queryClient }, params: { patientId } }) => {
    if (!isUuid(patientId)) return
    try {
      // Shares the parent loader's in-flight request (same query key).
      await queryClient.ensureQueryData(patientQueryOptions(patientId))
    } catch {
      return // the parent route renders the not-found or error page
    }
    // Start the sections' requests alongside the transition without
    // blocking it: each section shows its own loading and error states.
    void queryClient.prefetchQuery(notesQueryOptions(patientId))
    void queryClient.prefetchQuery(summaryQueryOptions(patientId))
  },
  component: PatientPage,
})

function PatientPage() {
  const { patientId } = Route.useParams()
  return <PatientDetailView patientId={patientId} />
}
