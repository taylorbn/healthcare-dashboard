import type { PatientListItem } from '@/lib/api/patients'

let sequence = 0

/** A list row with valid defaults; override only what the test is about. */
export function patientListItem(overrides: Partial<PatientListItem> = {}): PatientListItem {
  sequence += 1
  return {
    id: `00000000-0000-4000-8000-${String(sequence).padStart(12, '0')}`,
    first_name: `First${sequence}`,
    last_name: `Last${sequence}`,
    date_of_birth: '1980-01-01',
    age: 46,
    status: 'active',
    last_visit_at: null,
    ...overrides,
  }
}

/** A GET /patients response around `items`. */
export function patientPage(
  items: PatientListItem[],
  { page = 1, page_size = 10, total = items.length } = {},
) {
  return { items, page, page_size, total, total_pages: Math.ceil(total / page_size) }
}
