import type { ValidationIssue } from '@/lib/api/errors'

import { PATIENT_FORM_FIELDS, type PatientFormField } from './patient-form-schema'

export interface PatientFieldError {
  name: PatientFormField
  message: string
}

export interface PatientServerErrors {
  /** Issues that belong to a form field. */
  fields: PatientFieldError[]
  /** Issues the form can't place (e.g. an unexpected key): shown form-wide. */
  unmapped: string[]
}

const LIST_FIELDS: ReadonlySet<PatientFormField> = new Set(['conditions', 'allergies'])
const EXCERPT_MAX = 30

type Override = (issue: ValidationIssue) => string | undefined

/** Field-specific wording, where the generic translation would be vague. */
const OVERRIDES: Partial<Record<PatientFormField, Override>> = {
  zip_code: (issue) =>
    issue.type === 'string_pattern_mismatch'
      ? 'Enter a 5-digit ZIP or ZIP+4 (12345-6789)'
      : undefined,
  email: (issue) =>
    issue.msg.includes('not a valid email address') ? 'Enter a valid email address' : undefined,
}

function isField(value: unknown): value is PatientFormField {
  return PATIENT_FORM_FIELDS.includes(value as PatientFormField)
}

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1)
}

/** User-facing wording for a Pydantic issue, by its `type`. */
export function issueMessage(issue: ValidationIssue): string {
  const ctx = issue.ctx ?? {}
  switch (issue.type) {
    case 'missing':
      return 'Required'
    case 'string_too_short':
      return ctx.min_length === 1 ? 'Required' : `Must be at least ${ctx.min_length} characters`
    case 'string_too_long':
      return `Must be ${ctx.max_length} characters or fewer`
    case 'too_long':
      return `No more than ${ctx.max_length} allowed`
    case 'enum':
      return 'Choose a valid option'
    case 'date_parsing':
    case 'date_from_datetime_parsing':
      return 'Enter a valid date'
    default:
      // Our own validators' messages read well once Pydantic's prefix is gone:
      // "Value error, must not be in the future" → "Must not be in the future".
      return capitalize(issue.msg.replace(/^Value error, /, ''))
  }
}

function excerpt(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  return value.length > EXCERPT_MAX ? `${value.slice(0, EXCERPT_MAX)}…` : value
}

/**
 * Place a 422's issues on the patient form. `loc` is `["body", field]`, or
 * `["body", "conditions", 3]` for one list entry: the chip input is a single
 * field, so an entry's error is reported on the list, naming the entry.
 */
export function patientFieldErrors(issues: ValidationIssue[]): PatientServerErrors {
  const result: PatientServerErrors = { fields: [], unmapped: [] }
  for (const issue of issues) {
    const path = issue.loc[0] === 'body' ? issue.loc.slice(1) : issue.loc
    const [name, index] = path
    const isEntry = typeof index === 'number'

    if (!isField(name) || path.length > 2 || (isEntry && !LIST_FIELDS.has(name))) {
      const where = path.join('.') || 'request'
      result.unmapped.push(`${where}: ${issue.msg}`)
      continue
    }

    const message = OVERRIDES[name]?.(issue) ?? issueMessage(issue)
    const label = isEntry ? excerpt(issue.input) : undefined
    result.fields.push({ name, message: label ? `"${label}": ${message}` : message })
  }
  return result
}
