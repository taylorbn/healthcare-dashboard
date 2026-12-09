import { screen, waitFor, within } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'

import type { PatientWrite } from '@/lib/api/patients'
import { serveDetailPage, serverError } from '@/test/detail-page'
import { patientDetail, patientPage } from '@/test/factories'
import { renderApp } from '@/test/render'
import { apiUrl, server } from '@/test/server'

const CREATED = patientDetail({ id: '0b5c6f1e-7a53-4a6e-9a8f-1d2e3f4a5b6c' })

/** Fill every required field with valid values. */
async function fillRequired(user: UserEvent) {
  await user.type(await screen.findByLabelText('First name'), 'Jane')
  await user.type(screen.getByLabelText('Last name'), 'Doe')
  await user.type(screen.getByLabelText('Date of birth'), '1979-01-02')
  await user.type(screen.getByLabelText('Phone'), '518 555 0142')
  await user.type(screen.getByLabelText('Email'), 'jdoe@example.com')
  await user.type(screen.getByLabelText('Street address'), '1 Oak Ave')
  await user.type(screen.getByLabelText('City'), 'Albany')
  await user.click(screen.getByRole('combobox', { name: 'State' }))
  await user.click(await screen.findByRole('option', { name: 'NY — New York' }))
  await user.type(screen.getByLabelText('ZIP code'), '12203')
}

const save = (user: UserEvent) => user.click(screen.getByRole('button', { name: 'Create patient' }))

/** Answer POST /patients with `respond`, recording each request body. */
function servePost(respond: () => Response = () => HttpResponse.json(CREATED, { status: 201 })) {
  const bodies: PatientWrite[] = []
  server.use(
    http.post(apiUrl('/patients'), async ({ request }) => {
      bodies.push((await request.json()) as PatientWrite)
      return respond()
    }),
  )
  return bodies
}

const validationError = (...detail: object[]) => HttpResponse.json({ detail }, { status: 422 })

describe('new patient', () => {
  it('is linked from the patient list', async () => {
    server.use(http.get(apiUrl('/patients'), () => HttpResponse.json(patientPage([]))))
    const { user, router } = renderApp('/patients')

    await user.click(await screen.findByRole('link', { name: 'New patient' }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/patients/new'))
    expect(await screen.findByRole('heading', { name: 'New patient' })).toBeInTheDocument()
    const breadcrumbs = screen.getByRole('navigation', { name: 'breadcrumb' })
    expect(within(breadcrumbs).getByText('New patient')).toHaveAttribute('aria-current', 'page')
  })

  it('creates the patient and opens their page', async () => {
    const bodies = servePost()
    serveDetailPage({ patient: CREATED })
    const { user, router } = renderApp('/patients/new')

    await fillRequired(user)
    await user.type(screen.getByLabelText('First name'), '  ') // trailing spaces are trimmed
    await user.type(screen.getByLabelText('Conditions'), 'Asthma{Enter}')
    await user.type(screen.getByLabelText('Allergies'), 'Latex{Enter}')
    await user.click(screen.getByRole('radio', { name: 'Inactive' }))
    await save(user)

    await waitFor(() => expect(router.state.location.pathname).toBe(`/patients/${CREATED.id}`))
    expect(bodies).toEqual([
      {
        first_name: 'Jane',
        last_name: 'Doe',
        date_of_birth: '1979-01-02',
        phone: '(518) 555-0142', // reformatted on blur
        email: 'jdoe@example.com',
        address: '1 Oak Ave',
        city: 'Albany',
        state: 'NY',
        zip_code: '12203',
        blood_type: 'unknown',
        status: 'inactive',
        conditions: ['Asthma'],
        allergies: ['Latex'],
      },
    ])
    expect(await screen.findByText('Patient created')).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Jane Doe' })).toBeInTheDocument()
  })

  it('shows client errors without sending anything, focusing the first', async () => {
    const bodies = servePost()
    const { user } = renderApp('/patients/new')
    await screen.findByLabelText('First name')

    await save(user)

    expect(await screen.findByText('Enter a first name')).toBeInTheDocument()
    expect(screen.getByText('Choose a state')).toBeInTheDocument()
    expect(screen.getByText('Enter a ZIP code')).toBeInTheDocument()
    expect(screen.getByLabelText('First name')).toHaveFocus()
    expect(screen.getByLabelText('First name')).toHaveAttribute('aria-invalid', 'true')
    expect(bodies).toHaveLength(0)
  })

  it('validates a field when it loses focus', async () => {
    const { user } = renderApp('/patients/new')

    await user.type(await screen.findByLabelText('Phone'), '555-0142')
    await user.tab()

    expect(await screen.findByText('Enter a 10-digit US phone number')).toBeInTheDocument()
  })

  it('puts server validation errors on their fields, keeping the input', async () => {
    servePost(() =>
      validationError({
        loc: ['body', 'email'],
        type: 'value_error',
        msg: 'value is not a valid email address: The domain name example.invalid does not exist.',
      }),
    )
    const { user } = renderApp('/patients/new')
    await fillRequired(user)

    await save(user)

    expect(await screen.findByText('Enter a valid email address')).toBeInTheDocument()
    const email = screen.getByLabelText('Email')
    expect(email).toHaveFocus()
    expect(email).toHaveValue('jdoe@example.com')
    expect(screen.getByLabelText('First name')).toHaveValue('Jane')

    await user.type(email, 'm')

    await waitFor(() =>
      expect(screen.queryByText('Enter a valid email address')).not.toBeInTheDocument(),
    )
  })

  it('reports server errors it cannot place on a field', async () => {
    servePost(() =>
      validationError({
        loc: ['body', 'mrn'],
        type: 'extra_forbidden',
        msg: 'Extra inputs are not permitted',
      }),
    )
    const { user } = renderApp('/patients/new')
    await fillRequired(user)

    await save(user)

    expect(
      await screen.findByText(/The server rejected the form: mrn: Extra inputs are not permitted/),
    ).toBeInTheDocument()
  })

  it('keeps the input after a network failure, and saves on retry', async () => {
    let attempts = 0
    servePost(() => {
      attempts += 1
      return attempts === 1 ? HttpResponse.error() : HttpResponse.json(CREATED, { status: 201 })
    })
    serveDetailPage({ patient: CREATED })
    const { user, router } = renderApp('/patients/new')
    await fillRequired(user)

    await save(user)

    expect(await screen.findByText("Couldn't reach the server")).toBeInTheDocument()
    expect(screen.getByLabelText('Last name')).toHaveValue('Doe')
    expect(router.state.location.pathname).toBe('/patients/new')

    await save(user)

    await waitFor(() => expect(router.state.location.pathname).toBe(`/patients/${CREATED.id}`))
    expect(attempts).toBe(2)
  })

  it('reports a server failure', async () => {
    servePost(() => serverError())
    const { user } = renderApp('/patients/new')
    await fillRequired(user)

    await save(user)

    expect(await screen.findByText('Something went wrong on the server')).toBeInTheDocument()
  })
})

describe('conditions and allergies input', () => {
  const chips = (name: string) =>
    within(screen.getByRole('list', { name }))
      .queryAllByRole('listitem')
      .map((li) => li.textContent)

  it('adds with Enter or comma and removes with × or Backspace', async () => {
    const { user } = renderApp('/patients/new')
    const input = await screen.findByLabelText('Conditions')

    await user.type(input, 'Asthma{Enter}Hypertension,Gout{Enter}')
    expect(chips('Added conditions')).toEqual(['Asthma', 'Hypertension', 'Gout'])

    await user.click(screen.getByRole('button', { name: 'Remove Hypertension' }))
    expect(chips('Added conditions')).toEqual(['Asthma', 'Gout'])

    await user.type(input, '{Backspace}')
    expect(chips('Added conditions')).toEqual(['Asthma'])
  })

  it('refuses case-insensitive duplicates', async () => {
    const { user } = renderApp('/patients/new')
    const input = await screen.findByLabelText('Allergies')

    await user.type(input, 'Latex{Enter} latex {Enter}')

    expect(chips('Added allergies')).toEqual(['Latex'])
    expect(screen.getByText('Already listed')).toBeInTheDocument()
  })

  it('adds text still being typed when the form is submitted', async () => {
    const bodies = servePost()
    serveDetailPage({ patient: CREATED })
    const { user } = renderApp('/patients/new')
    await fillRequired(user)

    await user.type(screen.getByLabelText('Allergies'), 'Penicillin')
    await save(user)

    await waitFor(() => expect(bodies).toHaveLength(1))
    expect(bodies[0].allergies).toEqual(['Penicillin'])
  })
})
