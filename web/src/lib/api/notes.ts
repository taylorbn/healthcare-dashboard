import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'

import { apiClient } from './client'
import { isNotFound, unwrap } from './errors'
import { patientKeys } from './patients'
import type { components } from './schema'

export type Note = components['schemas']['NoteRead']
export type NoteAppointment = components['schemas']['NoteAppointment']
export type NoteCreate = components['schemas']['NoteCreate']

/** Mirrors the API's limit, so the composer can stop before a 422. */
export const NOTE_MAX_CHARS = 5000

export function notesQueryOptions(patientId: string) {
  return queryOptions({
    queryKey: patientKeys.notes(patientId),
    queryFn: ({ signal }) =>
      unwrap(
        apiClient.GET('/patients/{patient_id}/notes', {
          params: { path: { patient_id: patientId } },
          signal,
        }),
      ),
  })
}

/** Notes feed the summary (counts, excerpts), so a change refreshes both. */
function useInvalidateNotes(patientId: string) {
  const queryClient = useQueryClient()
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: patientKeys.notes(patientId) }),
      queryClient.invalidateQueries({ queryKey: patientKeys.summary(patientId) }),
    ])
}

export function useCreateNote(patientId: string) {
  const invalidate = useInvalidateNotes(patientId)
  return useMutation({
    mutationFn: (body: NoteCreate) =>
      unwrap(
        apiClient.POST('/patients/{patient_id}/notes', {
          params: { path: { patient_id: patientId } },
          body,
        }),
      ),
    onSuccess: async () => {
      await invalidate()
      toast.success('Note saved')
    },
    onError: (error) => toast.error("Couldn't save the note", { description: error.message }),
  })
}

export function useDeleteNote(patientId: string) {
  const invalidate = useInvalidateNotes(patientId)
  return useMutation({
    mutationFn: async (noteId: string) => {
      try {
        await unwrap(
          apiClient.DELETE('/patients/{patient_id}/notes/{note_id}', {
            params: { path: { patient_id: patientId, note_id: noteId } },
          }),
        )
      } catch (error) {
        // Already deleted (e.g. in another tab): the outcome the user wanted.
        if (!isNotFound(error)) throw error
      }
    },
    onSuccess: async () => {
      await invalidate()
      toast.success('Note deleted')
    },
    onError: (error) => toast.error("Couldn't delete the note", { description: error.message }),
  })
}
