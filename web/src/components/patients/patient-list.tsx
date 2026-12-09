import { useQuery } from '@tanstack/react-query'
import { getRouteApi, Link } from '@tanstack/react-router'
import { SearchX, UserPlus, Users } from 'lucide-react'
import { useEffect } from 'react'

import { EmptyState } from '@/components/common/empty-state'
import { ErrorState } from '@/components/common/error-state'
import { PageHeader } from '@/components/layout/page-header'
import { Button } from '@/components/ui/button'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import {
  type PatientListParams,
  type PatientSort,
  patientListQueryOptions,
} from '@/lib/api/patients'
import { pluralize } from '@/lib/format'
import { NATURAL_ORDER, type PatientListSearch, searchTokens } from '@/lib/patients/search-params'
import { cn } from '@/lib/utils'
import { usePatientListStore } from '@/store/patient-list'

import { PatientPagination } from './patient-pagination'
import { PatientSearchInput } from './patient-search-input'
import { PatientTable, PatientTableSkeleton } from './patient-table'

const route = getRouteApi('/patients/')

type StatusFilter = 'all' | 'active' | 'inactive'

/** Patient list: search, status filter, sorting and paging, all held in the
 * URL and resolved by the API. */
export function PatientList() {
  const search = route.useSearch()
  const navigate = route.useNavigate()
  const query = useQuery(patientListQueryOptions(toApiParams(search)))
  const data = query.data

  const setLastSearch = usePatientListStore((state) => state.setLastSearch)
  useEffect(() => setLastSearch(search), [search, setLastSearch])

  // A filter change or stale link can leave us past the last page.
  useEffect(() => {
    if (data && data.total_pages > 0 && search.page > data.total_pages) {
      void navigate({ search: (prev) => ({ ...prev, page: data.total_pages }), replace: true })
    }
  }, [data, search.page, navigate])

  function setSearch(q: string | undefined) {
    void navigate({
      // Unchanged search (e.g. Enter on the same text) keeps the current page.
      search: (prev) => (prev.q === q ? prev : { ...prev, q, page: 1 }),
      replace: true, // keystroke-level changes shouldn't flood history
    })
  }

  function setStatus(value: StatusFilter) {
    const status = value === 'all' ? undefined : value
    void navigate({ search: (prev) => ({ ...prev, status, page: 1 }) })
  }

  function setSort(column: PatientSort) {
    const order =
      column === search.sort ? (search.order === 'asc' ? 'desc' : 'asc') : NATURAL_ORDER[column]
    void navigate({ search: (prev) => ({ ...prev, sort: column, order, page: 1 }) })
  }

  function resetFilters() {
    void navigate({ search: (prev) => ({ ...prev, q: undefined, status: undefined, page: 1 }) })
  }

  const hasFilters = Boolean(search.q || search.status)
  const tokens = searchTokens(search.q)
  // Previous results stay on screen (dimmed) while the next ones load.
  const isRefreshing = query.isFetching && query.isPlaceholderData

  return (
    <>
      <PageHeader
        title="Patients"
        actions={
          <Button asChild>
            <Link to="/patients/new">
              <UserPlus aria-hidden />
              New patient
            </Link>
          </Button>
        }
        description={<span aria-live="polite">{data ? summarize(data.total, search) : ' '}</span>}
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <PatientSearchInput
          value={search.q}
          onCommit={setSearch}
          isSearching={query.isFetching && Boolean(search.q)}
        />
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          value={search.status ?? 'all'}
          // Radix emits '' when the active item is clicked again; keep the selection.
          onValueChange={(value) => value && setStatus(value as StatusFilter)}
          aria-label="Filter by status"
          className="bg-background"
        >
          <ToggleGroupItem value="all" className="px-3">
            All
          </ToggleGroupItem>
          <ToggleGroupItem value="active" className="px-3">
            Active
          </ToggleGroupItem>
          <ToggleGroupItem value="inactive" className="px-3">
            Inactive
          </ToggleGroupItem>
        </ToggleGroup>
        {hasFilters && (
          <Button variant="ghost" size="sm" onClick={resetFilters}>
            Reset
          </Button>
        )}
      </div>

      {query.isError && data && (
        <p role="alert" className="mb-3 text-sm text-destructive">
          Couldn't refresh the list: {query.error.message}. Showing the last results.
        </p>
      )}

      <div className="relative overflow-hidden rounded-xl border bg-card shadow-xs">
        {isRefreshing && (
          <div
            aria-hidden
            className="absolute inset-x-0 top-0 z-10 h-0.5 animate-pulse bg-brand motion-reduce:animate-none"
          />
        )}

        {query.isPending ? (
          <PatientTableSkeleton rows={search.page_size} />
        ) : !data ? (
          <ErrorState
            title="Couldn't load patients"
            message={query.error?.message ?? 'Unknown error'}
            onRetry={() => void query.refetch()}
          />
        ) : data.items.length === 0 ? (
          hasFilters ? (
            <EmptyState
              icon={SearchX}
              title={
                search.q ? `No patients match “${search.q}”` : 'No patients match these filters'
              }
              action={
                <Button variant="outline" size="sm" onClick={resetFilters}>
                  Clear filters
                </Button>
              }
            />
          ) : (
            <EmptyState icon={Users} title="No patients yet" />
          )
        ) : (
          <>
            <div className={cn('transition-opacity duration-150', isRefreshing && 'opacity-60')}>
              <PatientTable
                patients={data.items}
                sort={search.sort}
                order={search.order}
                onSort={setSort}
                searchTokens={tokens}
              />
            </div>
            <PatientPagination
              page={data.page}
              pageSize={data.page_size}
              total={data.total}
              totalPages={data.total_pages}
            />
          </>
        )}
      </div>
    </>
  )
}

function toApiParams(search: PatientListSearch): PatientListParams {
  return {
    page: search.page,
    page_size: search.page_size,
    q: search.q,
    status: search.status,
    sort: search.sort,
    order: search.order,
  }
}

/** "50 patients", "8 inactive patients", "3 patients matching “st”". */
function summarize(total: number, search: PatientListSearch): string {
  const status = search.status ? `${search.status} ` : ''
  const matching = search.q ? ` matching “${search.q}”` : ''
  return `${total} ${status}${pluralize(total, 'patient')}${matching}`
}
