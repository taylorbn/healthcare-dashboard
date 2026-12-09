import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'

/** Mirrors the detail layout: header, then summary and profile beside notes. */
export function PatientDetailPending() {
  return (
    <div aria-busy="true" aria-label="Loading patient">
      <Skeleton className="mb-4 h-5 w-32" />
      <Skeleton className="h-8 w-64" />
      <Skeleton className="mt-2 mb-6 h-4 w-56" />
      <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-start gap-6">
        <div className="space-y-6">
          <SkeletonCard lines={6} />
          <SkeletonCard lines={5} />
        </div>
        <SkeletonCard lines={8} />
      </div>
    </div>
  )
}

function SkeletonCard({ lines }: { lines: number }) {
  return (
    <Card>
      <CardContent className="space-y-3">
        <Skeleton className="h-5 w-24" />
        {Array.from({ length: lines }, (_, index) => (
          <Skeleton key={index} className="h-4 w-full" />
        ))}
      </CardContent>
    </Card>
  )
}
