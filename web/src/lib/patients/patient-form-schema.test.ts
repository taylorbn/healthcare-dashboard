import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { patientDetail } from '@/test/factories'

import {
  containsLabel,
  dateOfBirthBounds,
  formatPhone,
  fromPatient,
  type PatientFormValues,
  patientFormSchema,
  toPatientWrite,
} from './patient-form-schema'

function valid(overrides: Partial<PatientFormValues> = {}): PatientFormValues {
  return {
    first_name: 'Jane',
    last_name: 'Doe',
    date_of_birth: '1979-01-02',
    phone: '518-555-0142',
    email: 'jdoe@example.com',
    address: '1 Oak Ave',
    city: 'Albany',
    state: 'NY',
    zip_code: '12203',
    blood_type: 'unknown',
    status: 'active',
    conditions: [],
    allergies: [],
    ...overrides,
  }
}

/** The error messages for one field, or [] if it's valid. */
function errorsFor(field: keyof PatientFormValues, overrides: Partial<PatientFormValues>) {
  const result = patientFormSchema.safeParse(valid(overrides))
  if (result.success) return []
  return result.error.issues.filter((issue) => issue.path[0] === field).map((i) => i.message)
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 9, 12)) // Dec 9, 2026, local noon
})

afterEach(() => {
  vi.useRealTimers()
})

describe('patientFormSchema', () => {
  it('accepts a valid patient and trims text', () => {
    const result = patientFormSchema.parse(
      valid({ first_name: '  Jane ', conditions: [' Asthma '] }),
    )
    expect(result.first_name).toBe('Jane')
    expect(result.conditions).toEqual(['Asthma'])
  })

  describe('names, address and city', () => {
    it('requires a non-blank value', () => {
      expect(errorsFor('first_name', { first_name: '   ' })).toEqual(['Enter a first name'])
      expect(errorsFor('city', { city: '' })).toEqual(['Enter a city'])
    })

    it('allows up to 100 characters in a name', () => {
      expect(errorsFor('last_name', { last_name: 'x'.repeat(100) })).toEqual([])
      expect(errorsFor('last_name', { last_name: 'x'.repeat(101) })).toEqual([
        'Must be 100 characters or fewer',
      ])
    })

    it('rejects control characters', () => {
      expect(errorsFor('address', { address: '1 Oak\nAve' })).toEqual([
        'Must not contain control characters',
      ])
    })
  })

  describe('date_of_birth', () => {
    it('requires a real date', () => {
      expect(errorsFor('date_of_birth', { date_of_birth: '' })).toEqual(['Enter a date of birth'])
      expect(errorsFor('date_of_birth', { date_of_birth: '2001-02-30' })).toEqual([
        'Enter a valid date',
      ])
    })

    it('accepts today but not tomorrow', () => {
      expect(errorsFor('date_of_birth', { date_of_birth: '2026-12-09' })).toEqual([])
      expect(errorsFor('date_of_birth', { date_of_birth: '2026-12-10' })).toEqual([
        "Can't be in the future",
      ])
    })

    it('accepts ages up to 130 but not 131', () => {
      expect(errorsFor('date_of_birth', { date_of_birth: '1895-12-10' })).toEqual([])
      expect(errorsFor('date_of_birth', { date_of_birth: '1895-12-09' })).toEqual([
        'Must be within the last 130 years',
      ])
    })
  })

  describe('phone', () => {
    it.each(['5185550142', '(518) 555-0142', '518.555.0142', '+1 518 555 0142'])(
      'accepts %s',
      (phone) => expect(errorsFor('phone', { phone })).toEqual([]),
    )

    it.each(['555-0142', '25185550142', '518-555-0142 x12'])('rejects %s', (phone) =>
      expect(errorsFor('phone', { phone })).toEqual(['Enter a 10-digit US phone number']),
    )
  })

  it('validates email', () => {
    expect(errorsFor('email', { email: 'not-an-email' })).toEqual(['Enter a valid email address'])
    expect(errorsFor('email', { email: `${'x'.repeat(250)}@example.com` })).toEqual([
      'Must be 255 characters or fewer',
    ])
  })

  it('requires a state', () => {
    expect(errorsFor('state', { state: undefined })).toEqual(['Choose a state'])
  })

  it('accepts a ZIP or ZIP+4', () => {
    expect(errorsFor('zip_code', { zip_code: '12203-1234' })).toEqual([])
    expect(errorsFor('zip_code', { zip_code: '1220' })).toEqual([
      'Enter a 5-digit ZIP or ZIP+4 (12345-6789)',
    ])
  })

  describe('conditions and allergies', () => {
    it('rejects case-insensitive duplicates', () => {
      expect(errorsFor('allergies', { allergies: ['Latex', 'latex'] })).toEqual([
        "Duplicate allergies aren't allowed",
      ])
    })

    it('allows up to 50 entries', () => {
      const labels = (n: number) => Array.from({ length: n }, (_, i) => `Condition ${i}`)
      expect(errorsFor('conditions', { conditions: labels(50) })).toEqual([])
      expect(errorsFor('conditions', { conditions: labels(51) })).toEqual(['Up to 50 conditions'])
    })

    it('limits each entry to 255 characters', () => {
      expect(errorsFor('conditions', { conditions: ['x'.repeat(256)] })).toEqual([
        'Must be 255 characters or fewer',
      ])
    })
  })
})

describe('formatPhone', () => {
  it('formats valid numbers for display', () => {
    expect(formatPhone('1-518-555-0142')).toBe('(518) 555-0142')
  })

  it('returns null for anything else', () => {
    expect(formatPhone('518-555-01ab')).toBeNull()
  })
})

describe('dateOfBirthBounds', () => {
  it('spans 130 full years up to today', () => {
    expect(dateOfBirthBounds()).toEqual({ min: '1895-12-10', max: '2026-12-09' })
  })

  it('handles a leap-day today', () => {
    // On Feb 29, 2028, someone born Mar 1, 1897 is still 130.
    expect(dateOfBirthBounds(new Date(2028, 1, 29)).min).toBe('1897-03-01')
  })
})

describe('containsLabel', () => {
  it('compares trimmed, case-insensitively', () => {
    expect(containsLabel(['Penicillin'], ' penicillin ')).toBe(true)
    expect(containsLabel(['Penicillin'], 'Latex')).toBe(false)
  })
})

describe('fromPatient / toPatientWrite', () => {
  it('round-trips a patient into exactly the write fields', () => {
    const patient = patientDetail({
      conditions: [{ id: 'c1', label: 'Asthma' }],
      allergies: [{ id: 'a1', label: 'Latex' }],
    })

    const body = toPatientWrite(patientFormSchema.parse(fromPatient(patient)))

    expect(body).toEqual({
      first_name: patient.first_name,
      last_name: patient.last_name,
      date_of_birth: patient.date_of_birth,
      phone: patient.phone,
      email: patient.email,
      address: patient.address,
      city: patient.city,
      state: patient.state,
      zip_code: patient.zip_code,
      blood_type: patient.blood_type,
      status: patient.status,
      conditions: ['Asthma'],
      allergies: ['Latex'],
    })
  })
})
