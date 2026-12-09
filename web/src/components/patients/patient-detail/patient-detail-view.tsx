import { useSuspenseQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'

import { Card, CardContent } from '@/components/ui/card'
import { patientQueryOptions } from '@/lib/api/patients'
import { formatDate, formatDateTime, formatName } from '@/lib/format'

import { PatientStatusBadge } from '../patient-status-badge'
import { BackToPatients } from './back-to-patients'

/**
 * Provisional patient page: every field, plainly laid out. The designed
 * layout arrives with the patient summary.
 */
export function PatientDetailView({ patientId }: { patientId: string }) {
  // The route loader has already fetched this; suspense never triggers here.
  const { data: patient } = useSuspenseQuery(patientQueryOptions(patientId))

  return (
    <>
      <BackToPatients />
      <div className="mb-6">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">{formatName(patient)}</h1>
          <PatientStatusBadge status={patient.status} />
        </div>
        <p className="mt-1 text-sm text-muted-foreground tabular-nums">
          {patient.age} years · {patient.mrn}
        </p>
      </div>

      <Card>
        <CardContent>
          <dl className="grid grid-cols-[10rem_1fr] gap-x-6 gap-y-4 text-sm">
            <Field label="Date of birth">{formatDate(patient.date_of_birth)}</Field>
            <Field label="Phone">
              <a href={`tel:${patient.phone.replace(/[^\d+]/g, '')}`} className="hover:underline">
                {patient.phone}
              </a>
            </Field>
            <Field label="Email">
              <a href={`mailto:${patient.email}`} className="hover:underline">
                {patient.email}
              </a>
            </Field>
            <Field label="Address">
              {patient.address}
              <br />
              {patient.city}, {patient.state} {patient.zip_code}
            </Field>
            <Field label="Blood type">
              {patient.blood_type === 'unknown' ? 'Unknown' : patient.blood_type}
            </Field>
            <Field label="Conditions">{labels(patient.conditions)}</Field>
            <Field label="Allergies">{labels(patient.allergies)}</Field>
            <Field label="Last visit">
              {patient.last_visit_at ? formatDateTime(patient.last_visit_at) : 'No visits'}
            </Field>
          </dl>
        </CardContent>
      </Card>
    </>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd>{children}</dd>
    </>
  )
}

function labels(items: { label: string }[]): string {
  return items.length ? items.map((item) => item.label).join(', ') : 'None recorded'
}
