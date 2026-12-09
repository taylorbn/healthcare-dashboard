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
import { Card, CardContent } from '@/components/ui/card'
import type { PatientDetail } from '@/lib/api/patients'
import { formatName } from '@/lib/format'

interface DeletePatientSectionProps {
  patient: PatientDetail
  isDeleting: boolean
  /** Saving is in progress: deleting now would race it. */
  disabled: boolean
  onDelete: () => void
}

/** Kept apart from the form (and its Save button), with its own confirmation. */
export function DeletePatientSection({
  patient,
  isDeleting,
  disabled,
  onDelete,
}: DeletePatientSectionProps) {
  const [open, setOpen] = useState(false)
  const name = formatName(patient)

  return (
    <Card className="mt-10 max-w-3xl border-destructive/40">
      <CardContent className="flex items-end justify-between gap-6">
        <div>
          <h2 className="font-medium">Delete patient</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Removes {name} from the dashboard, including their notes and visits. To keep them listed
            but mark them as no longer seen, set Status to Inactive instead.
          </p>
        </div>
        <AlertDialog open={open} onOpenChange={(next) => !isDeleting && setOpen(next)}>
          <AlertDialogTrigger asChild>
            <Button variant="outline" className="shrink-0 text-destructive" disabled={disabled}>
              <Trash2 aria-hidden />
              Delete patient
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete {name}?</AlertDialogTitle>
              <AlertDialogDescription>
                {patient.mrn} will no longer appear anywhere in the dashboard. This can't be undone
                from the app.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
              {/* A plain button rather than AlertDialogAction, which would close
                  the dialog before the request finishes. */}
              <Button variant="destructive" disabled={isDeleting} onClick={onDelete}>
                {isDeleting && <LoaderCircle className="animate-spin" aria-hidden />}
                Delete patient
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </CardContent>
    </Card>
  )
}
