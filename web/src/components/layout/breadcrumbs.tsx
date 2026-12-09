import { Link, useMatches } from '@tanstack/react-router'
import { Fragment } from 'react'

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb'

declare module '@tanstack/react-router' {
  interface StaticDataRouteOption {
    /** Static breadcrumb label for the route. */
    crumb?: string
    /** Search params for the crumb's link, read when rendered (e.g. to
     * return to the list as it was last viewed). */
    crumbSearch?: () => Record<string, unknown>
  }
}

interface Crumb {
  label: string
  pathname: string
  search?: Record<string, unknown>
}

/** A route's crumb: its static label, or one its loader returned
 * (e.g. a patient's name). */
function crumbOf(match: { staticData: { crumb?: string }; loaderData?: unknown }) {
  const fromLoader = (match.loaderData as { crumb?: unknown } | undefined)?.crumb
  return typeof fromLoader === 'string' ? fromLoader : match.staticData.crumb
}

export function Breadcrumbs() {
  const crumbs = useMatches({
    select: (matches) =>
      matches.flatMap((match): Crumb[] => {
        const label = crumbOf(match)
        return label
          ? [{ label, pathname: match.pathname, search: match.staticData.crumbSearch?.() }]
          : []
      }),
  })

  if (crumbs.length === 0) return null

  return (
    <Breadcrumb>
      <BreadcrumbList>
        {crumbs.map((crumb, index) => {
          const isLast = index === crumbs.length - 1
          return (
            <Fragment key={crumb.pathname}>
              {index > 0 && <BreadcrumbSeparator />}
              <BreadcrumbItem>
                {isLast ? (
                  <BreadcrumbPage>{crumb.label}</BreadcrumbPage>
                ) : (
                  <BreadcrumbLink asChild>
                    <Link to={crumb.pathname} search={crumb.search}>
                      {crumb.label}
                    </Link>
                  </BreadcrumbLink>
                )}
              </BreadcrumbItem>
            </Fragment>
          )
        })}
      </BreadcrumbList>
    </Breadcrumb>
  )
}
