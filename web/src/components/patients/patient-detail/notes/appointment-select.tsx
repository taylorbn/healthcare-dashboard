import { useQuery } from '@tanstack/react-query'

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { appointmentsQueryOptions } from '@/lib/api/appointments'
import { formatDate } from '@/lib/format'

import { appointmentStatusLabel } from './appointment-status'

// Radix Select items can't have an empty value; this one stands for "no
// appointment" and maps back to '' (which shows the placeholder).
const NONE = 'none'

interface AppointmentSelectProps {
  patientId: string
  /** The chosen appointment's id, or '' for a general note. */
  value: string
  onChange: (appointmentId: string) => void
  disabled?: boolean
}

/** Optional link from a new note to a visit. Only appointments the server
 * marks `linkable` (any day up to the end of today, clinic time) are offered. */
export function AppointmentSelect({
  patientId,
  value,
  onChange,
  disabled,
}: AppointmentSelectProps) {
  const { data, isPending, isError } = useQuery(appointmentsQueryOptions(patientId))
  const linkable = data?.filter((appointment) => appointment.linkable) ?? []

  const unavailable = isPending
    ? 'Loading appointments…'
    : isError
      ? "Couldn't load appointments"
      : linkable.length === 0
        ? 'No past appointments'
        : null

  return (
    <Select
      value={value}
      onValueChange={(next) => onChange(next === NONE ? '' : next)}
      disabled={disabled || unavailable !== null}
    >
      <SelectTrigger size="sm" className="w-72 bg-background" aria-label="Link to appointment">
        <SelectValue placeholder={unavailable ?? 'Link to appointment (optional)'} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={NONE}>None (general note)</SelectItem>
        {linkable.map((appointment) => {
          const status = appointmentStatusLabel(appointment.status)
          return (
            <SelectItem key={appointment.id} value={appointment.id}>
              {formatDate(appointment.scheduled_at)} · {appointment.reason ?? 'Appointment'}
              {status && <span className="text-muted-foreground"> · {status}</span>}
            </SelectItem>
          )
        })}
      </SelectContent>
    </Select>
  )
}
