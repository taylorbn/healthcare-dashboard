import { getRouteApi, Link } from '@tanstack/react-router'
import { ChevronLeft, ChevronRight } from 'lucide-react'

import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { pageWindow } from '@/lib/pagination'
import { PAGE_SIZES } from '@/lib/patients/search-params'

const route = getRouteApi('/patients/')

interface PatientPaginationProps {
  page: number
  pageSize: number
  total: number
  totalPages: number
}

/** Pages are real links (focusable, middle-clickable, in history); the
 * page-size select navigates directly. */
export function PatientPagination({ page, pageSize, total, totalPages }: PatientPaginationProps) {
  const navigate = route.useNavigate()
  const first = total === 0 ? 0 : (page - 1) * pageSize + 1
  const last = Math.min(page * pageSize, total)

  return (
    <div className="flex items-center justify-between gap-4 border-t px-4 py-3 text-sm">
      <p className="text-muted-foreground tabular-nums">
        Showing {first}–{last} of {total}
      </p>

      <nav aria-label="Pagination" className="flex items-center gap-1">
        <PageStep page={page - 1} disabled={page <= 1} label="Previous page" icon={ChevronLeft} />
        {pageWindow(page, totalPages).map((item, index) =>
          item === 'ellipsis' ? (
            <span
              key={`ellipsis-${index}`}
              aria-hidden
              className="w-8 text-center text-muted-foreground"
            >
              …
            </span>
          ) : (
            <Button
              key={item}
              asChild
              size="icon-sm"
              variant={item === page ? 'outline' : 'ghost'}
              className="tabular-nums"
            >
              <Link
                from="/patients/"
                search={(prev) => ({ ...prev, page: item })}
                aria-label={`Page ${item}`}
                aria-current={item === page ? 'page' : undefined}
              >
                {item}
              </Link>
            </Button>
          ),
        )}
        <PageStep
          page={page + 1}
          disabled={page >= totalPages}
          label="Next page"
          icon={ChevronRight}
        />
      </nav>

      <div className="flex items-center gap-2">
        <span id="rows-per-page" className="text-muted-foreground">
          Rows per page
        </span>
        <Select
          value={String(pageSize)}
          onValueChange={(value) =>
            void navigate({
              search: (prev) => ({
                ...prev,
                page_size: Number(value) as (typeof PAGE_SIZES)[number],
                page: 1,
              }),
            })
          }
        >
          <SelectTrigger size="sm" className="w-18 bg-background" aria-labelledby="rows-per-page">
            <SelectValue />
          </SelectTrigger>
          <SelectContent align="end">
            {PAGE_SIZES.map((size) => (
              <SelectItem key={size} value={String(size)}>
                {size}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  )
}

interface PageStepProps {
  page: number
  disabled: boolean
  label: string
  icon: typeof ChevronLeft
}

function PageStep({ page, disabled, label, icon: Icon }: PageStepProps) {
  if (disabled) {
    return (
      <Button size="icon-sm" variant="ghost" disabled aria-label={label}>
        <Icon />
      </Button>
    )
  }
  return (
    <Button asChild size="icon-sm" variant="ghost">
      <Link from="/patients/" search={(prev) => ({ ...prev, page })} aria-label={label}>
        <Icon />
      </Link>
    </Button>
  )
}
