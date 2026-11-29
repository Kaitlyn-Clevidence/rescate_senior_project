// Author(s): Kaitlyn Clevidence
// Started: 11-28-2026
// P5: MVP
// Purpose: which look is on screen right now, light or dark

import { useEffect, useState } from 'react'

export type Mode = 'light' | 'dark'

function read(): Mode {
  const forced = document.documentElement.getAttribute('data-theme')
  if (forced === 'light' || forced === 'dark') return forced
  const prefersDark =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
  return prefersDark ? 'dark' : 'light'
}

export function useResolvedMode(): Mode {
  const [mode, setMode] = useState<Mode>(read)

  useEffect(() => {
    const update = () => setMode(read())

    const observer = new MutationObserver(update)
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    })

    const query =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-color-scheme: dark)')
        : null
    query?.addEventListener('change', update)
    update()

    return () => {
      observer.disconnect()
      query?.removeEventListener('change', update)
    }
  }, [])

  return mode
}
