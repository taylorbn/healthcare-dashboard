import type { ReactNode } from 'react'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import type { PatientDetail } from '@/lib/api/patients'
import { formatDate, formatDateTime } from '@/lib/format'

/** Contact and demographic details. Clinical information lives in the
 * summary; allergies also in the header. */
export function PatientProfileCard({ patient }: { patient: PatientDetail }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Profile</h2>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <dl className="grid grid-cols-[7rem_minmax(0,1fr)] gap-x-4 gap-y-3 text-sm">
          <Field label="Date of birth">{formatDate(patient.date_of_birth)}</Field>
          <Field label="Phone">
            <a href={`tel:${patient.phone.replace(/[^\d+]/g, '')}`} className="hover:underline">
              {patient.phone}
            </a>
          </Field>
          <Field label="Email">
            <a href={`mailto:${patient.email}`} className="break-all hover:underline">
              {patient.email}
            </a>
          </Field>
          <Field label="Address">
            {patient.address}
            <br />
            {patient.city}, {patient.state} {patient.zip_code}
          </Field>
          <Field label="Last visit">
            {patient.last_visit_at ? formatDateTime(patient.last_visit_at) : 'No visits'}
          </Field>
        </dl>
      </CardContent>
    </Card>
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
