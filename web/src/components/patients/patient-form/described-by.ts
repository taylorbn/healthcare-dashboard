/** Ids that tie a control to its description and error. */
export function describedBy(
  id: string,
  { description, error }: { description?: boolean; error?: unknown },
) {
  return (
    [description && `${id}-description`, error && `${id}-error`].filter(Boolean).join(' ') ||
    undefined
  )
}
