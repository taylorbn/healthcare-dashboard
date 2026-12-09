import { useEffect } from 'react'

import { type Theme, useThemeStore } from '@/store/theme'

const DARK_QUERY = '(prefers-color-scheme: dark)'

export function resolveTheme(theme: Theme, prefersDark: boolean): 'light' | 'dark' {
  if (theme === 'system') return prefersDark ? 'dark' : 'light'
  return theme
}

function apply(resolved: 'light' | 'dark') {
  const root = document.documentElement
  root.classList.toggle('dark', resolved === 'dark')
  // Native controls (scrollbars, date inputs) follow the theme too.
  root.style.colorScheme = resolved
}

/** Keeps the `dark` class on <html> in sync with the stored theme, and with
 * the OS preference while the theme is `system`. Mount once, at the root. */
export function useApplyTheme() {
  const theme = useThemeStore((state) => state.theme)

  useEffect(() => {
    const media = window.matchMedia(DARK_QUERY)
    apply(resolveTheme(theme, media.matches))
    if (theme !== 'system') return

    const onChange = (event: MediaQueryListEvent) => apply(resolveTheme(theme, event.matches))
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [theme])
}
