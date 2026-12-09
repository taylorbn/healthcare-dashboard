import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'

import type { Note } from '@/lib/api/notes'
import type { PatientDetail } from '@/lib/api/patients'
import type { PatientSummary } from '@/lib/api/summary'
import {
  note,
  noteAppointment,
  patientDetail,
  patientListItem,
  patientPage,
  patientSummary,
} from '@/test/factories'
import { renderApp } from '@/test/render'
import { apiUrl, server } from '@/test/server'

const ID = patientDetail().id

const servePatient = (respond: () => Response) =>
  server.use(http.get(apiUrl('/patients/:id'), respond))

/** Everything the detail page requests, each overridable. */
function serveDetailPage({
  patient = patientDetail(),
  notes = [],
  summary = patientSummary(),
}: {
  patient?: PatientDetail
  notes?: Note[] | Response
  summary?: PatientSummary | Response
} = {}) {
  servePatient(() => HttpResponse.json(patient))
  server.use(
    http.get(apiUrl('/patients/:id/notes'), () =>
      notes instanceof Response ? notes : HttpResponse.json(notes),
    ),
    http.get(apiUrl('/patients/:id/summary'), () =>
      summary instanceof Response ? summary : HttpResponse.json(summary),
    ),
  )
}

const serverError = () => HttpResponse.json({ detail: 'Database unavailable' }, { status: 503 })

describe('patient detail route', () => {
  it('shows the patient, with breadcrumb and title', async () => {
    serveDetailPage()

    renderApp(`/patients/${ID}`)

    expect(await screen.findByRole('heading', { name: 'Jane Doe' })).toBeInTheDocument()
    expect(screen.getByText('47 years · MRN100018 · Blood type O+')).toBeInTheDocument()
    expect(screen.getByText('Jan 2, 1979')).toBeInTheDocument()
    const breadcrumbs = screen.getByRole('navigation', { name: 'breadcrumb' })
    expect(within(breadcrumbs).getByRole('link', { name: 'Patients' })).toBeInTheDocument()
    expect(within(breadcrumbs).getByText('Jane Doe')).toHaveAttribute('aria-current', 'page')
    await waitFor(() => expect(document.title).toBe('Jane Doe · CareView'))
  })

  it('treats a malformed id as not found, without calling the API', async () => {
    // No handler for /patients/:id: a request would fail the test.
    renderApp('/patients/not-a-uuid')

    expect(await screen.findByText('Patient not found')).toBeInTheDocument()
  })

  it('shows not found when the API returns 404', async () => {
    servePatient(() => HttpResponse.json({ detail: 'Patient not found' }, { status: 404 }))

    renderApp(`/patients/${ID}`)

    expect(await screen.findByText('Patient not found')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to patients' })).toBeInTheDocument()
  })

  it('shows an error with a retry for other failures', async () => {
    serveDetailPage()
    let calls = 0
    servePatient(() => {
      calls += 1
      return calls === 1 ? serverError() : HttpResponse.json(patientDetail())
    })
    const { user } = renderApp(`/patients/${ID}`)

    expect(await screen.findByText('Database unavailable')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByRole('heading', { name: 'Jane Doe' })).toBeInTheDocument()
  })

  it('returns to the list as it was last viewed', async () => {
    server.use(
      http.get(apiUrl('/patients'), () =>
        HttpResponse.json(
          patientPage([patientListItem({ id: ID, first_name: 'Jane', last_name: 'Doe' })], {
            page: 2,
            total: 11,
          }),
        ),
      ),
    )
    serveDetailPage()
    const { user, router } = renderApp('/patients?q=do&page=2&sort=age')

    await user.click(await screen.findByRole('link', { name: 'Doe, Jane' }))
    await user.click(await screen.findByRole('link', { name: 'Back to patients' }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/patients'))
    expect(router.state.location.search).toMatchObject({ q: 'do', page: 2, sort: 'age' })
  })
})

describe('allergy banner', () => {
  it('lists recorded allergies', async () => {
    serveDetailPage({
      patient: patientDetail({
        allergies: [
          { id: 'a1', label: 'Penicillin' },
          { id: 'a2', label: 'Latex' },
        ],
      }),
    })

    renderApp(`/patients/${ID}`)

    expect(await screen.findByText('Allergies: Penicillin, Latex')).toBeInTheDocument()
  })

  it('says none are recorded rather than "no known allergies"', async () => {
    serveDetailPage()

    renderApp(`/patients/${ID}`)

    expect(await screen.findByText('No allergies recorded')).toBeInTheDocument()
  })
})

describe('summary', () => {
  it('shows the narrative, clinical lists and recent notes', async () => {
    serveDetailPage({
      summary: patientSummary({
        narrative: ['First paragraph.', 'Second paragraph.'],
        conditions: ['Hypertension'],
        allergies: ['Penicillin'],
        note_count: 1,
        recent_notes: [
          {
            note_id: 'n1',
            created_at: '2026-11-02T15:00:00Z',
            excerpt: 'BP 138/88 today.',
            appointment_label: 'Annual physical, Nov 2, 2026',
          },
        ],
      }),
    })

    renderApp(`/patients/${ID}`)

    const card = await findSection('Summary')
    expect(await within(card).findByText('Second paragraph.')).toBeInTheDocument()
    expect(within(card).getByText('Hypertension')).toBeInTheDocument()
    expect(within(card).getByText('Penicillin')).toBeInTheDocument()
    expect(within(card).getByText('BP 138/88 today.')).toBeInTheDocument()
    expect(within(card).getByText(/Annual physical, Nov 2, 2026/)).toBeInTheDocument()
    expect(within(card).getByText(/visits and 1 note\./)).toBeInTheDocument()
  })

  it('jumps to a note from its excerpt', async () => {
    const recent = note({ content: 'BP 138/88 today. Continue lisinopril.' })
    serveDetailPage({
      notes: [recent],
      summary: patientSummary({
        note_count: 1,
        recent_notes: [
          {
            note_id: recent.id,
            created_at: recent.created_at,
            excerpt: 'BP 138/88 today.',
            appointment_label: null,
          },
        ],
      }),
    })
    const { user } = renderApp(`/patients/${ID}`)

    await user.click(await screen.findByRole('button', { name: /BP 138\/88 today\./ }))

    expect(document.activeElement).toBe(await screen.findByRole('article'))
  })

  it('fails on its own, leaving notes and the allergy banner in place', async () => {
    serveDetailPage({
      patient: patientDetail({ allergies: [{ id: 'a1', label: 'Penicillin' }] }),
      notes: [note({ content: 'Still visible.' })],
      summary: serverError(),
    })

    renderApp(`/patients/${ID}`)

    const card = await findSection('Summary')
    expect(await within(card).findByText("Couldn't load the summary")).toBeInTheDocument()
    expect(screen.getByText('Still visible.')).toBeInTheDocument()
    expect(screen.getByText('Allergies: Penicillin')).toBeInTheDocument()
  })
})

describe('notes timeline', () => {
  it('labels visit notes and general notes', async () => {
    serveDetailPage({
      notes: [
        note({ content: 'Called about refill.' }),
        note({
          content: 'Did not arrive.',
          appointment: noteAppointment({
            reason: 'Follow-up visit',
            status: 'no_show',
            scheduled_at: '2026-10-05T14:00:00Z',
          }),
        }),
      ],
    })

    renderApp(`/patients/${ID}`)

    const panel = await findSection('Notes (2)')
    const [general, visit] = await within(panel).findAllByRole('article')
    expect(within(general).getByText('General note')).toBeInTheDocument()
    expect(within(general).getByText('Called about refill.')).toBeInTheDocument()
    expect(
      within(visit).getByText('Visit · Follow-up visit · Oct 5, 2026 · No-show'),
    ).toBeInTheDocument()
  })

  it('shows an empty state', async () => {
    serveDetailPage({ notes: [] })

    renderApp(`/patients/${ID}`)

    expect(await screen.findByText('No notes yet')).toBeInTheDocument()
  })

  it('fails on its own, leaving the summary in place', async () => {
    serveDetailPage({ notes: serverError(), summary: patientSummary({ narrative: ['Fine.'] }) })

    renderApp(`/patients/${ID}`)

    expect(await screen.findByText("Couldn't load notes")).toBeInTheDocument()
    expect(screen.getByText('Fine.')).toBeInTheDocument()
  })
})

/** The card whose heading is `name`. */
async function findSection(name: string) {
  const heading = await screen.findByRole('heading', { name })
  return heading.closest<HTMLElement>('[data-slot="card"]')!
}
