import type { Appointment } from '@/lib/api/appointments'

const LABELS: Partial<Record<Appointment['status'], string>> = {
  cancelled: 'Cancelled',
  no_show: 'No-show',
  scheduled: 'Scheduled',
}

/** How an appointment's status is shown next to it; completed visits (the
 * usual case) show nothing. */
export function appointmentStatusLabel(status: Appointment['status']): string | undefined {
  return LABELS[status]
}
