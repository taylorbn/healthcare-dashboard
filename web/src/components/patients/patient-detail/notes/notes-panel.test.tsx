import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'

import type { Note } from '@/lib/api/notes'
import { serveDetailPage } from '@/test/detail-page'
import { appointment, note, noteAppointment, patientDetail } from '@/test/factories'
import { renderApp } from '@/test/render'
import { apiUrl, server } from '@/test/server'

const ID = patientDetail().id
const PAGE = `/patients/${ID}`

/** A notes endpoint backed by an in-memory list, so writes show up on the
 * next read the way they would against the API. Records request bodies. */
function serveNotesStore(initial: Note[] = []) {
  let notes = [...initial]
  const posted: unknown[] = []
  const deleted: string[] = []

  serveDetailPage({ notes: () => HttpResponse.json(notes) })
  server.use(
    http.get(apiUrl('/patients/:id/summary'), () => {
      return HttpResponse.json({
        patient_id: ID,
        name: 'Jane Doe',
        age: 47,
        blood_type: 'O+',
        mrn: 'MRN100018',
        status: 'active',
        conditions: [],
        allergies: [],
        narrative: [`${notes.length} notes on file.`],
        recent_notes: [],
        note_count: notes.length,
        generator: 'template',
        generated_at: '2026-12-09T15:00:00Z',
      })
    }),
    http.post(apiUrl('/patients/:id/notes'), async ({ request }) => {
      const body = (await request.json()) as { content: string }
      posted.push(body)
      const created = note({ content: body.content, created_at: '2026-12-09T15:00:00Z' })
      notes = [created, ...notes]
      return HttpResponse.json(created, { status: 201 })
    }),
    http.delete(apiUrl('/patients/:id/notes/:noteId'), ({ params }) => {
      deleted.push(params.noteId as string)
      notes = notes.filter((n) => n.id !== params.noteId)
      return new HttpResponse(null, { status: 204 })
    }),
  )
  return { posted, deleted }
}

const composer = () => screen.getByRole('textbox', { name: 'New note' })

describe('adding a note', () => {
  it('saves a general note and refreshes notes and summary', async () => {
    const store = serveNotesStore()
    const { user } = renderApp(PAGE)
    expect(await screen.findByText('0 notes on file.')).toBeInTheDocument()

    await user.type(composer(), '  Called about refill.  ')
    await user.click(screen.getByRole('button', { name: 'Save note' }))

    expect(await screen.findByText('Note saved')).toBeInTheDocument()
    expect(store.posted).toEqual([{ content: 'Called about refill.' }])
    expect(await screen.findByText('Called about refill.')).toBeInTheDocument()
    expect(await screen.findByText('1 notes on file.')).toBeInTheDocument()
    expect(composer()).toHaveValue('')
  })

  it('links the note to a chosen appointment', async () => {
    const visit = appointment({ reason: 'Lab review', scheduled_at: '2026-11-02T14:00:00Z' })
    const store = serveNotesStore()
    serveDetailPage({ notes: () => HttpResponse.json([]), appointments: [visit] })
    const { user } = renderApp(PAGE)

    await user.type(await screen.findByRole('textbox', { name: 'New note' }), 'A1c 6.9.')
    await user.click(screen.getByRole('combobox', { name: 'Link to appointment' }))
    await user.click(await screen.findByRole('option', { name: 'Nov 2, 2026 · Lab review' }))
    await user.click(screen.getByRole('button', { name: 'Save note' }))

    await waitFor(() =>
      expect(store.posted).toEqual([{ content: 'A1c 6.9.', appointment_id: visit.id }]),
    )
  })

  it('saves with Ctrl+Enter', async () => {
    const store = serveNotesStore()
    const { user } = renderApp(PAGE)

    await user.type(await screen.findByRole('textbox', { name: 'New note' }), 'Quick note.')
    await user.keyboard('{Control>}{Enter}{/Control}')

    await waitFor(() => expect(store.posted).toEqual([{ content: 'Quick note.' }]))
  })

  it('keeps the draft and explains when saving fails', async () => {
    serveNotesStore()
    server.use(
      http.post(apiUrl('/patients/:id/notes'), () =>
        HttpResponse.json({ detail: "Appointment can't be linked to this note" }, { status: 422 }),
      ),
    )
    const { user } = renderApp(PAGE)

    await user.type(await screen.findByRole('textbox', { name: 'New note' }), 'Keep me.')
    await user.click(screen.getByRole('button', { name: 'Save note' }))

    expect(await screen.findByText("Couldn't save the note")).toBeInTheDocument()
    expect(screen.getByText("Appointment can't be linked to this note")).toBeInTheDocument()
    expect(composer()).toHaveValue('Keep me.')
  })

  it("won't save blank or over-long notes", async () => {
    serveNotesStore()
    const { user } = renderApp(PAGE)
    const save = async () => screen.findByRole('button', { name: 'Save note' })

    await user.type(await screen.findByRole('textbox', { name: 'New note' }), '   ')
    expect(await save()).toBeDisabled()

    await user.clear(composer())
    await user.click(composer())
    await user.paste('x'.repeat(5001))
    expect(await save()).toBeDisabled()
    expect(screen.getByText('5,001 / 5,000')).toBeInTheDocument()
  })
})

describe('appointment picker', () => {
  it('offers only linkable appointments', async () => {
    serveNotesStore()
    serveDetailPage({
      notes: () => HttpResponse.json([]),
      appointments: [
        appointment({ reason: 'Upcoming', linkable: false }),
        appointment({ reason: 'Missed', status: 'no_show' }),
      ],
    })
    const { user } = renderApp(PAGE)

    await user.click(await screen.findByRole('combobox', { name: 'Link to appointment' }))

    const options = (await screen.findAllByRole('option')).map((option) => option.textContent)
    expect(options).toEqual(['None (general note)', 'Nov 2, 2026 · Missed · No-show'])
  })

  it('explains when there is nothing to link', async () => {
    serveNotesStore()
    renderApp(PAGE)

    const picker = await screen.findByRole('combobox', { name: 'Link to appointment' })
    await waitFor(() => expect(picker).toHaveTextContent('No past appointments'))
    expect(picker).toBeDisabled()
  })
})

describe('deleting a note', () => {
  const existing = () =>
    note({
      content: 'Delete me.',
      appointment: noteAppointment(),
      created_at: '2026-11-02T15:00:00Z',
    })

  it('does nothing when cancelled', async () => {
    const store = serveNotesStore([existing()])
    const { user } = renderApp(PAGE)

    await user.click(await screen.findByRole('button', { name: /Delete note from/ }))
    const dialog = await screen.findByRole('alertdialog')
    expect(within(dialog).getByText('Delete me.')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))

    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
    expect(store.deleted).toEqual([])
    expect(screen.getByText('Delete me.')).toBeInTheDocument()
  })

  it('deletes after confirmation', async () => {
    const target = existing()
    const store = serveNotesStore([target])
    const { user } = renderApp(PAGE)

    await user.click(await screen.findByRole('button', { name: /Delete note from/ }))
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Delete' }),
    )

    expect(await screen.findByText('Note deleted')).toBeInTheDocument()
    expect(store.deleted).toEqual([target.id])
    expect(await screen.findByText('No notes yet')).toBeInTheDocument()
  })

  it('treats a note already deleted elsewhere as deleted', async () => {
    serveNotesStore([existing()])
    server.use(
      http.delete(apiUrl('/patients/:id/notes/:noteId'), () =>
        HttpResponse.json({ detail: 'Note not found' }, { status: 404 }),
      ),
    )
    const { user } = renderApp(PAGE)

    await user.click(await screen.findByRole('button', { name: /Delete note from/ }))
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Delete' }),
    )

    expect(await screen.findByText('Note deleted')).toBeInTheDocument()
  })
})
