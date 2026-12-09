import { Badge } from '@/components/ui/badge'
import type { PatientStatus } from '@/lib/api/patients'
import { cn } from '@/lib/utils'

const STYLES: Record<PatientStatus, { label: string; badge: string; dot: string }> = {
  active: {
    label: 'Active',
    badge:
      'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-300',
    dot: 'bg-emerald-500',
  },
  inactive: {
    label: 'Inactive',
    badge: 'border-border bg-muted text-muted-foreground',
    dot: 'bg-muted-foreground/60',
  },
}

/** Status as a labeled badge: the dot is decoration, the text carries meaning. */
export function PatientStatusBadge({ status }: { status: PatientStatus }) {
  const { label, badge, dot } = STYLES[status]
  return (
    <Badge variant="outline" className={cn('gap-1.5 font-medium', badge)}>
      <span className={cn('size-1.5 rounded-full', dot)} aria-hidden />
      {label}
    </Badge>
  )
}
