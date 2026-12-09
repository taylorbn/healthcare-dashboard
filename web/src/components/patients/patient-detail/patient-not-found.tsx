import { UserX } from 'lucide-react'

import { EmptyState } from '@/components/common/empty-state'

import { BackToPatients } from './back-to-patients'

export function PatientNotFound() {
  return (
    <>
      <BackToPatients />
      <EmptyState
        icon={UserX}
        title="Patient not found"
        description="This patient doesn't exist or has been removed."
      />
    </>
  )
}
