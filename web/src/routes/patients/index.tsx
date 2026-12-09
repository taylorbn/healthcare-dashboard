import { createFileRoute, stripSearchParams } from '@tanstack/react-router'

import { PatientList } from '@/components/patients/patient-list'
import { pageTitle } from '@/lib/app'
import { PATIENT_LIST_DEFAULTS, patientListSearchSchema } from '@/lib/patients/search-params'

export const Route = createFileRoute('/patients/')({
  validateSearch: patientListSearchSchema,
  // Keep default values out of the URL: plain /patients rather than
  // /patients?page=1&page_size=10&sort=name&order=asc.
  search: { middlewares: [stripSearchParams(PATIENT_LIST_DEFAULTS)] },
  head: () => ({ meta: [{ title: pageTitle('Patients') }] }),
  component: PatientList,
})
