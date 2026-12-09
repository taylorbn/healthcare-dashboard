import { createRootRouteWithContext, HeadContent, Outlet } from '@tanstack/react-router'
import { TanStackRouterDevtools } from '@tanstack/react-router-devtools'

import { NotFound } from '@/components/common/not-found'
import { AppShell } from '@/components/layout/app-shell'
import { Toaster } from '@/components/ui/sonner'
import { useApplyTheme } from '@/hooks/use-apply-theme'
import { pageTitle } from '@/lib/app'
import type { RouterContext } from '@/router'

export const Route = createRootRouteWithContext<RouterContext>()({
  head: () => ({ meta: [{ title: pageTitle() }] }),
  component: RootLayout,
  notFoundComponent: NotFound,
})

function RootLayout() {
  useApplyTheme()

  return (
    <>
      <HeadContent />
      <AppShell>
        <Outlet />
      </AppShell>
      <Toaster position="bottom-right" closeButton />
      {/* Renders nothing in production builds. */}
      <TanStackRouterDevtools position="bottom-right" />
    </>
  )
}
