import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'

export function PatientDetailPending() {
  return (
    <div aria-busy="true" aria-label="Loading patient">
      <Skeleton className="mb-4 h-5 w-32" />
      <Skeleton className="h-8 w-64" />
      <Skeleton className="mt-2 mb-6 h-4 w-40" />
      <Card>
        <CardContent className="space-y-4">
          {Array.from({ length: 8 }, (_, index) => (
            <Skeleton key={index} className="h-4 w-full max-w-md" />
          ))}
        </CardContent>
      </Card>
    </div>
  )
}
