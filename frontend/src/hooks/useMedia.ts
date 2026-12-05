import { useSyncExternalStore } from 'react'

/** Suscripción a una media query; la interfaz móvil y la de escritorio comparten datos y lógica. */
export function useMedia(query: string) {
  return useSyncExternalStore(
    (cb) => { const m = window.matchMedia(query); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb) },
    () => window.matchMedia(query).matches,
    () => false,
  )
}

export const useEsMovil = () => useMedia('(max-width: 767px)')
export const useMovimientoReducido = () => useMedia('(prefers-reduced-motion: reduce)')
