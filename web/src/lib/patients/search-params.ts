import { z } from 'zod'

import type { PatientListParams, PatientSort, SortOrder } from '@/lib/api/patients'

export const PAGE_SIZES = [10, 25, 50] as const

export const PATIENT_LIST_DEFAULTS = {
  page: 1,
  page_size: 10,
  sort: 'name',
  order: 'asc',
} as const satisfies PatientListParams

/**
 * URL search params of /patients. Every field falls back to its default
 * (`.catch`) instead of erroring, so a stale or hand-edited URL still
 * renders, and the API never sees values it would reject.
 */
export const patientListSearchSchema = z.object({
  page: z
    .number()
    .int()
    .min(1)
    .default(PATIENT_LIST_DEFAULTS.page)
    .catch(PATIENT_LIST_DEFAULTS.page),
  page_size: z
    .union(PAGE_SIZES.map((size) => z.literal(size)))
    .default(PATIENT_LIST_DEFAULTS.page_size)
    .catch(PATIENT_LIST_DEFAULTS.page_size),
  q: z.string().max(100).optional().catch(undefined),
  status: z.enum(['active', 'inactive']).optional().catch(undefined),
  sort: z
    .enum(['name', 'age', 'last_visit', 'status'])
    .default(PATIENT_LIST_DEFAULTS.sort)
    .catch(PATIENT_LIST_DEFAULTS.sort),
  order: z
    .enum(['asc', 'desc'])
    .default(PATIENT_LIST_DEFAULTS.order)
    .catch(PATIENT_LIST_DEFAULTS.order),
})

export type PatientListSearch = z.output<typeof patientListSearchSchema>

/** Direction a column sorts in when first selected: most useful first. */
export const NATURAL_ORDER: Record<PatientSort, SortOrder> = {
  name: 'asc',
  age: 'asc',
  last_visit: 'desc', // most recently seen first
  status: 'asc',
}

/** Search words as the API interprets them (see GET /patients `q`). */
export function searchTokens(q: string | undefined): string[] {
  return (q ?? '').toLowerCase().split(/\s+/).filter(Boolean).slice(0, 5)
}
