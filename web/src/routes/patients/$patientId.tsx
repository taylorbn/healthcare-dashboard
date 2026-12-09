import { createFileRoute } from '@tanstack/react-router'

import { PageHeader } from '@/components/layout/page-header'

export const Route = createFileRoute('/patients/$patientId')({
  component: PatientPage,
})

function PatientPage() {
  return <PageHeader title="Patient" />
}
