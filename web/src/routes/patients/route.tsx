import { createFileRoute } from '@tanstack/react-router'

/** Layout for /patients/*: contributes the "Patients" breadcrumb to the list
 * and to every patient's page. Renders its child route as-is. */
export const Route = createFileRoute('/patients')({
  staticData: { crumb: 'Patients' },
})
