import { LoaderCircle, Trash2 } from 'lucide-react'
import { useState } from 'react'

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { type Note, useDeleteNote } from '@/lib/api/notes'
import { formatDateTime } from '@/lib/format'

const QUOTE_MAX_CHARS = 140

export function DeleteNoteDialog({ patientId, note }: { patientId: string; note: Note }) {
  const [open, setOpen] = useState(false)
  const deleteNote = useDeleteNote(patientId)
  const when = formatDateTime(note.created_at)

  return (
    <AlertDialog open={open} onOpenChange={(next) => !deleteNote.isPending && setOpen(next)}>
      <Tooltip>
        <TooltipTrigger asChild>
          <AlertDialogTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="size-7 text-muted-foreground hover:text-destructive"
              aria-label={`Delete note from ${when}`}
            >
              <Trash2 aria-hidden />
            </Button>
          </AlertDialogTrigger>
        </TooltipTrigger>
        <TooltipContent>Delete note</TooltipContent>
      </Tooltip>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this note?</AlertDialogTitle>
          <AlertDialogDescription>
            It will no longer appear in the patient's record or summary.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <blockquote className="border-l-2 pl-3 text-sm text-muted-foreground">
          <span className="block text-xs tabular-nums">{when}</span>
          {quote(note.content)}
        </blockquote>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={deleteNote.isPending}>Cancel</AlertDialogCancel>
          {/* A plain button rather than AlertDialogAction, which would close
              the dialog before the request finishes. */}
          <Button
            variant="destructive"
            disabled={deleteNote.isPending}
            onClick={() => deleteNote.mutate(note.id, { onSuccess: () => setOpen(false) })}
          >
            {deleteNote.isPending && <LoaderCircle className="animate-spin" aria-hidden />}
            Delete
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

function quote(content: string): string {
  const text = content.replace(/\s+/g, ' ').trim()
  return text.length <= QUOTE_MAX_CHARS ? text : `${text.slice(0, QUOTE_MAX_CHARS).trimEnd()}…`
}
