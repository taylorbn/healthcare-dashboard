import type { Note } from '@/lib/api/notes'
import { formatDateTime, formatRelative } from '@/lib/format'
import { cn } from '@/lib/utils'

import { DeleteNoteDialog } from './delete-note-dialog'
import { NoteContextBadge } from './note-context-badge'
import { noteElementId } from './note-element-id'

export function NoteItem({ patientId, note }: { patientId: string; note: Note }) {
  return (
    <article
      id={noteElementId(note.id)}
      // Focusable only programmatically, when the summary jumps here; the
      // focus ring doubles as the highlight.
      tabIndex={-1}
      aria-label={`Note from ${formatDateTime(note.created_at)}`}
      className={cn(
        'rounded-md border-l-2 py-1 pr-2 pl-4 outline-none focus:ring-[3px] focus:ring-ring/50',
        note.appointment ? 'border-l-brand' : 'border-l-transparent',
      )}
    >
      <header className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <time dateTime={note.created_at} className="text-sm font-medium tabular-nums">
          {formatDateTime(note.created_at)}
        </time>
        <span className="text-xs text-muted-foreground">{formatRelative(note.created_at)}</span>
        <NoteContextBadge appointment={note.appointment} />
        <div className="ml-auto">
          <DeleteNoteDialog patientId={patientId} note={note} />
        </div>
      </header>
      <p className="mt-1.5 text-sm break-words whitespace-pre-wrap">{note.content}</p>
    </article>
  )
}
