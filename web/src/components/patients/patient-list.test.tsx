import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'

import type { PatientListItem } from '@/lib/api/patients'
import type { PatientListSearch } from '@/lib/patients/search-params'
import { patientListItem, patientPage } from '@/test/factories'
import { renderApp } from '@/test/render'
import { apiUrl, server } from '@/test/server'

type Page = ReturnType<typeof patientPage>

/** Serve GET /patients and record every request's query params. */
function serveList(
  respond: (params: URLSearchParams) => Page | Response | Promise<Page | Response>,
) {
  const requests: URLSearchParams[] = []
  server.use(
    http.get(apiUrl('/patients'), async ({ request }) => {
      const params = new URL(request.url).searchParams
      requests.push(params)
      const result = await respond(params)
      return result instanceof Response ? result : HttpResponse.json(result)
    }),
  )
  return requests
}

const serveItems = (items: PatientListItem[]) => serveList(() => patientPage(items))

/** The list route's validated search, defaults included (the URL itself
 * omits default values). */
const searchOf = (router: ReturnType<typeof renderApp>['router']) =>
  (router.state.matches.find((match) => match.routeId === '/patients/')?.search ??
    {}) as Partial<PatientListSearch>

const searchBox = () => screen.getByRole('searchbox', { name: 'Search patients by name' })

describe('PatientList', () => {
  it('shows name, age, last visit and status for each patient', async () => {
    serveItems([
      patientListItem({
        first_name: 'Jane',
        last_name: 'Doe',
        age: 41,
        last_visit_at: '2026-03-04T15:00:00Z',
        status: 'inactive',
      }),
      patientListItem({ first_name: 'Sam', last_name: 'Lee', last_visit_at: null }),
    ])

    renderApp('/patients')

    const jane = (await screen.findByRole('link', { name: 'Doe, Jane' })).closest('tr')!
    expect(within(jane).getByText('41')).toBeInTheDocument()
    expect(within(jane).getByText(/Mar 4, 2026/)).toBeInTheDocument()
    expect(within(jane).getByText('Inactive')).toBeInTheDocument()
    const sam = screen.getByRole('link', { name: 'Lee, Sam' }).closest('tr')!
    expect(within(sam).getByText('No visits')).toBeInTheDocument()
  })

  describe('search', () => {
    it('sends one request once typing pauses, not one per keystroke', async () => {
      const requests = serveItems([patientListItem()])
      const { user, router } = renderApp('/patients')
      await screen.findByRole('table')

      await user.type(searchBox(), 'st')

      await waitFor(() => expect(searchOf(router).q).toBe('st'))
      await waitFor(() => expect(requests.at(-1)?.get('q')).toBe('st'))
      expect(requests.map((r) => r.get('q')).filter(Boolean)).toEqual(['st'])
    })

    it('searches immediately on Enter', async () => {
      serveItems([patientListItem()])
      const { user, router } = renderApp('/patients')
      await screen.findByRole('table')

      await user.type(searchBox(), 'jo{Enter}')

      // Well inside the debounce window.
      await waitFor(() => expect(searchOf(router).q).toBe('jo'), { timeout: 150 })
    })

    it('clears on Escape', async () => {
      serveItems([patientListItem()])
      const { user, router } = renderApp('/patients?q=smith')
      await screen.findByRole('table')

      await user.type(searchBox(), '{Escape}')

      expect(searchBox()).toHaveValue('')
      await waitFor(() => expect(searchOf(router).q).toBeUndefined())
    })

    it('keeps the previous results and stays typeable while a search loads', async () => {
      let release!: () => void
      const gate = new Promise<void>((resolve) => (release = resolve))
      const requests = serveList(async (params) => {
        if (params.get('q')) await gate
        return patientPage([patientListItem({ first_name: 'Jane', last_name: 'Doe' })])
      })
      const { user } = renderApp('/patients')
      await screen.findByRole('link', { name: 'Doe, Jane' })

      await user.type(searchBox(), 'do{Enter}')
      await waitFor(() => expect(requests.some((r) => r.get('q') === 'do')).toBe(true))

      expect(screen.getByRole('link', { name: 'Doe, Jane' })).toBeInTheDocument()
      await user.type(searchBox(), 'e')
      expect(searchBox()).toHaveValue('doe')
      release()
    })

    it('highlights the matched part of names', async () => {
      serveItems([patientListItem({ first_name: 'Stella', last_name: 'Adams' })])

      renderApp('/patients?q=st')

      const link = await screen.findByRole('link', { name: 'Adams, Stella' })
      expect(within(link).getByText('St').tagName).toBe('MARK')
    })

    it('offers to clear filters when nothing matches', async () => {
      serveList((params) => patientPage(params.get('q') ? [] : [patientListItem()]))
      const { user, router } = renderApp('/patients?q=zzz')

      expect(await screen.findByText('No patients match “zzz”')).toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: 'Clear filters' }))

      await waitFor(() => expect(searchOf(router).q).toBeUndefined())
      expect(searchBox()).toHaveValue('')
    })
  })

  it('filters by status', async () => {
    const requests = serveItems([patientListItem()])
    const { user, router } = renderApp('/patients')
    await screen.findByRole('table')

    await user.click(screen.getByRole('radio', { name: 'Inactive' }))

    await waitFor(() => expect(searchOf(router).status).toBe('inactive'))
    await waitFor(() => expect(requests.at(-1)?.get('status')).toBe('inactive'))
  })

  it('sorts by a column, toggling direction on repeat clicks', async () => {
    serveItems([patientListItem()])
    const { user, router } = renderApp('/patients')
    const ageHeader = (await screen.findByRole('button', { name: 'Age' })).closest('th')!

    await user.click(within(ageHeader).getByRole('button'))
    await waitFor(() => expect(searchOf(router)).toMatchObject({ sort: 'age', order: 'asc' }))
    expect(ageHeader).toHaveAttribute('aria-sort', 'ascending')

    await user.click(within(ageHeader).getByRole('button'))
    await waitFor(() => expect(searchOf(router)).toMatchObject({ sort: 'age', order: 'desc' }))
    expect(ageHeader).toHaveAttribute('aria-sort', 'descending')
  })

  it('sorts last visit most-recent first on first click', async () => {
    serveItems([patientListItem()])
    const { user, router } = renderApp('/patients')

    await user.click(await screen.findByRole('button', { name: 'Last visit' }))

    await waitFor(() =>
      expect(searchOf(router)).toMatchObject({ sort: 'last_visit', order: 'desc' }),
    )
  })

  describe('pagination', () => {
    const servePages = (total: number) =>
      serveList((params) => {
        const page = Number(params.get('page') ?? 1)
        const pageSize = Number(params.get('page_size') ?? 10)
        const count = Math.max(0, Math.min(pageSize, total - (page - 1) * pageSize))
        return patientPage(
          Array.from({ length: count }, () => patientListItem()),
          { page, page_size: pageSize, total },
        )
      })

    it('moves to the next page', async () => {
      const requests = servePages(30)
      const { user, router } = renderApp('/patients')
      expect(await screen.findByText('Showing 1–10 of 30')).toBeInTheDocument()

      await user.click(screen.getByRole('link', { name: 'Next page' }))

      await waitFor(() => expect(searchOf(router).page).toBe(2))
      expect(await screen.findByText('Showing 11–20 of 30')).toBeInTheDocument()
      expect(requests.at(-1)?.get('page')).toBe('2')
    })

    it('changes page size and returns to the first page', async () => {
      servePages(30)
      const { user, router } = renderApp('/patients?page=2')
      await screen.findByText('Showing 11–20 of 30')

      await user.click(screen.getByRole('combobox', { name: 'Rows per page' }))
      await user.click(await screen.findByRole('option', { name: '25' }))

      await waitFor(() => expect(searchOf(router)).toMatchObject({ page: 1, page_size: 25 }))
    })

    it('moves back to the last page when the URL is past the end', async () => {
      servePages(12)
      const { router } = renderApp('/patients?page=9')

      await waitFor(() => expect(searchOf(router).page).toBe(2))
      expect(await screen.findByText('Showing 11–12 of 12')).toBeInTheDocument()
    })
  })

  it('shows an error with a retry', async () => {
    let calls = 0
    serveList(() => {
      calls += 1
      return calls === 1
        ? HttpResponse.json({ detail: 'Database unavailable' }, { status: 503 })
        : patientPage([patientListItem({ first_name: 'Jane', last_name: 'Doe' })])
    })
    const { user } = renderApp('/patients')

    expect(await screen.findByText('Database unavailable')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByRole('link', { name: 'Doe, Jane' })).toBeInTheDocument()
  })
})
