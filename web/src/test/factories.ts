import type { Appointment } from '@/lib/api/appointments'
import type { Note, NoteAppointment } from '@/lib/api/notes'
import type { PatientDetail, PatientListItem } from '@/lib/api/patients'
import type { PatientSummary } from '@/lib/api/summary'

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

/** A GET /patients/{id} response; override only what the test is about. */
export function patientDetail(overrides: Partial<PatientDetail> = {}): PatientDetail {
  return {
    id: '6001aa9f-b076-4758-ada0-6b8f2de0e60b',
    mrn: 'MRN100018',
    first_name: 'Jane',
    last_name: 'Doe',
    date_of_birth: '1979-01-02',
    age: 47,
    phone: '(518) 555-0142',
    email: 'jdoe@example.com',
    address: '1 Oak Ave',
    city: 'Albany',
    state: 'NY',
    zip_code: '12203',
    blood_type: 'O+',
    status: 'active',
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    last_visit_at: null,
    conditions: [],
    allergies: [],
    ...overrides,
  }
}

/** A note; a general note unless an `appointment` is given. */
export function note(overrides: Partial<Note> = {}): Note {
  sequence += 1
  return {
    id: `00000000-0000-4000-9000-${String(sequence).padStart(12, '0')}`,
    content: `Note ${sequence}.`,
    created_at: '2026-11-02T15:00:00Z',
    appointment: null,
    ...overrides,
  }
}

export function noteAppointment(overrides: Partial<NoteAppointment> = {}): NoteAppointment {
  sequence += 1
  return {
    id: `00000000-0000-4000-a000-${String(sequence).padStart(12, '0')}`,
    scheduled_at: '2026-11-02T14:00:00Z',
    reason: 'Annual physical',
    status: 'completed',
    ...overrides,
  }
}

/** A GET /patients/{id}/summary response. */
export function patientSummary(overrides: Partial<PatientSummary> = {}): PatientSummary {
  return {
    patient_id: '6001aa9f-b076-4758-ada0-6b8f2de0e60b',
    name: 'Jane Doe',
    age: 47,
    blood_type: 'O+',
    mrn: 'MRN100018',
    status: 'active',
    conditions: [],
    allergies: [],
    narrative: ['Summary paragraph.'],
    recent_notes: [],
    note_count: 0,
    generator: 'template',
    generated_at: '2026-12-09T15:00:00Z',
    ...overrides,
  }
}

/** A GET /patients/{id}/appointments row; linkable (in the past) by default. */
export function appointment(overrides: Partial<Appointment> = {}): Appointment {
  sequence += 1
  return {
    id: `00000000-0000-4000-b000-${String(sequence).padStart(12, '0')}`,
    scheduled_at: '2026-11-02T14:00:00Z',
    reason: 'Annual physical',
    status: 'completed',
    linkable: true,
    ...overrides,
  }
}
