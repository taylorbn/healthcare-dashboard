import type { CSSProperties } from 'react'
import { Toaster as Sonner, type ToasterProps } from 'sonner'

import { useThemeStore } from '@/store/theme'

/**
 * shadcn's sonner wrapper, reading the theme from the app's store instead of
 * `next-themes`. Sonner resolves `system` against the OS preference itself,
 * matching what `useApplyTheme` does for the page.
 */
function Toaster(props: ToasterProps) {
  const theme = useThemeStore((state) => state.theme)

  return (
    <Sonner
      theme={theme}
      className="toaster group"
      style={
        {
          '--normal-bg': 'var(--popover)',
          '--normal-text': 'var(--popover-foreground)',
          '--normal-border': 'var(--border)',
        } as CSSProperties
      }
      {...props}
    />
  )
}

export { Toaster }
