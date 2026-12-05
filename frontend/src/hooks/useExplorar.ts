import { useCallback, useEffect, useRef, useState } from 'react'
import { api, ApiError } from '../api'
import type { Busqueda, Config, Estacion, Ubicacion } from '../types'

export type Permiso = 'pendiente' | 'concedido' | 'denegado' | 'impreciso' | 'no-soportado'

/**
 * F-01 (SWR-01.1 a SWR-01.5): ubicación GPS o estación manual, radio de 1 a 5 km y
 * resultados tal como los devuelve el backend (solo bicicletas alquilables).
 */
export function useExplorar(ubicacion: Ubicacion | null, onUbicacion: (u: Ubicacion) => void, config: Config | null) {
  const [radioElegido, setRadio] = useState<number | null>(null)
  const [busqueda, setBusqueda] = useState<Busqueda | null>(null)
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [permiso, setPermiso] = useState<Permiso>(ubicacion?.origen === 'gps' ? 'concedido' : 'pendiente')
  const [localizando, setLocalizando] = useState(false)
  const [estaciones, setEstaciones] = useState<Estacion[]>([])
  const [errorEstaciones, setErrorEstaciones] = useState(false)
  const [actualizadoEn, setActualizadoEn] = useState<Date | null>(null)
  const [tiempoMs, setTiempoMs] = useState<number | null>(null)
  const radio = radioElegido ?? config?.radioInicialMetros ?? 1000
  const maximo = config?.radioMaximoMetros ?? 5000
  const radios = Array.from({ length: Math.max(1, Math.floor(maximo / 1000)) }, (_, i) => (i + 1) * 1000)
  const solicitud = useRef(0)

  const pedirUbicacion = useCallback(() => {
    if (!('geolocation' in navigator)) { setPermiso('no-soportado'); return }
    setLocalizando(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocalizando(false)
        if (pos.coords.accuracy > 50) { setPermiso('impreciso'); return }
        setPermiso('concedido')
        onUbicacion({ lat: pos.coords.latitude, lng: pos.coords.longitude, origen: 'gps', precisionMetros: Math.round(pos.coords.accuracy), etiqueta: 'Tu ubicación' })
      },
      () => { setLocalizando(false); setPermiso('denegado') },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
    )
  }, [onUbicacion])

  const cargarEstaciones = useCallback(() => {
    setErrorEstaciones(false)
    api.estaciones().then(setEstaciones).catch(() => setErrorEstaciones(true))
  }, [])

  useEffect(() => {
    cargarEstaciones()
    if (!ubicacion) pedirUbicacion()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const buscar = useCallback(async (u: Ubicacion, r: number, silencioso = false) => {
    const id = ++solicitud.current
    if (!silencioso) { setCargando(true); setError(null) }
    const t0 = performance.now()
    try {
      const b = await api.cercanas(u.lat, u.lng, r)
      if (id !== solicitud.current) return
      setBusqueda(b); setError(null); setActualizadoEn(new Date()); setTiempoMs(Math.round(performance.now() - t0))
    } catch (e) {
      if (id !== solicitud.current) return
      if (!silencioso) setError(e instanceof ApiError ? e.message : 'No fue posible consultar la disponibilidad')
    } finally {
      if (id === solicitud.current) setCargando(false)
    }
  }, [])

  useEffect(() => { if (ubicacion) buscar(ubicacion, radio) }, [ubicacion, radio, buscar])

  // La disponibilidad cambia con otros alquileres: se refresca cada 30 s mientras la pestaña está visible.
  useEffect(() => {
    if (!ubicacion) return
    const t = setInterval(() => { if (document.visibilityState === 'visible') buscar(ubicacion, radio, true) }, 30000)
    return () => clearInterval(t)
  }, [ubicacion, radio, buscar])

  const elegirEstacion = (id: string) => {
    const e = estaciones.find((x) => x.id === id)
    if (e) onUbicacion({ lat: e.latitud, lng: e.longitud, origen: 'estacion', etiqueta: e.nombre })
  }
  const actualizar = () => { if (ubicacion) buscar(ubicacion, radio) }
  const ampliar = () => { if (busqueda) setRadio(Math.min(radio + 1000, busqueda.radioMaximoMetros)) }
  const estacionElegida = ubicacion?.origen === 'estacion' ? estaciones.find((e) => e.nombre === ubicacion.etiqueta) : undefined

  return { radio, radios, setRadio, busqueda, cargando, error, permiso, localizando, estaciones, errorEstaciones, cargarEstaciones,
    actualizadoEn, tiempoMs, pedirUbicacion, elegirEstacion, actualizar, ampliar, estacionElegida }
}

export const MENSAJE_PERMISO: Record<Exclude<Permiso, 'pendiente' | 'concedido'>, string> = {
  denegado: 'No tenemos permiso para usar tu ubicación. Elige una estación para buscar sin compartirla.',
  impreciso: 'La precisión de tu GPS supera los 50 m. Elige una estación o vuelve a intentarlo al aire libre.',
  'no-soportado': 'Este navegador no permite obtener la ubicación. Elige una estación para continuar.',
}
