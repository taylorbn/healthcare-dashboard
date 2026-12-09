import { describe, expect, it } from 'vitest'

import type { ValidationIssue } from '@/lib/api/errors'

import { patientFieldErrors } from './server-errors'

function issue(loc: (string | number)[], type: string, msg = '', extra = {}): ValidationIssue {
  return { loc, type, msg, ...extra }
}

describe('patientFieldErrors', () => {
  it('places top-level issues on their field', () => {
    const { fields, unmapped } = patientFieldErrors([
      issue(['body', 'phone'], 'value_error', 'Value error, must be a 10-digit US phone number'),
    ])

    expect(fields).toEqual([{ name: 'phone', message: 'Must be a 10-digit US phone number' }])
    expect(unmapped).toEqual([])
  })

  it('reports a list entry on the list, naming the entry', () => {
    const { fields } = patientFieldErrors([
      issue(['body', 'allergies', 2], 'string_too_long', '', {
        input: 'Penicillin and other beta-lactam antibiotics',
        ctx: { max_length: 255 },
      }),
    ])

    expect(fields).toEqual([
      {
        name: 'allergies',
        message: '"Penicillin and other beta-lact…": Must be 255 characters or fewer',
      },
    ])
  })

  it.each([
    ['missing', {}, 'Required'],
    ['string_too_short', { ctx: { min_length: 1 } }, 'Required'],
    ['string_too_long', { ctx: { max_length: 100 } }, 'Must be 100 characters or fewer'],
    ['too_long', { ctx: { max_length: 50 } }, 'No more than 50 allowed'],
    ['enum', {}, 'Choose a valid option'],
    ['date_from_datetime_parsing', {}, 'Enter a valid date'],
  ])('translates %s', (type, extra, message) => {
    const { fields } = patientFieldErrors([issue(['body', 'city'], type, 'raw', extra)])
    expect(fields[0].message).toBe(message)
  })

  it('uses field-specific wording where it exists', () => {
    const { fields } = patientFieldErrors([
      issue(['body', 'zip_code'], 'string_pattern_mismatch', "String should match pattern '…'"),
      issue(
        ['body', 'email'],
        'value_error',
        'value is not a valid email address: An email address must have an @-sign.',
      ),
    ])

    expect(fields.map((f) => f.message)).toEqual([
      'Enter a 5-digit ZIP or ZIP+4 (12345-6789)',
      'Enter a valid email address',
    ])
  })

  it('falls back to the server message, capitalized', () => {
    const { fields } = patientFieldErrors([
      issue(['body', 'date_of_birth'], 'value_error', 'Value error, must not be in the future'),
    ])
    expect(fields[0].message).toBe('Must not be in the future')
  })

  it('collects issues it cannot place instead of dropping them', () => {
    const { fields, unmapped } = patientFieldErrors([
      issue(['body', 'mrn'], 'extra_forbidden', 'Extra inputs are not permitted'),
      issue(['body'], 'model_attributes_type', 'Input should be an object'),
      issue(['body', 'phone', 0], 'value_error', 'odd'),
    ])

    expect(fields).toEqual([])
    expect(unmapped).toEqual([
      'mrn: Extra inputs are not permitted',
      'request: Input should be an object',
      'phone.0: odd',
    ])
  })
})
