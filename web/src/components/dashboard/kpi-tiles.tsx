import { useQuery } from '@tanstack/react-query'
import { CalendarClock, UserCheck, UserMinus, UserRoundX } from 'lucide-react'

import { ErrorState } from '@/components/common/error-state'
import { Card } from '@/components/ui/card'
import { dashboardSummaryQueryOptions } from '@/lib/api/dashboard'

import { KpiTile, KpiTileSkeleton } from './kpi-tile'

const GRID = 'grid grid-cols-2 gap-4 xl:grid-cols-4'

export function KpiTiles() {
  const { data, error, isPending, refetch } = useQuery(dashboardSummaryQueryOptions())

  if (isPending) {
    return (
      <div className={GRID} aria-busy="true" aria-label="Loading summary">
        {Array.from({ length: 4 }, (_, index) => (
          <KpiTileSkeleton key={index} />
        ))}
      </div>
    )
  }

  if (!data) {
    return (
      <Card className="py-0">
        <ErrorState
          title="Couldn't load the summary"
          message={error?.message ?? 'Unknown error'}
          onRetry={() => void refetch()}
        />
      </Card>
    )
  }

  return (
    <section aria-label="Summary" className={GRID}>
      <KpiTile
        label="Active patients"
        value={data.active_patients}
        icon={UserCheck}
        description={`of ${data.total_patients} total`}
        link={{ to: '/patients', search: { status: 'active' } }}
      />
      <KpiTile
        label="Inactive patients"
        value={data.inactive_patients}
        icon={UserMinus}
        link={{ to: '/patients', search: { status: 'inactive' } }}
      />
      <KpiTile
        label="Upcoming visits"
        value={data.upcoming_appointments_7d}
        icon={CalendarClock}
        description="Scheduled in the next 7 days"
      />
      <KpiTile
        label="Overdue for a visit"
        value={data.overdue_patients}
        icon={UserRoundX}
        description="Active, not seen in 12 months"
      />
    </section>
  )
}
