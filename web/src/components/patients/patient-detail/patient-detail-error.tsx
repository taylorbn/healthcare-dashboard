import { type ErrorComponentProps, useRouter } from '@tanstack/react-router'

import { ErrorState } from '@/components/common/error-state'

import { BackToPatients } from './back-to-patients'

export function PatientDetailError({ error }: ErrorComponentProps) {
  const router = useRouter()

  return (
    <>
      <BackToPatients />
      <ErrorState
        title="Couldn't load this patient"
        message={error instanceof Error ? error.message : 'Unknown error'}
        onRetry={() => void router.invalidate()}
      />
    </>
  )
}
