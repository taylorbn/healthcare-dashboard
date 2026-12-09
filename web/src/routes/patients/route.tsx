import { createFileRoute } from '@tanstack/react-router'

import { usePatientListStore } from '@/store/patient-list'

/** Layout for /patients/*: contributes the "Patients" breadcrumb to the list
 * and to every patient's page, linking back to the list as last viewed.
 * Renders its child route as-is. */
export const Route = createFileRoute('/patients')({
  staticData: {
    crumb: 'Patients',
    crumbSearch: () => usePatientListStore.getState().lastSearch,
  },
})
