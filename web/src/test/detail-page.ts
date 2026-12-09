import { http, HttpResponse } from 'msw'

import type { Appointment } from '@/lib/api/appointments'
import type { Note } from '@/lib/api/notes'
import type { PatientDetail } from '@/lib/api/patients'
import type { PatientSummary } from '@/lib/api/summary'

import { patientDetail, patientSummary } from './factories'
import { apiUrl, server } from './server'

type Reply<T> = T | Response

const reply = <T>(value: Reply<T>) =>
  value instanceof Response ? value : HttpResponse.json(value as object)

/**
 * Serve every GET the patient detail page makes, each overridable with data
 * or a `Response` (e.g. `serverError()`). Writes are left to each test.
 */
export function serveDetailPage({
  patient = patientDetail(),
  notes = [],
  summary = patientSummary(),
  appointments = [],
}: {
  patient?: PatientDetail
  notes?: Reply<Note[]> | (() => Reply<Note[]>)
  summary?: Reply<PatientSummary>
  appointments?: Reply<Appointment[]>
} = {}) {
  server.use(
    http.get(apiUrl('/patients/:id'), () => HttpResponse.json(patient)),
    http.get(apiUrl('/patients/:id/notes'), () =>
      reply(typeof notes === 'function' ? notes() : notes),
    ),
    http.get(apiUrl('/patients/:id/summary'), () => reply(summary)),
    http.get(apiUrl('/patients/:id/appointments'), () => reply(appointments)),
  )
}

export const serverError = (detail = 'Database unavailable') =>
  HttpResponse.json({ detail }, { status: 503 })
