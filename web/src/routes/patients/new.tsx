import { createFileRoute } from '@tanstack/react-router'

import { NewPatientPage } from '@/components/patients/new-patient-page'
import { pageTitle } from '@/lib/app'

export const Route = createFileRoute('/patients/new')({
  staticData: { crumb: 'New patient' },
  head: () => ({ meta: [{ title: pageTitle('New patient') }] }),
  component: NewPatientPage,
})
