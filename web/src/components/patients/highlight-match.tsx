import { highlightPrefix } from '@/lib/patients/highlight'

/** Renders `text` with the part matched by the current search marked. */
export function HighlightMatch({ text, tokens }: { text: string; tokens: string[] }) {
  return highlightPrefix(text, tokens).map((segment, index) =>
    segment.match ? (
      <mark key={index} className="rounded-sm bg-brand/15 text-foreground">
        {segment.text}
      </mark>
    ) : (
      segment.text
    ),
  )
}
