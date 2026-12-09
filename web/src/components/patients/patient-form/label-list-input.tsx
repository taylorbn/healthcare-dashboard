import { X } from 'lucide-react'
import {
  type KeyboardEvent,
  type Ref,
  useEffect,
  useId,
  useImperativeHandle,
  useRef,
  useState,
} from 'react'

import { Badge } from '@/components/ui/badge'
import { containsLabel, LABEL_LIST_MAX, LABEL_MAX } from '@/lib/patients/patient-form-schema'
import { cn } from '@/lib/utils'

/** What the form can do with the input: focus it (on error), and add any
 * text still being typed before submitting. */
export interface LabelListHandle {
  focus: () => void
  /** Adds the pending text, if any. Returns false if that text is invalid
   * (it stays, with its message, and the input is focused). */
  commit: () => boolean
}

interface LabelListInputProps {
  id: string
  value: string[]
  onChange: (labels: string[]) => void
  onBlur?: () => void
  /** Accessible name of the chip list: "Added conditions". */
  listLabel: string
  placeholder: string
  invalid?: boolean
  /** Ids of the field's description and error, for `aria-describedby`. */
  describedBy?: string
  ref?: Ref<LabelListHandle>
}

const FLASH_MS = 1200

/**
 * A list of short labels edited as chips: Enter or comma adds what's typed,
 * × or Backspace (on empty input) removes. Case-insensitive duplicates are
 * refused as you type, as the API would collapse them.
 */
export function LabelListInput({
  id,
  value,
  onChange,
  onBlur,
  listLabel,
  placeholder,
  invalid,
  describedBy,
  ref,
}: LabelListInputProps) {
  const [draft, setDraft] = useState('')
  const [hint, setHint] = useState<string | null>(null)
  const [flashed, setFlashed] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const hintId = useId()
  const isFull = value.length >= LABEL_LIST_MAX

  useEffect(() => {
    if (flashed === null) return
    const timer = setTimeout(() => setFlashed(null), FLASH_MS)
    return () => clearTimeout(timer)
  }, [flashed])

  /** Try to add the draft. Returns false if it can't be added. */
  function add(): boolean {
    const label = draft.trim()
    if (!label) {
      setDraft('')
      return true
    }
    if (label.length > LABEL_MAX) {
      setHint(`Must be ${LABEL_MAX} characters or fewer`)
      return false
    }
    if (containsLabel(value, label)) {
      setHint('Already listed')
      setFlashed(value.find((existing) => containsLabel([existing], label)) ?? null)
      setDraft('')
      return true
    }
    onChange([...value, label])
    setDraft('')
    setHint(null)
    return true
  }

  function remove(label: string) {
    onChange(value.filter((existing) => existing !== label))
    setHint(null)
    inputRef.current?.focus()
  }

  useImperativeHandle(ref, () => ({
    focus: () => inputRef.current?.focus(),
    commit: () => {
      const ok = add()
      if (!ok) inputRef.current?.focus()
      return ok
    },
  }))

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter' || event.key === ',') {
      // Enter here adds a chip; it must not submit the form.
      event.preventDefault()
      add()
    } else if (event.key === 'Backspace' && draft === '' && value.length > 0) {
      remove(value[value.length - 1])
    }
  }

  const describedByIds = [describedBy, hint ? hintId : undefined].filter(Boolean).join(' ')

  return (
    <div>
      <div
        className={cn(
          'flex min-h-9 w-full flex-wrap items-center gap-1.5 rounded-md border border-input bg-background px-2 py-1.5 shadow-xs transition-[color,box-shadow] dark:bg-input/30',
          'focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50',
          invalid && 'border-destructive ring-destructive/20 dark:ring-destructive/40',
        )}
      >
        <ul className="contents" aria-label={listLabel}>
          {value.map((label) => (
            <li key={label}>
              <Badge
                variant="secondary"
                className={cn(
                  'h-6 max-w-full gap-1 pr-0.5 text-sm font-normal whitespace-normal transition-colors',
                  flashed === label && 'bg-brand/20 ring-2 ring-brand/40',
                )}
              >
                <span className="break-words">{label}</span>
                <button
                  type="button"
                  onClick={() => remove(label)}
                  aria-label={`Remove ${label}`}
                  className="rounded-sm p-0.5 text-muted-foreground hover:bg-foreground/10 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  <X className="size-3.5" aria-hidden />
                </button>
              </Badge>
            </li>
          ))}
        </ul>
        <input
          id={id}
          ref={inputRef}
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value)
            setHint(null)
          }}
          onKeyDown={onKeyDown}
          onBlur={onBlur}
          disabled={isFull}
          placeholder={isFull ? `Maximum of ${LABEL_LIST_MAX} reached` : placeholder}
          aria-invalid={invalid || Boolean(hint && hint !== 'Already listed') || undefined}
          aria-describedby={describedByIds || undefined}
          className="h-6 min-w-40 flex-1 bg-transparent px-1 text-sm outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed"
        />
      </div>
      {hint && (
        <p
          id={hintId}
          role="status"
          className={cn(
            'mt-1.5 text-sm',
            hint === 'Already listed' ? 'text-muted-foreground' : 'text-destructive',
          )}
        >
          {hint}
        </p>
      )}
    </div>
  )
}
