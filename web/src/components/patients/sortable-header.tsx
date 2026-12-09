import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react'
import type { ReactNode } from 'react'

import { TableHead } from '@/components/ui/table'
import type { PatientSort, SortOrder } from '@/lib/api/patients'
import { cn } from '@/lib/utils'

interface SortableHeaderProps {
  column: PatientSort
  sort: PatientSort
  order: SortOrder
  onSort: (column: PatientSort) => void
  className?: string
  children: ReactNode
}

export function SortableHeader({
  column,
  sort,
  order,
  onSort,
  className,
  children,
}: SortableHeaderProps) {
  const active = column === sort
  const Icon = !active ? ArrowUpDown : order === 'asc' ? ArrowUp : ArrowDown

  return (
    <TableHead
      className={className}
      aria-sort={active ? (order === 'asc' ? 'ascending' : 'descending') : 'none'}
    >
      <button
        type="button"
        onClick={() => onSort(column)}
        className="-mx-2 inline-flex items-center gap-1.5 rounded-md px-2 py-1 hover:bg-muted hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        {children}
        <Icon
          aria-hidden
          className={cn('size-3.5', active ? 'text-foreground' : 'text-muted-foreground/50')}
        />
      </button>
    </TableHead>
  )
}
