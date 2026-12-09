import { Link } from '@tanstack/react-router'
import { AlertCircle, LoaderCircle } from 'lucide-react'

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { usePatientListStore } from '@/store/patient-list'

/** A failure that isn't about one field, shown until the next attempt. */
export type SubmitError =
  | { kind: 'network' }
  | { kind: 'server' }
  | { kind: 'gone' }
  | { kind: 'rejected'; message: string }

interface FormFooterProps {
  submitLabel: string
  isSubmitting: boolean
  /** Saving isn't possible right now (another action is in progress). */
  disabled?: boolean
  submitError: SubmitError | null
  onCancel: () => void
}

/** Sticky actions bar: the submit outcome sits next to the button that caused it. */
export function FormFooter({
  submitLabel,
  isSubmitting,
  disabled = false,
  submitError,
  onCancel,
}: FormFooterProps) {
  return (
    <div className="sticky bottom-0 z-10 -mx-1 border-t bg-background/95 px-1 py-4 backdrop-blur supports-[backdrop-filter]:bg-background/80">
      {submitError && <SubmitErrorAlert error={submitError} />}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={isSubmitting || disabled || submitError?.kind === 'gone'}>
          {isSubmitting && <LoaderCircle className="animate-spin" aria-hidden />}
          {submitLabel}
        </Button>
      </div>
    </div>
  )
}

function SubmitErrorAlert({ error }: { error: SubmitError }) {
  const lastSearch = usePatientListStore((state) => state.lastSearch)

  const content = {
    network: {
      title: "Couldn't reach the server",
      body: "Your changes haven't been saved. Check your connection and try again.",
    },
    server: {
      title: 'Something went wrong on the server',
      body: "Your changes haven't been saved. Try again in a moment.",
    },
    gone: {
      title: 'This patient no longer exists',
      body: (
        <>
          They may have been deleted.{' '}
          <Link to="/patients" search={lastSearch} className="underline underline-offset-4">
            Go to the patient list
          </Link>
        </>
      ),
    },
    rejected: {
      title: "The changes couldn't be saved",
      body: error.kind === 'rejected' ? error.message : '',
    },
  }[error.kind]

  return (
    <Alert variant="destructive" className="mb-3">
      <AlertCircle aria-hidden />
      <AlertTitle>{content.title}</AlertTitle>
      <AlertDescription>{content.body}</AlertDescription>
    </Alert>
  )
}
