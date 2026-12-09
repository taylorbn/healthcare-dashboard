import { TanStackRouterDevtools } from '@tanstack/react-router-devtools'
import { createRootRoute, Outlet } from '@tanstack/react-router'

import { useApplyTheme } from '@/hooks/use-apply-theme'

export const Route = createRootRoute({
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
