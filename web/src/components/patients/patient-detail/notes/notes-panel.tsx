import { useQuery } from '@tanstack/react-query'
import { NotebookPen } from 'lucide-react'

import { EmptyState } from '@/components/common/empty-state'
import { ErrorState } from '@/components/common/error-state'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { notesQueryOptions } from '@/lib/api/notes'

import { NoteComposer } from './note-composer'
import { NoteItem } from './note-item'

export function NotesPanel({ patientId }: { patientId: string }) {
  const { data: notes, error, isPending, refetch } = useQuery(notesQueryOptions(patientId))

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Notes{notes && ` (${notes.length})`}</h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        <NoteComposer patientId={patientId} />
        {isPending ? (
          <div aria-busy="true" aria-label="Loading notes" className="space-y-5">
            {Array.from({ length: 3 }, (_, index) => (
              <div key={index} className="space-y-2">
                <Skeleton className="h-4 w-48" />
                <Skeleton className="h-4 w-full" />
              </div>
            ))}
          </div>
        ) : !notes ? (
          <ErrorState
            title="Couldn't load notes"
            message={error?.message ?? 'Unknown error'}
            onRetry={() => void refetch()}
          />
        ) : notes.length === 0 ? (
          <EmptyState
            icon={NotebookPen}
            title="No notes yet"
            description="Notes you add appear here, newest first."
          />
        ) : (
          <ol className="space-y-5">
            {notes.map((note) => (
              <li key={note.id}>
                <NoteItem patientId={patientId} note={note} />
              </li>
            ))}
          </ol>
        )}
      </CardContent>
    </Card>
  )
}
