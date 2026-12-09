import { useSuspenseQuery } from '@tanstack/react-query'

import { patientQueryOptions } from '@/lib/api/patients'

import { BackToPatients } from './back-to-patients'
import { NotesPanel } from './notes/notes-panel'
import { PatientHeader } from './patient-header'
import { PatientProfileCard } from './patient-profile-card'
import { PatientSummaryCard } from './patient-summary-card'

/**
 * Header across the top; summary and profile on the left, notes on the
 * right. Summary and notes load independently (each with its own loading
 * and error state); the header and profile come from the patient record the
 * route loader already fetched.
 */
export function PatientDetailView({ patientId }: { patientId: string }) {
  // The route loader has already fetched this; suspense never triggers here.
  const { data: patient } = useSuspenseQuery(patientQueryOptions(patientId))

  return (
    <>
      <BackToPatients />
      <PatientHeader patient={patient} />
      <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-start gap-6">
        <div className="space-y-6">
          <PatientSummaryCard patientId={patientId} />
          <PatientProfileCard patient={patient} />
        </div>
        <NotesPanel patientId={patientId} />
      </div>
    </>
  )
}
