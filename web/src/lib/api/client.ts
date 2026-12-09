import createClient from 'openapi-fetch'

import type { paths } from './schema'

export const API_BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:8000'

export const apiClient = createClient<paths>({
  baseUrl: API_BASE_URL,
  // Resolve `fetch` per request instead of capturing it at import time, so
  // anything that wraps the global later (MSW in tests, monitoring) applies.
  fetch: (request) => globalThis.fetch(request),
})
