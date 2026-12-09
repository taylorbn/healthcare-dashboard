import { z } from 'zod'

import type { PatientDetail, PatientWrite } from '@/lib/api/patients'
import { parseDateOnly } from '@/lib/format'

import { BLOOD_TYPES, PATIENT_STATUSES, US_STATES } from './options'

// Limits mirror the API's `PatientWrite` validation, which stays authoritative:
// these give instant feedback, and anything they miss comes back as a 422
// mapped onto the same fields.

/** API: `PersonName` max_length. */
export const NAME_MAX = 100
/** API: `address` max_length. */
export const ADDRESS_MAX = 255
/** API: `city` max_length. */
export const CITY_MAX = 100
/** API: `_email` length check. */
export const EMAIL_MAX = 255
/** API: `Label` max_length. */
export const LABEL_MAX = 255
/** API: `LabelList` max_length. */
export const LABEL_LIST_MAX = 50
/** API: `MAX_AGE_YEARS`. */
export const MAX_AGE_YEARS = 130

// --- Rules shared with the inputs -------------------------------------------

function hasControlChars(value: string): boolean {
  for (const char of value) {
    const code = char.charCodeAt(0)
    if (code <= 0x1f || code === 0x7f) return true
  }
  return false
}

const PHONE_CHARS = /^[\d\s().+-]+$/

/**
 * The API's phone rule: digits, spaces and `( ) . + -` only, making 10
 * digits (or 11 with a leading 1). Returns the stored display format
 * `(XXX) XXX-XXXX`, or `null` if the value isn't a valid number.
 */
export function formatPhone(value: string): string | null {
  const trimmed = value.trim()
  if (!PHONE_CHARS.test(trimmed)) return null
  let digits = trimmed.replace(/\D/g, '')
  if (digits.length === 11 && digits.startsWith('1')) digits = digits.slice(1)
  if (digits.length !== 10) return null
  return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`
}

/** A local calendar date as `YYYY-MM-DD` (the API's date-only format). */
export function toDateOnly(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** Whole years between two dates; mirrors the API's `age_on`. */
function ageOn(dateOfBirth: Date, today: Date): number {
  const hadBirthday =
    today.getMonth() > dateOfBirth.getMonth() ||
    (today.getMonth() === dateOfBirth.getMonth() && today.getDate() >= dateOfBirth.getDate())
  return today.getFullYear() - dateOfBirth.getFullYear() - (hadBirthday ? 0 : 1)
}

/** The accepted date-of-birth range, for the input's `min`/`max`. */
export function dateOfBirthBounds(today: Date = new Date()): { min: string; max: string } {
  // The earliest date still within MAX_AGE_YEARS. Stepping forward from just
  // before the cut-off keeps leap days (born or "today" on Feb 29) exact.
  const earliest = new Date(
    today.getFullYear() - MAX_AGE_YEARS - 1,
    today.getMonth(),
    today.getDate() - 2,
  )
  while (ageOn(earliest, today) > MAX_AGE_YEARS) earliest.setDate(earliest.getDate() + 1)
  return { min: toDateOnly(earliest), max: toDateOnly(today) }
}

function isRealDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && toDateOnly(parseDateOnly(value)) === value
}

/** Case-insensitive duplicate check, matching the API's de-duplication. */
export function containsLabel(labels: readonly string[], label: string): boolean {
  const key = label.trim().toLocaleLowerCase()
  return labels.some((existing) => existing.toLocaleLowerCase() === key)
}

// --- Schema ------------------------------------------------------------------

function text(max: number, required: string) {
  return z
    .string()
    .trim()
    .min(1, required)
    .max(max, `Must be ${max} characters or fewer`)
    .refine((value) => !hasControlChars(value), 'Must not contain control characters')
}

function labelList(noun: string) {
  return z
    .array(text(LABEL_MAX, 'Must not be blank'))
    .max(LABEL_LIST_MAX, `Up to ${LABEL_LIST_MAX} ${noun}`)
    .refine(
      (labels) => labels.every((label, index) => !containsLabel(labels.slice(0, index), label)),
      `Duplicate ${noun} aren't allowed`,
    )
}

export const patientFormSchema = z.object({
  first_name: text(NAME_MAX, 'Enter a first name'),
  last_name: text(NAME_MAX, 'Enter a last name'),
  date_of_birth: z
    .string()
    .min(1, 'Enter a date of birth')
    .refine((value) => value === '' || isRealDate(value), 'Enter a valid date')
    .refine(
      (value) => !isRealDate(value) || value <= toDateOnly(new Date()),
      "Can't be in the future",
    )
    .refine(
      (value) => !isRealDate(value) || value >= dateOfBirthBounds().min,
      `Must be within the last ${MAX_AGE_YEARS} years`,
    ),
  phone: z
    .string()
    .trim()
    .min(1, 'Enter a phone number')
    .refine((value) => formatPhone(value) !== null, 'Enter a 10-digit US phone number'),
  email: z
    .string()
    .trim()
    .min(1, 'Enter an email address')
    .max(EMAIL_MAX, `Must be ${EMAIL_MAX} characters or fewer`)
    .pipe(z.email('Enter a valid email address')),
  address: text(ADDRESS_MAX, 'Enter a street address'),
  city: text(CITY_MAX, 'Enter a city'),
  state: z.enum(US_STATES, 'Choose a state'),
  zip_code: z
    .string()
    .trim()
    .min(1, 'Enter a ZIP code')
    .regex(/^\d{5}(-\d{4})?$/, 'Enter a 5-digit ZIP or ZIP+4 (12345-6789)'),
  blood_type: z.enum(BLOOD_TYPES),
  status: z.enum(PATIENT_STATUSES),
  conditions: labelList('conditions'),
  allergies: labelList('allergies'),
})

/** What the inputs hold. `state` is absent until one is chosen. */
export type PatientFormValues = z.input<typeof patientFormSchema>
/** Validated, trimmed values, ready to send. */
export type PatientFormOutput = z.output<typeof patientFormSchema>
export type PatientFormField = keyof PatientFormValues

export const PATIENT_FORM_FIELDS = Object.keys(patientFormSchema.shape) as PatientFormField[]

/** Defaults for a new patient (matching the API's defaults). */
export const EMPTY_PATIENT_FORM: Omit<PatientFormValues, 'state'> = {
  first_name: '',
  last_name: '',
  date_of_birth: '',
  phone: '',
  email: '',
  address: '',
  city: '',
  zip_code: '',
  blood_type: 'unknown',
  status: 'active',
  conditions: [],
  allergies: [],
}

/** Form values for editing an existing patient. */
export function fromPatient(patient: PatientDetail): PatientFormValues {
  return {
    first_name: patient.first_name,
    last_name: patient.last_name,
    date_of_birth: patient.date_of_birth,
    phone: patient.phone,
    email: patient.email,
    address: patient.address,
    city: patient.city,
    state: patient.state as PatientFormValues['state'],
    zip_code: patient.zip_code,
    blood_type: patient.blood_type,
    status: patient.status,
    conditions: patient.conditions.map((condition) => condition.label),
    allergies: patient.allergies.map((allergy) => allergy.label),
  }
}

/** The request body for POST/PUT. Lists every field explicitly: the API
 * rejects unknown keys, so nothing else may leak in. */
export function toPatientWrite(values: PatientFormOutput): PatientWrite {
  return {
    first_name: values.first_name,
    last_name: values.last_name,
    date_of_birth: values.date_of_birth,
    phone: values.phone,
    email: values.email,
    address: values.address,
    city: values.city,
    state: values.state,
    zip_code: values.zip_code,
    blood_type: values.blood_type,
    status: values.status,
    conditions: values.conditions,
    allergies: values.allergies,
  }
}
