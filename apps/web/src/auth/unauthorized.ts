// Author(s): Kaitlyn Clevidence
// Start date: 2026-12-01
// P5: MVP
// Purpose: lets any part of the app say "the server answered 401" 

type Listener = () => void
const listeners = new Set<Listener>()

export function onUnauthorized(listener: Listener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function reportUnauthorized() {
  for (const listener of [...listeners]) listener()
}
