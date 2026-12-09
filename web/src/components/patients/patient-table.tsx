import { Link, useNavigate } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import type { MouseEvent } from 'react'

import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import type { PatientListItem, PatientSort, SortOrder } from '@/lib/api/patients'
import { formatDate, formatRelative } from '@/lib/format'

import { HighlightMatch } from './highlight-match'
import { PatientStatusBadge } from './patient-status-badge'
import { SortableHeader } from './sortable-header'

interface PatientTableProps {
  patients: PatientListItem[]
  sort: PatientSort
  order: SortOrder
  onSort: (column: PatientSort) => void
  searchTokens: string[]
}

export function PatientTable({ patients, sort, order, onSort, searchTokens }: PatientTableProps) {
  const sortProps = { sort, order, onSort }

  return (
    // Fixed layout + set widths: sorting and paging never shift the columns.
    <Table className="table-fixed">
      <PatientTableHeader {...sortProps} />
      <TableBody>
        {patients.map((patient) => (
          <PatientRow key={patient.id} patient={patient} searchTokens={searchTokens} />
        ))}
      </TableBody>
    </Table>
  )
}

function PatientTableHeader(props: Omit<PatientTableProps, 'patients' | 'searchTokens'>) {
  return (
    <TableHeader>
      <TableRow className="hover:bg-transparent">
        <SortableHeader column="name" {...props} className="w-[40%] pl-4">
          Name
        </SortableHeader>
        <SortableHeader column="age" {...props} className="w-[12%]">
          Age
        </SortableHeader>
        <SortableHeader column="last_visit" {...props} className="w-[28%]">
          Last visit
        </SortableHeader>
        <SortableHeader column="status" {...props} className="w-[15%]">
          Status
        </SortableHeader>
        <TableHead className="w-[5%]">
          <span className="sr-only">Open</span>
        </TableHead>
      </TableRow>
    </TableHeader>
  )
}

function PatientRow({
  patient,
  searchTokens,
}: {
  patient: PatientListItem
  searchTokens: string[]
}) {
  const navigate = useNavigate()
  const to = '/patients/$patientId'
  const params = { patientId: patient.id }

  // The whole row is a click target for mouse users; keyboard and
  // screen-reader users get the real link in the name cell (one tab stop).
  function onRowClick(event: MouseEvent<HTMLTableRowElement>) {
    const fromLink = (event.target as HTMLElement).closest('a')
    const selectingText = (window.getSelection()?.toString() ?? '') !== ''
    if (!fromLink && !selectingText) void navigate({ to, params })
  }

  return (
    <TableRow onClick={onRowClick} className="h-12 cursor-pointer">
      <TableCell className="truncate pl-4 font-medium">
        <Link to={to} params={params} className="hover:underline focus-visible:underline">
          <HighlightMatch text={patient.last_name} tokens={searchTokens} />,{' '}
          <HighlightMatch text={patient.first_name} tokens={searchTokens} />
        </Link>
      </TableCell>
      <TableCell className="tabular-nums">{patient.age}</TableCell>
      <TableCell>
        {patient.last_visit_at ? (
          <span className="tabular-nums">
            {formatDate(patient.last_visit_at)}
            <span className="ml-2 text-muted-foreground">
              {formatRelative(patient.last_visit_at)}
            </span>
          </span>
        ) : (
          <span className="text-muted-foreground">No visits</span>
        )}
      </TableCell>
      <TableCell>
        <PatientStatusBadge status={patient.status} />
      </TableCell>
      <TableCell className="text-muted-foreground">
        <ChevronRight className="size-4" aria-hidden />
      </TableCell>
    </TableRow>
  )
}

/** Placeholder rows matching the table's layout, for the first load. */
export function PatientTableSkeleton({ rows }: { rows: number }) {
  return (
    <Table className="table-fixed" aria-busy="true" aria-label="Loading patients">
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          {['w-[40%] pl-4', 'w-[12%]', 'w-[28%]', 'w-[15%]', 'w-[5%]'].map((width) => (
            <TableHead key={width} className={width}>
              <Skeleton className="h-4 w-16" />
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {Array.from({ length: rows }, (_, index) => (
          <TableRow key={index} className="h-12 hover:bg-transparent">
            <TableCell className="pl-4">
              <Skeleton className="h-4 w-40" />
            </TableCell>
            <TableCell>
              <Skeleton className="h-4 w-6" />
            </TableCell>
            <TableCell>
              <Skeleton className="h-4 w-36" />
            </TableCell>
            <TableCell>
              <Skeleton className="h-5 w-16 rounded-full" />
            </TableCell>
            <TableCell />
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
