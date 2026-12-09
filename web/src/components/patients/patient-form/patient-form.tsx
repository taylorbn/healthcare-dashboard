import { zodResolver } from '@hookform/resolvers/zod'
import { useBlocker } from '@tanstack/react-router'
import { type FormEvent, useRef, useState } from 'react'
import { type DefaultValues, FormProvider, useForm } from 'react-hook-form'

import type { PatientDetail, PatientWrite } from '@/lib/api/patients'
import { ApiError, validationIssues } from '@/lib/api/errors'
import {
  type PatientFormOutput,
  type PatientFormValues,
  patientFormSchema,
  toPatientWrite,
} from '@/lib/patients/patient-form-schema'
import { patientFieldErrors } from '@/lib/patients/server-errors'

import { FormFooter, type SubmitError } from './form-footer'
import type { LabelListHandle } from './label-list-input'
import { MedicalSection } from './medical-section'
import { PersonalSection } from './personal-section'
import { UnsavedChangesDialog } from './unsaved-changes-dialog'

interface PatientFormProps {
  defaultValues: DefaultValues<PatientFormValues>
  submitLabel: string
  /** Send the request; reject with the `ApiError` on failure. */
  onSubmit: (body: PatientWrite) => Promise<PatientDetail>
  /** Called once the patient is saved (e.g. to navigate away). */
  onSaved: (patient: PatientDetail) => void
  onCancel: () => void
  /** If given, submitting an unchanged form calls this instead of saving. */
  onUnchanged?: () => void
  /** Another action on the page is in progress (e.g. deleting): no saving. */
  disabled?: boolean
  /** True when leaving is expected for another reason (e.g. the patient
   * was just deleted), so unsaved edits don't block it. */
  canLeave?: () => boolean
}

/** Patient create/edit form. Validates on blur and on submit; failures from
 * the server land on their fields or in the footer, never losing input. */
export function PatientForm({
  defaultValues,
  submitLabel,
  onSubmit,
  onSaved,
  onCancel,
  onUnchanged,
  disabled = false,
  canLeave,
}: PatientFormProps) {
  const form = useForm<PatientFormValues, unknown, PatientFormOutput>({
    resolver: zodResolver(patientFormSchema),
    defaultValues,
    mode: 'onTouched',
  })
  const [submitError, setSubmitError] = useState<SubmitError | null>(null)
  const conditionsRef = useRef<LabelListHandle>(null)
  const allergiesRef = useRef<LabelListHandle>(null)
  // Reading `isDirty` subscribes to it, so `form.formState.isDirty` stays
  // current for `save` (which may run after a chip commit changed a list)
  // and for the navigation guard.
  const { isSubmitting } = form.formState
  void form.formState.isDirty

  // Set once leaving is expected (saved, or the patient is gone), so the
  // guard doesn't question our own navigation.
  const releasedRef = useRef(false)
  const hasUnsavedChanges = () => form.formState.isDirty && !releasedRef.current && !canLeave?.()
  const blocker = useBlocker({
    shouldBlockFn: hasUnsavedChanges,
    enableBeforeUnload: hasUnsavedChanges,
    withResolver: true,
  })

  async function save(values: PatientFormOutput) {
    if (onUnchanged && !form.formState.isDirty) {
      onUnchanged()
      return
    }
    try {
      const patient = await onSubmit(toPatientWrite(values))
      releasedRef.current = true
      onSaved(patient)
    } catch (error) {
      showFailure(error)
    }
  }

  function showFailure(error: unknown) {
    const status = error instanceof ApiError ? error.status : -1
    if (status === 422) {
      const { fields, unmapped } = patientFieldErrors(validationIssues(error))
      for (const { name, message } of fields) {
        form.setError(name, { type: 'server', message })
      }
      if (fields.length > 0) form.setFocus(fields[0].name)
      if (unmapped.length > 0) {
        setSubmitError({
          kind: 'rejected',
          message: `The server rejected the form: ${unmapped.join('; ')}`,
        })
      } else if (fields.length === 0) {
        setSubmitError({ kind: 'rejected', message: (error as ApiError).message })
      }
    } else if (status === 0) {
      setSubmitError({ kind: 'network' })
    } else if (status === 404) {
      // Nothing left to save, so nothing to protect.
      releasedRef.current = true
      setSubmitError({ kind: 'gone' })
    } else if (status >= 400 && status < 500) {
      setSubmitError({ kind: 'rejected', message: (error as ApiError).message })
    } else {
      console.error('Saving the patient failed', error)
      setSubmitError({ kind: 'server' })
    }
  }

  async function onFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (form.formState.isSubmitting || disabled) return
    setSubmitError(null)
    // Add text still typed in the chip inputs: a forgotten Enter shouldn't lose it.
    const committed = [conditionsRef, allergiesRef].map((ref) => ref.current?.commit() ?? true)
    if (committed.includes(false)) return
    await form.handleSubmit(save)(event)
  }

  return (
    <FormProvider {...form}>
      <form onSubmit={onFormSubmit} noValidate aria-label="Patient" className="max-w-3xl">
        <fieldset disabled={isSubmitting || disabled} className="min-w-0 space-y-6">
          <PersonalSection />
          <MedicalSection conditionsRef={conditionsRef} allergiesRef={allergiesRef} />
        </fieldset>
        <FormFooter
          submitLabel={submitLabel}
          isSubmitting={isSubmitting}
          disabled={disabled}
          submitError={submitError}
          onCancel={onCancel}
        />
      </form>
      <UnsavedChangesDialog
        open={blocker.status === 'blocked'}
        onStay={() => blocker.reset?.()}
        onLeave={() => blocker.proceed?.()}
      />
    </FormProvider>
  )
}
