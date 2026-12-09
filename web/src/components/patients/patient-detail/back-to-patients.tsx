import { Link } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'

import { usePatientListStore } from '@/store/patient-list'

/** Returns to the patient list as it was last viewed (page, search, sort). */
export function BackToPatients() {
  const lastSearch = usePatientListStore((state) => state.lastSearch)

  return (
    <Link
      to="/patients"
      search={lastSearch}
      className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
    >
      <ArrowLeft className="size-4" aria-hidden />
      Back to patients
    </Link>
  )
}
