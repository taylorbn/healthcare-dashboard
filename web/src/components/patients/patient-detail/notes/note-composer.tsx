import { LoaderCircle } from 'lucide-react'
import { type FormEvent, type KeyboardEvent, useId, useRef, useState } from 'react'

import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { NOTE_MAX_CHARS, useCreateNote } from '@/lib/api/notes'
import { cn } from '@/lib/utils'

import { AppointmentSelect } from './appointment-select'

/** The counter appears as the note nears the limit. */
const COUNTER_FROM = NOTE_MAX_CHARS - 500

const numberFormat = new Intl.NumberFormat()

export function NoteComposer({ patientId }: { patientId: string }) {
  const [content, setContent] = useState('')
  const [appointmentId, setAppointmentId] = useState('')
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const hintId = useId()
  const createNote = useCreateNote(patientId)

  // The server trims before checking length, so the limit applies to this.
  const length = content.trim().length
  const tooLong = length > NOTE_MAX_CHARS
  const canSave = length > 0 && !tooLong && !createNote.isPending

  function save(event?: FormEvent) {
    event?.preventDefault()
    if (!canSave) return
    createNote.mutate(
      { content: content.trim(), ...(appointmentId && { appointment_id: appointmentId }) },
      {
        // On error the draft stays, so nothing typed is lost.
        onSuccess: () => {
          setContent('')
          setAppointmentId('')
          textareaRef.current?.focus()
        },
      },
    )
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) save()
  }

  return (
    <form onSubmit={save} className="space-y-2" aria-label="New note">
      <label htmlFor={`${hintId}-content`} className="sr-only">
        New note
      </label>
      <Textarea
        id={`${hintId}-content`}
        ref={textareaRef}
        value={content}
        onChange={(event) => setContent(event.target.value)}
        onKeyDown={onKeyDown}
        placeholder="Add a clinical note…"
        aria-describedby={hintId}
        aria-invalid={tooLong || undefined}
        className="max-h-64 min-h-20 bg-background"
      />
      <div className="flex flex-wrap items-center gap-2">
        <AppointmentSelect
          patientId={patientId}
          value={appointmentId}
          onChange={setAppointmentId}
          disabled={createNote.isPending}
        />
        <div className="ml-auto flex items-center gap-3">
          {length >= COUNTER_FROM && (
            <span
              className={cn(
                'text-xs tabular-nums',
                tooLong ? 'text-destructive' : 'text-muted-foreground',
              )}
            >
              {numberFormat.format(length)} / {numberFormat.format(NOTE_MAX_CHARS)}
            </span>
          )}
          <Button type="submit" size="sm" disabled={!canSave}>
            {createNote.isPending && <LoaderCircle className="animate-spin" aria-hidden />}
            Save note
          </Button>
        </div>
      </div>
      <p id={hintId} className="text-xs text-muted-foreground">
        The time is recorded when the note is saved. Press ⌘/Ctrl + Enter to save.
      </p>
    </form>
  )
}
