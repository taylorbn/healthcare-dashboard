import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ArrowRight, CalendarX } from 'lucide-react'

import { EmptyState } from '@/components/common/empty-state'
import { ErrorState } from '@/components/common/error-state'
import { PatientStatusBadge } from '@/components/patients/patient-status-badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { patientListQueryOptions } from '@/lib/api/patients'
import { formatDate, formatName, formatRelative } from '@/lib/format'

const COUNT = 5

/** The most recently seen patients, newest visit first. */
export function RecentPatients() {
  const { data, error, isPending, refetch } = useQuery(
    patientListQueryOptions({ sort: 'last_visit', order: 'desc', page: 1, page_size: COUNT }),
  )
  // Never-seen patients sort last, but don't belong under "recently seen".
  const seen = data?.items.filter((patient) => patient.last_visit_at !== null) ?? []

  return (
    <Card>
      <CardHeader className="flex items-center justify-between">
        <CardTitle>Recently seen</CardTitle>
        <Link
          to="/patients"
          search={{ sort: 'last_visit', order: 'desc' }}
          className="inline-flex items-center gap-1 text-sm text-brand hover:underline"
        >
          View all patients
          <ArrowRight className="size-3.5" aria-hidden />
        </Link>
      </CardHeader>
      <CardContent>
        {isPending ? (
          <ul aria-busy="true" aria-label="Loading recent patients" className="space-y-3">
            {Array.from({ length: COUNT }, (_, index) => (
              <li key={index}>
                <Skeleton className="h-5 w-full" />
              </li>
            ))}
          </ul>
        ) : !data ? (
          <ErrorState
            title="Couldn't load recent patients"
            message={error?.message ?? 'Unknown error'}
            onRetry={() => void refetch()}
          />
        ) : seen.length === 0 ? (
          <EmptyState icon={CalendarX} title="No visits recorded yet" />
        ) : (
          <ul className="divide-y">
            {seen.map((patient) => (
              <li key={patient.id} className="flex items-center gap-4 py-2.5 text-sm">
                <Link
                  to="/patients/$patientId"
                  params={{ patientId: patient.id }}
                  className="min-w-0 flex-1 truncate font-medium hover:underline"
                >
                  {formatName(patient)}
                </Link>
                <span className="text-muted-foreground tabular-nums">
                  {formatDate(patient.last_visit_at!)} · {formatRelative(patient.last_visit_at!)}
                </span>
                <PatientStatusBadge status={patient.status} />
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
