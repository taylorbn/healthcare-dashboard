import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'

import { renderApp } from '@/test/render'
import { apiUrl, server } from '@/test/server'

const mainNav = () => screen.getByRole('navigation', { name: 'Main' })
const findMainNav = () => screen.findByRole('navigation', { name: 'Main' })

describe('app shell', () => {
  it('renders unknown URLs as a 404 inside the shell', async () => {
    renderApp('/no-such-page')

    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
    // Navigation stays available.
    expect(within(mainNav()).getByRole('link', { name: 'Patients' })).toBeInTheDocument()
  })

  it('marks the current section in the nav, breadcrumbs and title', async () => {
    renderApp('/patients')

    expect(within(await findMainNav()).getByRole('link', { name: 'Patients' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    const breadcrumbs = screen.getByRole('navigation', { name: 'breadcrumb' })
    expect(within(breadcrumbs).getByText('Patients')).toHaveAttribute('aria-current', 'page')
    await waitFor(() => expect(document.title).toBe('Patients · Patient Manager'))
  })

  it('navigates between sections from the sidebar', async () => {
    const { user, router } = renderApp('/')

    await user.click(within(await findMainNav()).getByRole('link', { name: 'Patients' }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/patients'))
  })

  it('reports an unreachable API in the header', async () => {
    server.use(http.get(apiUrl('/health'), () => HttpResponse.error()))

    renderApp('/')

    expect(await screen.findByText('API unreachable')).toBeInTheDocument()
  })

  it('reports a healthy API in the header', async () => {
    renderApp('/')

    expect(await screen.findByText('API connected')).toBeInTheDocument()
  })
})
