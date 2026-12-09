import type { ReactNode } from 'react'
import type { FieldError as FormFieldError } from 'react-hook-form'

import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'

interface FormFieldProps {
  id: string
  label: string
  description?: ReactNode
  error?: FormFieldError
  className?: string
  children: ReactNode
}

/** Label, control, description and error for one form field. The control
 * itself sets `id`, `aria-invalid` and `aria-describedby` (via `describedBy`). */
export function FormField({ id, label, description, error, className, children }: FormFieldProps) {
  return (
    <Field data-invalid={Boolean(error) || undefined} className={className}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {children}
      {description && <FieldDescription id={`${id}-description`}>{description}</FieldDescription>}
      <FieldError id={`${id}-error`} errors={[error]} />
    </Field>
  )
}
