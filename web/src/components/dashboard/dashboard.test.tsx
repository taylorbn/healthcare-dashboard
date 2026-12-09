import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'

import { patientListItem, patientPage } from '@/test/factories'
import { renderApp } from '@/test/render'
import { apiUrl, server } from '@/test/server'

const summary = {
  total_patients: 12,
  active_patients: 9,
  inactive_patients: 3,
  upcoming_appointments_7d: 4,
  overdue_patients: 2,
}

function serveDashboard({
  summaryResponse = () => HttpResponse.json(summary),
  recent = [] as ReturnType<typeof patientListItem>[],
} = {}) {
  const listRequests: URLSearchParams[] = []
  server.use(
    http.get(apiUrl('/dashboard/summary'), summaryResponse),
    http.get(apiUrl('/patients'), ({ request }) => {
      listRequests.push(new URL(request.url).searchParams)
      return HttpResponse.json(patientPage(recent))
    }),
  )
  return listRequests
}

describe('dashboard', () => {
  it('shows the summary figures', async () => {
    serveDashboard()

    renderApp('/')

    const tiles = await screen.findByRole('region', { name: 'Summary' })
    for (const [label, value] of [
      ['Active patients', '9'],
      ['Inactive patients', '3'],
      ['Upcoming visits', '4'],
      ['Overdue for a visit', '2'],
    ]) {
      expect(within(tiles).getByText(label).closest('[data-slot="card"]')).toHaveTextContent(value)
    }
    expect(within(tiles).getByText('of 12 total')).toBeInTheDocument()
    await waitFor(() => expect(document.title).toBe('Dashboard · Patient Manager'))
  })

  it('links a status tile to the filtered patient list', async () => {
    serveDashboard()
    const { user, router } = renderApp('/')

    await user.click(await screen.findByRole('link', { name: /Inactive patients/ }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/patients'))
    expect(router.state.location.search).toMatchObject({ status: 'inactive' })
  })

  it('shows an error with a retry when the summary fails', async () => {
    let calls = 0
    serveDashboard({
      summaryResponse: () => {
        calls += 1
        return calls === 1
          ? HttpResponse.json({ detail: 'Database unavailable' }, { status: 503 })
          : HttpResponse.json(summary)
      },
    })
    const { user } = renderApp('/')

    expect(await screen.findByText('Database unavailable')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByRole('region', { name: 'Summary' })).toBeInTheDocument()
  })

  describe('recently seen', () => {
    it('lists patients by most recent visit, leaving out those never seen', async () => {
      const requests = serveDashboard({
        recent: [
          patientListItem({
            first_name: 'Jane',
            last_name: 'Doe',
            last_visit_at: '2026-03-04T15:00:00Z',
          }),
          patientListItem({ first_name: 'Sam', last_name: 'Lee', last_visit_at: null }),
        ],
      })

      renderApp('/')

      expect(await screen.findByRole('link', { name: 'Jane Doe' })).toBeInTheDocument()
      expect(screen.queryByRole('link', { name: 'Sam Lee' })).not.toBeInTheDocument()
      expect(requests[0].get('sort')).toBe('last_visit')
      expect(requests[0].get('order')).toBe('desc')
    })

    it('says so when nobody has been seen', async () => {
      serveDashboard({ recent: [patientListItem({ last_visit_at: null })] })

      renderApp('/')

      expect(await screen.findByText('No visits recorded yet')).toBeInTheDocument()
    })
  })
})
