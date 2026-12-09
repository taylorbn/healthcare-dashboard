import { Link } from '@tanstack/react-router'

import { Button } from '@/components/ui/button'

/** Rendered inside the app shell for unknown URLs, so navigation stays usable. */
export function NotFound() {
  return (
    <div className="flex flex-col items-center justify-center py-24 text-center">
      <p className="text-6xl font-semibold tracking-tight text-muted-foreground/40 tabular-nums">
        404
      </p>
      <h1 className="mt-4 text-xl font-semibold tracking-tight">Page not found</h1>
      <p className="mt-2 max-w-sm text-sm text-muted-foreground">
        The page you're looking for doesn't exist or may have moved.
      </p>
      <Button asChild className="mt-6">
        <Link to="/">Back to dashboard</Link>
      </Button>
    </div>
  )
}
