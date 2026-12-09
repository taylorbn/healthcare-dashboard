import { createFileRoute } from '@tanstack/react-router'

import { Button } from '@/components/ui/button'
import { useHealth } from '@/lib/api/queries'

export const Route = createFileRoute('/')({
  component: HomePage,
})

function HomePage() {
  const health = useHealth()

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4">
      <h1 className="text-2xl font-semibold">Healthcare Dashboard</h1>
      <p className="text-muted-foreground text-sm">
        API status:{' '}
        {health.isPending ? 'checking…' : health.isError ? 'unreachable' : health.data?.status}
      </p>
      <Button>Get started</Button>
    </main>
  )
}
