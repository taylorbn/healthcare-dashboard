import type { ReactNode } from 'react'

import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar'
import { TooltipProvider } from '@/components/ui/tooltip'

import { AppHeader } from './app-header'
import { AppSidebar } from './app-sidebar'

// Written by the shadcn sidebar whenever it's toggled; it doesn't read it back.
const SIDEBAR_COOKIE = 'sidebar_state'
// Below this width the sidebar starts collapsed to icons, leaving room for tables.
const EXPANDED_MIN_WIDTH = 1280

/** The user's last choice if there is one, otherwise expanded on wide screens. */
function initialSidebarOpen(): boolean {
  const saved = document.cookie
    .split('; ')
    .find((entry) => entry.startsWith(`${SIDEBAR_COOKIE}=`))
    ?.split('=')[1]
  if (saved === 'true' || saved === 'false') return saved === 'true'
  return window.innerWidth >= EXPANDED_MIN_WIDTH
}

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <TooltipProvider delayDuration={300}>
      <SidebarProvider defaultOpen={initialSidebarOpen()}>
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:text-sm focus:shadow-md focus:ring-[3px] focus:ring-ring/50"
        >
          Skip to content
        </a>
        <AppSidebar />
        <SidebarInset className="bg-muted/30">
          <AppHeader />
          <main
            id="main"
            tabIndex={-1}
            className="mx-auto w-full max-w-7xl flex-1 px-6 py-6 outline-none lg:px-8"
          >
            {children}
          </main>
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  )
}
