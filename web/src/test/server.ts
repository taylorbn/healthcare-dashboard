import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'

import { API_BASE_URL } from '@/lib/api/client'

/** Build a full API URL for an MSW handler, e.g. `apiUrl('/patients')`. */
export const apiUrl = (path: string) => `${API_BASE_URL}${path}`

/** Requests every page makes (the header's API status). Tests add the
 * responses they actually rely on with `server.use(...)`. */
const baseline = [http.get(apiUrl('/health'), () => HttpResponse.json({ status: 'ok' }))]

export const server = setupServer(...baseline)
