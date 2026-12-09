import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'

import type { PatientDetail } from '@/lib/api/patients'
import { patientListItem, patientPage } from '@/test/factories'
import { renderApp } from '@/test/render'
import { apiUrl, server } from '@/test/server'

const ID = '6001aa9f-b076-4758-ada0-6b8f2de0e60b'

function patientDetail(overrides: Partial<PatientDetail> = {}): PatientDetail {
  return {
    id: ID,
    mrn: 'MRN100018',
    first_name: 'Jane',
    last_name: 'Doe',
    date_of_birth: '1979-01-02',
    age: 47,
    phone: '(919) 555-0142',
    email: 'jdoe@example.com',
    address: '1 Oak Ave',
    city: 'Raleigh',
    state: 'NC',
    zip_code: '27601',
    blood_type: 'O+',
    status: 'active',
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    last_visit_at: null,
    conditions: [{ id: 'c1', label: 'Asthma' }],
    allergies: [],
    ...overrides,
  }
}

const servePatient = (respond: () => Response) =>
  server.use(http.get(apiUrl('/patients/:id'), respond))

describe('patient detail route', () => {
  it('shows the patient, with breadcrumb and title', async () => {
    servePatient(() => HttpResponse.json(patientDetail()))

    renderApp(`/patients/${ID}`)

    expect(await screen.findByRole('heading', { name: 'Jane Doe' })).toBeInTheDocument()
    expect(screen.getByText('47 years · MRN100018')).toBeInTheDocument()
    expect(screen.getByText('Jan 2, 1979')).toBeInTheDocument()
    expect(screen.getByText('Asthma')).toBeInTheDocument()
    expect(screen.getByText('None recorded')).toBeInTheDocument()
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
    let calls = 0
    servePatient(() => {
      calls += 1
      return calls === 1
        ? HttpResponse.json({ detail: 'Database unavailable' }, { status: 503 })
        : HttpResponse.json(patientDetail())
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
    servePatient(() => HttpResponse.json(patientDetail()))
    const { user, router } = renderApp('/patients?q=do&page=2&sort=age')

    await user.click(await screen.findByRole('link', { name: 'Doe, Jane' }))
    await user.click(await screen.findByRole('link', { name: 'Back to patients' }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/patients'))
    expect(router.state.location.search).toMatchObject({ q: 'do', page: 2, sort: 'age' })
  })
})
