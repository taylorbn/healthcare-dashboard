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

describe('edit patient', () => {
  const PATIENT = patientDetail({
    conditions: [{ id: 'c1', label: 'Asthma' }],
    allergies: [{ id: 'a1', label: 'Latex' }],
  })
  const editPath = `/patients/${PATIENT.id}/edit`

  /** Answer PUT /patients/:id with `respond`, recording each request body. */
  function servePut(
    respond: (body: PatientWrite) => Response = (body) =>
      HttpResponse.json({ ...PATIENT, ...body, conditions: [], allergies: [] }),
  ) {
    const bodies: PatientWrite[] = []
    server.use(
      http.put(apiUrl('/patients/:id'), async ({ request }) => {
        const body = (await request.json()) as PatientWrite
        bodies.push(body)
        return respond(body)
      }),
    )
    return bodies
  }

  /** Serve the detail page; count GET /patients/:id. */
  function servePatient(patient = PATIENT) {
    serveDetailPage({ patient })
    const gets = { count: 0 }
    server.use(
      http.get(apiUrl('/patients/:id'), () => {
        gets.count += 1
        return HttpResponse.json(patient)
      }),
    )
    return gets
  }

  it('opens from the patient page, prefilled', async () => {
    servePatient()
    const { user, router } = renderApp(`/patients/${PATIENT.id}`)

    await user.click(await screen.findByRole('link', { name: 'Edit' }))

    await waitFor(() => expect(router.state.location.pathname).toBe(editPath))
    expect(await screen.findByLabelText('First name')).toHaveValue('Jane')
    expect(screen.getByLabelText('Date of birth')).toHaveValue('1979-01-02')
    expect(screen.getByRole('combobox', { name: 'State' })).toHaveTextContent('NY — New York')
    expect(screen.getByRole('radio', { name: 'Active' })).toBeChecked()
    expect(screen.getByRole('button', { name: 'Remove Asthma' })).toBeInTheDocument()
    expect(screen.getByText('MRN100018')).toBeInTheDocument()
    const breadcrumbs = screen.getByRole('navigation', { name: 'breadcrumb' })
    expect(within(breadcrumbs).getByRole('link', { name: 'Jane Doe' })).toBeInTheDocument()
    expect(within(breadcrumbs).getByText('Edit')).toHaveAttribute('aria-current', 'page')
  })

  it('reloads the patient rather than editing a cached copy', async () => {
    servePatient()
    const { user } = renderApp(`/patients/${PATIENT.id}`)
    await screen.findByRole('heading', { name: 'Jane Doe' })
    // Someone else renames her after the detail page loaded.
    server.use(
      http.get(apiUrl('/patients/:id'), () =>
        HttpResponse.json({ ...PATIENT, first_name: 'Janet' }),
      ),
    )

    await user.click(screen.getByRole('link', { name: 'Edit' }))

    expect(await screen.findByLabelText('First name')).toHaveValue('Janet')
  })

  it('saves the full record and shows it without reloading', async () => {
    const gets = servePatient()
    const bodies = servePut()
    const { user, router } = renderApp(editPath)
    const firstName = await screen.findByLabelText('First name')

    await user.clear(firstName)
    await user.type(firstName, 'Janet')
    await user.click(screen.getByRole('button', { name: 'Remove Asthma' }))
    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    await waitFor(() => expect(router.state.location.pathname).toBe(`/patients/${PATIENT.id}`))
    expect(bodies).toEqual([
      {
        first_name: 'Janet',
        last_name: 'Doe',
        date_of_birth: '1979-01-02',
        phone: '(518) 555-0142',
        email: 'jdoe@example.com',
        address: '1 Oak Ave',
        city: 'Albany',
        state: 'NY',
        zip_code: '12203',
        blood_type: 'O+',
        status: 'active',
        conditions: [],
        allergies: ['Latex'],
      },
    ])
    expect(screen.getByRole('heading', { name: 'Janet Doe' })).toBeInTheDocument()
    expect(await screen.findByText('Changes saved')).toBeInTheDocument()
    expect(gets.count).toBe(1) // the edit page's load only: the saved record came from the PUT
  })

  it('goes back without a request when nothing changed', async () => {
    servePatient()
    const bodies = servePut()
    const { user, router } = renderApp(editPath)
    await screen.findByLabelText('First name')

    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    await waitFor(() => expect(router.state.location.pathname).toBe(`/patients/${PATIENT.id}`))
    expect(bodies).toHaveLength(0)
  })

  it('goes back on cancel', async () => {
    servePatient()
    const { user, router } = renderApp(editPath)

    await user.click(await screen.findByRole('button', { name: 'Cancel' }))

    await waitFor(() => expect(router.state.location.pathname).toBe(`/patients/${PATIENT.id}`))
  })

  it('says so when the patient was deleted meanwhile', async () => {
    servePatient()
    servePut(() => HttpResponse.json({ detail: 'Patient not found' }, { status: 404 }))
    const { user } = renderApp(editPath)
    await user.type(await screen.findByLabelText('City'), 'x')

    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(await screen.findByText('This patient no longer exists')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Go to the patient list' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled()
  })

  it('shows not found for a patient that does not exist', async () => {
    server.use(
      http.get(apiUrl('/patients/:id'), () =>
        HttpResponse.json({ detail: 'Patient not found' }, { status: 404 }),
      ),
    )

    renderApp(editPath)

    expect(await screen.findByText('Patient not found')).toBeInTheDocument()
  })
})

describe('unsaved changes', () => {
  const dialog = () => screen.queryByRole('alertdialog', { name: 'Discard unsaved changes?' })

  it('asks before leaving a changed form, and stays if asked to', async () => {
    const { user, router } = renderApp('/patients/new')
    await user.type(await screen.findByLabelText('First name'), 'Jane')

    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    await user.click(await screen.findByRole('button', { name: 'Keep editing' }))

    await waitFor(() => expect(dialog()).not.toBeInTheDocument())
    expect(router.state.location.pathname).toBe('/patients/new')
    expect(screen.getByLabelText('First name')).toHaveValue('Jane')
  })

  it('leaves when the changes are discarded', async () => {
    server.use(http.get(apiUrl('/patients'), () => HttpResponse.json(patientPage([]))))
    const { user, router } = renderApp('/patients/new')
    await user.type(await screen.findByLabelText('Conditions'), 'Asthma{Enter}')

    const nav = screen.getByRole('navigation', { name: 'Main' })
    await user.click(within(nav).getByRole('link', { name: 'Patients' }))
    await user.click(await screen.findByRole('button', { name: 'Discard' }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/patients'))
  })

  it('lets an untouched form go without asking', async () => {
    server.use(http.get(apiUrl('/patients'), () => HttpResponse.json(patientPage([]))))
    const { user, router } = renderApp('/patients/new')

    await user.click(await screen.findByRole('button', { name: 'Cancel' }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/patients'))
    expect(dialog()).not.toBeInTheDocument()
  })

  it('does not ask after a successful save', async () => {
    servePost()
    serveDetailPage({ patient: CREATED })
    const { user, router } = renderApp('/patients/new')
    await fillRequired(user)

    await save(user)

    await waitFor(() => expect(router.state.location.pathname).toBe(`/patients/${CREATED.id}`))
    expect(dialog()).not.toBeInTheDocument()
  })
})

describe('delete patient', () => {
  const PATIENT = patientDetail()
  const editPath = `/patients/${PATIENT.id}/edit`

  /** Answer DELETE /patients/:id with `respond`, counting requests. */
  function serveDelete(respond: () => Response = () => new HttpResponse(null, { status: 204 })) {
    const calls = { count: 0 }
    server.use(
      http.delete(apiUrl('/patients/:id'), () => {
        calls.count += 1
        return respond()
      }),
      http.get(apiUrl('/patients'), () => HttpResponse.json(patientPage([]))),
    )
    return calls
  }

  const openDialog = async (user: UserEvent) => {
    await user.click(await screen.findByRole('button', { name: 'Delete patient' }))
    return screen.findByRole('alertdialog', { name: 'Delete Jane Doe?' })
  }

  it('does nothing when cancelled', async () => {
    serveDetailPage({ patient: PATIENT })
    const calls = serveDelete()
    const { user, router } = renderApp(editPath)

    const dialog = await openDialog(user)
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))

    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
    expect(calls.count).toBe(0)
    expect(router.state.location.pathname).toBe(editPath)
  })

  it('deletes and returns to the list, without asking about unsaved edits', async () => {
    serveDetailPage({ patient: PATIENT })
    const calls = serveDelete()
    const { user, router } = renderApp(editPath)
    await user.type(await screen.findByLabelText('City'), ' Heights') // unsaved edit

    const dialog = await openDialog(user)
    expect(within(dialog).getByText(/MRN100018 will no longer appear/)).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Delete patient' }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/patients'))
    expect(calls.count).toBe(1)
    expect(await screen.findByText('Patient deleted')).toBeInTheDocument()
    expect(screen.queryByText('Discard unsaved changes?')).not.toBeInTheDocument()
  })

  it('forgets the cached patient, so its page now shows not found', async () => {
    serveDetailPage({ patient: PATIENT })
    serveDelete()
    const { user, router } = renderApp(editPath)
    const dialog = await openDialog(user)
    await user.click(within(dialog).getByRole('button', { name: 'Delete patient' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/patients'))
    server.use(
      http.get(apiUrl('/patients/:id'), () =>
        HttpResponse.json({ detail: 'Patient not found' }, { status: 404 }),
      ),
    )

    await router.navigate({ to: '/patients/$patientId', params: { patientId: PATIENT.id } })

    expect(await screen.findByText('Patient not found')).toBeInTheDocument()
  })

  it('treats an already-deleted patient as deleted', async () => {
    serveDetailPage({ patient: PATIENT })
    serveDelete(() => HttpResponse.json({ detail: 'Patient not found' }, { status: 404 }))
    const { user, router } = renderApp(editPath)

    const dialog = await openDialog(user)
    await user.click(within(dialog).getByRole('button', { name: 'Delete patient' }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/patients'))
  })

  it('keeps the dialog open and explains a failure', async () => {
    serveDetailPage({ patient: PATIENT })
    serveDelete(() => serverError())
    const { user, router } = renderApp(editPath)

    const dialog = await openDialog(user)
    await user.click(within(dialog).getByRole('button', { name: 'Delete patient' }))

    expect(await screen.findByText("Couldn't delete the patient")).toBeInTheDocument()
    expect(screen.getByRole('alertdialog')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe(editPath)
  })
})
