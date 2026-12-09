import { CalendarCheck, MessageSquare } from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import type { NoteAppointment } from '@/lib/api/notes'
import { formatDate } from '@/lib/format'

const STATUS_SUFFIX: Partial<Record<NoteAppointment['status'], string>> = {
  cancelled: 'Cancelled',
  no_show: 'No-show',
  scheduled: 'Scheduled',
}

/** Whether a note documents a visit or stands alone. The icon and text
 * carry the meaning; color only reinforces it. */
export function NoteContextBadge({ appointment }: { appointment: NoteAppointment | null }) {
  if (!appointment) {
    return (
      <Badge variant="secondary" className="gap-1">
        <MessageSquare aria-hidden />
        General note
      </Badge>
    )
  }

  const parts = [
    'Visit',
    appointment.reason ?? 'Appointment',
    formatDate(appointment.scheduled_at),
    STATUS_SUFFIX[appointment.status],
  ].filter(Boolean)

  return (
    <Badge variant="outline" className="gap-1 border-brand/40 text-brand">
      <CalendarCheck aria-hidden />
      {parts.join(' · ')}
    </Badge>
  )
}
