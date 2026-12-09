import { Link, type LinkProps } from '@tanstack/react-router'
import type { LucideIcon } from 'lucide-react'

import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

interface KpiTileProps {
  label: string
  value: number
  icon: LucideIcon
  description?: string
  /** Makes the whole tile a link, e.g. to the matching filtered list. */
  link?: Pick<LinkProps, 'to' | 'search'>
}

export function KpiTile({ label, value, icon: Icon, description, link }: KpiTileProps) {
  const body = (
    <Card
      className={cn(
        'h-full gap-0 px-5 py-4',
        link && 'transition-colors group-hover:border-brand/40 group-focus-visible:border-brand',
      )}
    >
      <div className="flex items-center justify-between text-sm text-muted-foreground">
        <span>{label}</span>
        <Icon className="size-4" aria-hidden />
      </div>
      <p className="mt-2 text-3xl font-semibold tracking-tight tabular-nums">{value}</p>
      {description && <p className="mt-1 text-xs text-muted-foreground">{description}</p>}
    </Card>
  )

  if (!link) return body
  return (
    <Link
      {...link}
      className="group rounded-xl outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
    >
      {body}
    </Link>
  )
}

export function KpiTileSkeleton() {
  return (
    <Card className="gap-0 px-5 py-4">
      <Skeleton className="h-4 w-24" />
      <Skeleton className="mt-3 h-8 w-12" />
    </Card>
  )
}
