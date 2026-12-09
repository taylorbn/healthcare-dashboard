import { createFileRoute } from '@tanstack/react-router'

import { KpiTiles } from '@/components/dashboard/kpi-tiles'
import { RecentPatients } from '@/components/dashboard/recent-patients'
import { PageHeader } from '@/components/layout/page-header'
import { pageTitle } from '@/lib/app'

export const Route = createFileRoute('/')({
  staticData: { crumb: 'Dashboard' },
  head: () => ({ meta: [{ title: pageTitle('Dashboard') }] }),
  component: DashboardPage,
})

const TODAY = new Intl.DateTimeFormat(undefined, { dateStyle: 'full' })

function DashboardPage() {
  return (
    <>
      <PageHeader title="Overview" description={TODAY.format(new Date())} />
      <div className="space-y-6">
        <KpiTiles />
        <RecentPatients />
      </div>
    </>
  )
}
