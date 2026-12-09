import { useNavigate } from '@tanstack/react-router'
import { toast } from 'sonner'

import { PageHeader } from '@/components/layout/page-header'
import { useCreatePatient } from '@/lib/api/patients'
import { EMPTY_PATIENT_FORM } from '@/lib/patients/patient-form-schema'
import { usePatientListStore } from '@/store/patient-list'

import { PatientForm } from './patient-form/patient-form'

export function NewPatientPage() {
  const navigate = useNavigate()
  const createPatient = useCreatePatient()

  return (
    <>
      <PageHeader
        title="New patient"
        description="The medical record number is assigned when the patient is created."
      />
      <PatientForm
        defaultValues={EMPTY_PATIENT_FORM}
        submitLabel="Create patient"
        onSubmit={(body) => createPatient.mutateAsync(body)}
        onSaved={(patient) => {
          toast.success('Patient created')
          void navigate({ to: '/patients/$patientId', params: { patientId: patient.id } })
        }}
        onCancel={() =>
          void navigate({ to: '/patients', search: usePatientListStore.getState().lastSearch })
        }
      />
    </>
  )
}
