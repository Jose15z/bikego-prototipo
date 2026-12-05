import { useEffect, useState } from 'react'
import { api } from '../api'
import type { Config } from '../types'

let pendiente: Promise<Config> | null = null

/** Tarifas y límites vienen del backend (GET /api/config); no se duplican en el cliente. */
export function useConfig() {
  const [config, setConfig] = useState<Config | null>(null)
  useEffect(() => {
    let vivo = true
    pendiente ??= api.config().catch((e) => { pendiente = null; throw e })
    pendiente.then((c) => { if (vivo) setConfig(c) }).catch(() => undefined)
    return () => { vivo = false }
  }, [])
  return config
}
