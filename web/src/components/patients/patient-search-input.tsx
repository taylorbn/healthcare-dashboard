import { Loader2, Search, X } from 'lucide-react'
import { type KeyboardEvent, useEffect, useRef, useState } from 'react'

import { Input } from '@/components/ui/input'

export const SEARCH_DEBOUNCE_MS = 300

interface PatientSearchInputProps {
  /** The committed search, from the URL. */
  value: string | undefined
  /** Called with the trimmed search (undefined when empty) once typing pauses. */
  onCommit: (value: string | undefined) => void
  /** A search request is in flight. */
  isSearching: boolean
}

/**
 * Search box that never waits on the network: keystrokes update local state
 * only, and the search is committed after a pause (or immediately on Enter).
 *
 * A plain timer, restarted per keystroke and cancelled by Enter/Esc, rather
 * than an effect on a debounced value: the latter can re-commit a stale value
 * after the search is reset from outside (Reset button, back navigation).
 * Filtering happens on the server, so there's no expensive client render to
 * defer with useTransition/useDeferredValue.
 */
export function PatientSearchInput({ value, onCommit, isSearching }: PatientSearchInputProps) {
  const [input, setInput] = useState(value ?? '')
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  // Adopt external changes to the committed search (Reset, back/forward).
  // Adjusting state during render is React's recommended alternative to a
  // syncing effect. Our own commits round-trip here as well: they match what
  // was typed unless typing continued, in which case a new commit is pending.
  const [seenValue, setSeenValue] = useState(value)
  if (value !== seenValue) {
    setSeenValue(value)
    if ((value ?? '') !== input.trim()) setInput(value ?? '')
  }

  useEffect(() => () => clearTimeout(timer.current), [])

  function commit(next: string) {
    clearTimeout(timer.current)
    onCommit(next.trim() || undefined)
  }

  function onChange(next: string) {
    setInput(next)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => commit(next), SEARCH_DEBOUNCE_MS)
  }

  function clear() {
    setInput('')
    commit('')
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter') commit(input)
    if (event.key === 'Escape' && input) {
      event.preventDefault()
      clear()
    }
  }

  return (
    <div className="relative w-full max-w-sm">
      <Search
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
      />
      <Input
        type="search"
        value={input}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={onKeyDown}
        placeholder="Search by name…"
        aria-label="Search patients by name"
        className="bg-background pr-9 pl-8 [&::-webkit-search-cancel-button]:hidden"
      />
      <div className="absolute top-1/2 right-1.5 flex -translate-y-1/2 items-center">
        {isSearching ? (
          <Loader2
            aria-label="Searching"
            className="mr-1 size-4 animate-spin text-muted-foreground motion-reduce:animate-none"
          />
        ) : (
          input && (
            <button
              type="button"
              onClick={clear}
              aria-label="Clear search"
              className="rounded-sm p-1 text-muted-foreground hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              <X className="size-3.5" />
            </button>
          )
        )}
      </div>
    </div>
  )
}
