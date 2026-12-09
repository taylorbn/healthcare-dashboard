import { useSuspenseQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { toast } from 'sonner'

import { PageHeader } from '@/components/layout/page-header'
import { patientQueryOptions, useUpdatePatient } from '@/lib/api/patients'
import { fromPatient } from '@/lib/patients/patient-form-schema'

import { PatientForm } from './patient-form/patient-form'

export function EditPatientPage({ patientId }: { patientId: string }) {
  // The route loader has just refetched this; suspense never triggers here.
  const { data: patient } = useSuspenseQuery(patientQueryOptions(patientId))
  // The form starts from the record as loaded; a background refetch mustn't
  // reset what the user is editing.
  const [defaultValues] = useState(() => fromPatient(patient))
  const updatePatient = useUpdatePatient(patientId)
  const navigate = useNavigate()

  const toDetail = () => void navigate({ to: '/patients/$patientId', params: { patientId } })

  return (
    <>
      <PageHeader
        title="Edit patient"
        description={
          <>
            <span className="font-medium text-foreground tabular-nums">{patient.mrn}</span> ·
            Medical record number, assigned automatically
          </>
        }
      />
      <PatientForm
        defaultValues={defaultValues}
        submitLabel="Save changes"
        onSubmit={(body) => updatePatient.mutateAsync(body)}
        onSaved={() => {
          toast.success('Changes saved')
          toDetail()
        }}
        onUnchanged={toDetail}
        onCancel={toDetail}
      />
    </>
  )
}
