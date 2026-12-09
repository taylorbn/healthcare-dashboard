import { Link } from '@tanstack/react-router'
import { Pencil, TriangleAlert } from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import type { PatientDetail } from '@/lib/api/patients'
import { formatName } from '@/lib/format'

import { PatientStatusBadge } from '../patient-status-badge'

export function PatientHeader({ patient }: { patient: PatientDetail }) {
  const bloodType = patient.blood_type === 'unknown' ? 'unknown' : patient.blood_type

  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div>
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">{formatName(patient)}</h1>
          <PatientStatusBadge status={patient.status} />
        </div>
        <p className="mt-1 text-sm text-muted-foreground tabular-nums">
          {patient.age} years · {patient.mrn} · Blood type {bloodType}
        </p>
      </div>
      <div className="flex items-center gap-3">
        <AllergyBanner allergies={patient.allergies.map((allergy) => allergy.label)} />
        <Button variant="outline" size="sm" asChild>
          <Link to="/patients/$patientId/edit" params={{ patientId: patient.id }}>
            <Pencil aria-hidden />
            Edit
          </Link>
        </Button>
      </div>
    </div>
  )
}

/**
 * Allergies sit in the header, read from the patient record (always loaded),
 * so the most safety-relevant fact never depends on the summary request.
 */
function AllergyBanner({ allergies }: { allergies: string[] }) {
  if (allergies.length === 0) {
    return (
      <Badge variant="outline" className="text-muted-foreground">
        No allergies recorded
      </Badge>
    )
  }
  return (
    <Badge
      variant="outline"
      className="min-h-7 gap-1.5 border-destructive/30 bg-destructive/10 px-3 py-1 text-sm whitespace-normal text-destructive"
    >
      <TriangleAlert aria-hidden />
      Allergies: {allergies.join(', ')}
    </Badge>
  )
}
