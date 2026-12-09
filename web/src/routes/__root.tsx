import { TanStackRouterDevtools } from '@tanstack/react-router-devtools'
import { createRootRouteWithContext, Outlet } from '@tanstack/react-router'

import { useApplyTheme } from '@/hooks/use-apply-theme'
import type { RouterContext } from '@/router'

export const Route = createRootRouteWithContext<RouterContext>()({
  component: RootLayout,
})

function RootLayout() {
  useApplyTheme()

  return (
    <>
      <Outlet />
      <TanStackRouterDevtools />
    </>
  )
}
