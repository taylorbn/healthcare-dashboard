import { createFileRoute } from '@tanstack/react-router'

import { PageHeader } from '@/components/layout/page-header'
import { pageTitle } from '@/lib/app'

export const Route = createFileRoute('/patients/')({
  head: () => ({ meta: [{ title: pageTitle('Patients') }] }),
  component: PatientsPage,
})

function PatientsPage() {
  return <PageHeader title="Patients" />
}
