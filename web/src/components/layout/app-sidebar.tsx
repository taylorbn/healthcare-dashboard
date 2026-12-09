import { Link, useMatchRoute } from '@tanstack/react-router'
import { HeartPulse, LayoutDashboard, type LucideIcon, Users } from 'lucide-react'

import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from '@/components/ui/sidebar'
import { APP_NAME } from '@/lib/app'

interface NavItem {
  label: string
  to: '/' | '/patients'
  icon: LucideIcon
  /** Also active on nested routes (e.g. /patients/:id). */
  matchNested: boolean
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', to: '/', icon: LayoutDashboard, matchNested: false },
  { label: 'Patients', to: '/patients', icon: Users, matchNested: true },
]

export function AppSidebar() {
  const matchRoute = useMatchRoute()

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild tooltip={APP_NAME}>
              <Link to="/">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand text-brand-foreground">
                  <HeartPulse className="size-4" />
                </span>
                <span className="font-semibold tracking-tight">{APP_NAME}</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <nav aria-label="Main">
            <SidebarMenu>
              {NAV_ITEMS.map(({ label, to, icon: Icon, matchNested }) => {
                const isActive = Boolean(matchRoute({ to, fuzzy: matchNested }))
                return (
                  <SidebarMenuItem key={to}>
                    <SidebarMenuButton
                      asChild
                      isActive={isActive}
                      tooltip={label}
                      className="data-[active=true]:bg-brand/10 data-[active=true]:text-brand"
                    >
                      <Link to={to} aria-current={isActive ? 'page' : undefined}>
                        <Icon />
                        <span>{label}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                )
              })}
            </SidebarMenu>
          </nav>
        </SidebarGroup>
      </SidebarContent>

      <SidebarRail />
    </Sidebar>
  )
}
