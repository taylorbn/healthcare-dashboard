import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useHealth } from '@/lib/api/queries'
import { cn } from '@/lib/utils'

const STATES = {
  checking: { label: 'Checking API connection…', dot: 'bg-muted-foreground/50' },
  up: { label: 'API connected', dot: 'bg-emerald-500' },
  down: { label: 'API unreachable', dot: 'bg-destructive' },
} as const

/** Small connection indicator for the header; color plus a text label
 * (tooltip and screen-reader text), never color alone. */
export function ApiStatus() {
  const health = useHealth()
  const state = health.isPending ? 'checking' : health.isError ? 'down' : 'up'
  const { label, dot } = STATES[state]

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {/* role="status" announces changes; the tooltip is a sighted-mouse extra. */}
        <span role="status" className="flex size-8 items-center justify-center">
          <span className={cn('size-2 rounded-full', dot)} aria-hidden />
          <span className="sr-only">{label}</span>
        </span>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}
