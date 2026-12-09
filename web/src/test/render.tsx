import { QueryClientProvider } from '@tanstack/react-query'
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router'
import { render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { createQueryClient } from '@/lib/query-client'
import { createAppRouter } from '@/router'

/** Render the whole app (shell + routes) at `path`, with a fresh cache and
 * in-memory history. Use `findBy*` queries: routes load asynchronously. */
export function renderApp(path = '/') {
  const queryClient = createQueryClient()
  // Fail fast: retries would only slow down error-state tests.
  queryClient.setDefaultOptions({
    queries: { ...queryClient.getDefaultOptions().queries, retry: false },
  })
  const router = createAppRouter(queryClient, createMemoryHistory({ initialEntries: [path] }))
  const user = userEvent.setup()

  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )

  return { router, queryClient, user }
}
