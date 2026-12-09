import { createFileRoute } from '@tanstack/react-router'

import { PageHeader } from '@/components/layout/page-header'
import { pageTitle } from '@/lib/app'

export const Route = createFileRoute('/')({
  staticData: { crumb: 'Dashboard' },
  head: () => ({ meta: [{ title: pageTitle('Dashboard') }] }),
  component: DashboardPage,
})

function DashboardPage() {
  return <PageHeader title="Overview" />
}
