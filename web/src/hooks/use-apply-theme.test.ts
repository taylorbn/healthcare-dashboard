import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { useThemeStore } from '@/store/theme'

import { resolveTheme, useApplyTheme } from './use-apply-theme'

describe('resolveTheme', () => {
  it('uses an explicit choice as-is', () => {
    expect(resolveTheme('dark', false)).toBe('dark')
    expect(resolveTheme('light', true)).toBe('light')
  })

  it('follows the OS preference for system', () => {
    expect(resolveTheme('system', true)).toBe('dark')
    expect(resolveTheme('system', false)).toBe('light')
  })
})

describe('useApplyTheme', () => {
  afterEach(() => useThemeStore.setState({ theme: 'system' }))

  it('toggles the dark class on <html> as the stored theme changes', () => {
    renderHook(() => useApplyTheme())

    act(() => useThemeStore.getState().setTheme('dark'))
    expect(document.documentElement).toHaveClass('dark')

    act(() => useThemeStore.getState().setTheme('light'))
    expect(document.documentElement).not.toHaveClass('dark')
  })
})
