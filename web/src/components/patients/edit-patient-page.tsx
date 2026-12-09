import { useQueryClient, useSuspenseQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useRef, useState } from 'react'
import { toast } from 'sonner'

import { PageHeader } from '@/components/layout/page-header'
import {
  patientKeys,
  patientQueryOptions,
  useDeletePatient,
  useUpdatePatient,
} from '@/lib/api/patients'
import { fromPatient } from '@/lib/patients/patient-form-schema'
import { usePatientListStore } from '@/store/patient-list'

import { DeletePatientSection } from './patient-form/delete-patient-section'
import { PatientForm } from './patient-form/patient-form'

export function EditPatientPage({ patientId }: { patientId: string }) {
  // The route loader has just refetched this; suspense never triggers here.
  const { data: patient } = useSuspenseQuery(patientQueryOptions(patientId))
  // The form starts from the record as loaded; a background refetch mustn't
  // reset what the user is editing.
  const [defaultValues] = useState(() => fromPatient(patient))
  const updatePatient = useUpdatePatient(patientId)
  const deletePatient = useDeletePatient(patientId)
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  // Confirming the delete already confirms leaving: skip the unsaved-changes prompt.
  const allowLeaveRef = useRef(false)

  const toDetail = () => void navigate({ to: '/patients/$patientId', params: { patientId } })

  function deleteAndLeave() {
    deletePatient.mutate(undefined, {
      onSuccess: async () => {
        allowLeaveRef.current = true
        toast.success('Patient deleted')
        await navigate({ to: '/patients', search: usePatientListStore.getState().lastSearch })
        // Only now: removing these while this page was mounted would refetch
        // them and flash "not found".
        queryClient.removeQueries({ queryKey: patientKeys.detail(patientId) })
      },
    })
  }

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
        disabled={deletePatient.isPending}
        canLeave={() => allowLeaveRef.current}
      />
      <DeletePatientSection
        patient={patient}
        isDeleting={deletePatient.isPending}
        disabled={updatePatient.isPending}
        onDelete={deleteAndLeave}
      />
    </>
  )
}
