import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'

import { ErrorState } from '@/components/common/error-state'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { type SummaryNoteExcerpt, summaryQueryOptions } from '@/lib/api/summary'
import { formatDate, pluralize } from '@/lib/format'

import { noteElementId } from './notes/note-element-id'

export function PatientSummaryCard({ patientId }: { patientId: string }) {
  const { data: summary, error, isPending, refetch } = useQuery(summaryQueryOptions(patientId))

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Summary</h2>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {isPending ? (
          <div aria-busy="true" aria-label="Loading summary" className="space-y-2">
            {Array.from({ length: 5 }, (_, index) => (
              <Skeleton key={index} className="h-4 w-full" />
            ))}
          </div>
        ) : !summary ? (
          <ErrorState
            title="Couldn't load the summary"
            message={error?.message ?? 'Unknown error'}
            onRetry={() => void refetch()}
          />
        ) : (
          <div className="space-y-5 text-sm">
            <div className="space-y-2 leading-relaxed">
              {summary.narrative.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
            </div>
            <Labels title="Conditions" items={summary.conditions} />
            <Labels title="Allergies" items={summary.allergies} tone="alert" />
            {summary.recent_notes.length > 0 && <RecentNotes notes={summary.recent_notes} />}
          </div>
        )}
      </CardContent>
      {summary && (
        <CardFooter className="text-xs text-muted-foreground">
          Generated from the patient's profile, visits and {summary.note_count}{' '}
          {pluralize(summary.note_count, 'note')}.
        </CardFooter>
      )}
    </Card>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-1.5 text-xs font-medium text-muted-foreground">{title}</h3>
      {children}
    </section>
  )
}

function Labels({
  title,
  items,
  tone = 'neutral',
}: {
  title: string
  items: string[]
  tone?: 'neutral' | 'alert'
}) {
  return (
    <Section title={title}>
      {items.length === 0 ? (
        <p className="text-muted-foreground">None recorded</p>
      ) : (
        <ul className="flex flex-wrap gap-1.5">
          {items.map((item) => (
            <li key={item}>
              <Badge
                variant={tone === 'alert' ? 'outline' : 'secondary'}
                className={
                  tone === 'alert'
                    ? 'border-destructive/30 bg-destructive/10 text-destructive'
                    : undefined
                }
              >
                {item}
              </Badge>
            </li>
          ))}
        </ul>
      )}
    </Section>
  )
}

function RecentNotes({ notes }: { notes: SummaryNoteExcerpt[] }) {
  return (
    <Section title="Recent notes">
      <ul className="space-y-2">
        {notes.map((note) => (
          <li key={note.note_id}>
            <button
              type="button"
              onClick={() => showNote(note.note_id)}
              className="block w-full rounded-sm text-left hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              <span className="text-muted-foreground tabular-nums">
                {formatDate(note.created_at)}
                {note.appointment_label && ` · ${note.appointment_label}`}
              </span>
              <span className="block">{note.excerpt}</span>
            </button>
          </li>
        ))}
      </ul>
    </Section>
  )
}

/** Scroll the note into view in the timeline and move focus to it, which
 * also highlights it (the note's focus style). */
function showNote(noteId: string) {
  const element = document.getElementById(noteElementId(noteId))
  if (!element) return
  element.scrollIntoView({ behavior: 'smooth', block: 'center' })
  element.focus({ preventScroll: true })
}
