import { useEffect, useRef } from 'react'
import L from 'leaflet'
import { Circle, MapContainer, Marker, TileLayer, Tooltip, useMap, useMapEvents } from 'react-leaflet'
import type { Estacion } from '../types'
import { codigoEstado } from '../ui/Estado'

/** Punto mínimo para dibujar una bicicleta; sirve para resultados de búsqueda y para la flota. */
export interface PuntoBici { id: string; bateria: number; estado: string; latitud: number; longitud: number; estacion?: string }
export interface Centro { lat: number; lng: number; etiqueta?: string; gps?: boolean }

interface Props {
  centro?: Centro | null
  radioMetros?: number
  bicicletas: PuntoBici[]
  estaciones?: Estacion[]
  seleccionId?: string | null
  bateriaMinima?: number
  /** radio: encuadra el círculo de búsqueda; puntos: encuadra todas las bicicletas; fijo: centra en el centro. */
  encuadre?: 'radio' | 'puntos' | 'fijo'
  interactivo?: boolean
  onSeleccionar?: (id: string) => void
  onEstacion?: (e: Estacion) => void
  onMapa?: (m: L.Map) => void
  /** En móvil la hoja inferior y el buscador tapan parte del mapa: el encuadre se hace en la zona visible. */
  hojaMovil?: boolean
  className?: string
}

/** Márgenes [arriba, abajo] en píxeles que quedan cubiertos por la interfaz flotante. */
function margenes(map: L.Map, hojaMovil?: boolean): [number, number] {
  if (!hojaMovil) return [0, 0]
  const alto = map.getSize().y
  return [88, Math.min(alto * 0.52, 470)]
}
function opcionesAjuste(map: L.Map, hojaMovil: boolean | undefined, base: number): L.FitBoundsOptions {
  const [arriba, abajo] = margenes(map, hojaMovil)
  return { paddingTopLeft: [base, base + arriba], paddingBottomRight: [base, base + abajo], animate: false }
}

const ICONO_RAYO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z"/></svg>'
const ICONO_LLAVE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76Z" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>'

/** Variante visual según las reglas del backend: estado y batería mínima. */
export function varianteBici(b: { estado: string; bateria: number }, minima = 20) {
  const estado = codigoEstado(b.estado)
  if (estado === 'EN_MANTENIMIENTO') return 'mk-mant'
  if (estado === 'EN_USO') return 'mk-uso'
  if (b.bateria < minima) return 'mk-critica'
  return b.bateria < 40 ? 'mk-baja' : 'mk-ok'
}

const cache = new Map<string, L.DivIcon>()
function iconoBici(bateria: number, variante: string, seleccionada: boolean) {
  const clave = `${bateria}|${variante}|${seleccionada}`
  let icono = cache.get(clave)
  if (!icono) {
    const simbolo = variante === 'mk-mant' ? ICONO_LLAVE : ICONO_RAYO
    icono = L.divIcon({
      className: 'mk-contenedor',
      html: `<div class="mk ${variante}${seleccionada ? ' mk-sel' : ''}">${seleccionada ? '<span class="mk-pulso"></span>' : ''}<span class="mk-pin">${simbolo}<b>${bateria}</b></span></div>`,
      iconSize: [48, 40],
      iconAnchor: [24, 38],
    })
    cache.set(clave, icono)
  }
  return icono
}

const iconoUsuario = (gps: boolean) => L.divIcon({
  className: 'mk-contenedor',
  html: `<div class="mk-usuario${gps ? '' : ' mk-usuario-estacion'}"><span></span></div>`,
  iconSize: [24, 24], iconAnchor: [12, 12],
})

const iconoEstacion = L.divIcon({
  className: 'mk-contenedor',
  html: '<div class="mk-estacion"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 17V7h3a3 3 0 0 1 0 6h-3"/></svg></div>',
  iconSize: [26, 26], iconAnchor: [13, 13],
})

function Encuadre({ centro, radio, puntos, estaciones, modo, hojaMovil }: { centro?: Centro | null; radio?: number; puntos: PuntoBici[]; estaciones: Estacion[]; modo: Props['encuadre']; hojaMovil?: boolean }) {
  const map = useMap()
  const hecho = useRef(false)
  const lat = centro?.lat, lng = centro?.lng
  useEffect(() => {
    if (modo === 'radio' && lat !== undefined && lng !== undefined && radio) {
      // Ajuste inmediato: evita animaciones sobre capas que se desmontan al cambiar de pantalla.
      map.fitBounds(L.latLng(lat, lng).toBounds(radio * 2.15), opcionesAjuste(map, hojaMovil, 16))
    } else if (modo === 'fijo' && lat !== undefined && lng !== undefined) {
      map.setView([lat, lng], 16, { animate: false })
    }
  }, [lat, lng, radio, modo, map, hojaMovil])
  // Sin punto de búsqueda todavía: se muestra la red completa de estaciones.
  const sinCentro = useRef(false)
  useEffect(() => {
    if (modo !== 'radio' || lat !== undefined || sinCentro.current || estaciones.length === 0) return
    sinCentro.current = true
    map.fitBounds(L.latLngBounds(estaciones.map((e) => [e.latitud, e.longitud] as [number, number])), opcionesAjuste(map, hojaMovil, 32))
  }, [modo, lat, estaciones, map])
  useEffect(() => {
    if (modo !== 'puntos' || hecho.current || puntos.length === 0) return
    hecho.current = true
    if (puntos.length === 1) { map.setView([puntos[0].latitud, puntos[0].longitud], 17, { animate: false }); return }
    map.fitBounds(L.latLngBounds(puntos.map((p) => [p.latitud, p.longitud] as [number, number])), { padding: [36, 36], animate: false })
  }, [modo, puntos, map])
  return null
}

/** Centra suavemente la bicicleta seleccionada sin cambiar el zoom elegido por la persona. */
function EnfocarSeleccion({ punto, hojaMovil }: { punto?: PuntoBici; hojaMovil?: boolean }) {
  const map = useMap()
  useEffect(() => {
    if (!punto) return
    const reducido = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    // Con hoja inferior, el centro útil está más arriba: se desplaza el destino la mitad de lo cubierto.
    // Con poco zoom se acerca lo justo para distinguir la bicicleta entre las vecinas.
    const zoom = Math.max(map.getZoom(), 16)
    const [arriba, abajo] = margenes(map, hojaMovil)
    const destino = map.unproject(map.project([punto.latitud, punto.longitud], zoom).add([0, (abajo - arriba) / 2]), zoom)
    map.setView(destino, zoom, { animate: !reducido, duration: 0.45 } as L.ZoomPanOptions)
    // Al desmontar, react-leaflet ya eliminó el mapa: solo se detiene la animación si el mapa sigue vivo.
    return () => { if ((map as unknown as { _mapPane?: HTMLElement })._mapPane) { try { map.stop() } catch { /* mapa ya eliminado */ } } }
  }, [punto?.id, map]) // eslint-disable-line react-hooks/exhaustive-deps
  return null
}

/** Con poco zoom los marcadores se reducen a puntos para mantener legible la distribución geográfica. */
function ClaseZoom() {
  const map = useMapEvents({ zoomend: () => aplicar() })
  const aplicar = () => { map.getContainer().classList.toggle('zoom-lejos', map.getZoom() < 15) }
  useEffect(aplicar, []) // eslint-disable-line react-hooks/exhaustive-deps
  return null
}

function Exponer({ onMapa }: { onMapa?: (m: L.Map) => void }) {
  const map = useMap()
  useEffect(() => { onMapa?.(map) }, [map, onMapa])
  return null
}

export default function MapaBicicletas({ centro, radioMetros, bicicletas, estaciones = [], seleccionId, bateriaMinima = 20, encuadre = 'radio', interactivo = true, onSeleccionar, onEstacion, onMapa, hojaMovil, className = '' }: Props) {
  const inicial: [number, number] = centro ? [centro.lat, centro.lng]
    : bicicletas[0] ? [bicicletas[0].latitud, bicicletas[0].longitud]
    : estaciones.length ? [estaciones.reduce((s, e) => s + e.latitud, 0) / estaciones.length, estaciones.reduce((s, e) => s + e.longitud, 0) / estaciones.length]
    : [0, 0]
  const seleccion = bicicletas.find((b) => b.id === seleccionId)
  return (
    <div className={`mapa ${className}`}>
      <MapContainer center={inicial} zoom={centro || estaciones.length ? 14 : 2} zoomControl={false} scrollWheelZoom={interactivo}
        dragging={interactivo} doubleClickZoom={interactivo} touchZoom={interactivo} keyboard={interactivo} style={{ height: '100%' }}>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" maxZoom={19}
        />
        <Exponer onMapa={onMapa} />
        <ClaseZoom />
        <Encuadre centro={centro} radio={radioMetros} puntos={bicicletas} estaciones={estaciones} modo={encuadre} hojaMovil={hojaMovil} />
        <EnfocarSeleccion punto={seleccion} hojaMovil={hojaMovil} />
        {centro && radioMetros && <Circle key={radioMetros} center={[centro.lat, centro.lng]} radius={radioMetros}
          pathOptions={{ color: '#1B4D3A', weight: 1.5, dashArray: '5 7', fillColor: '#B4E61E', fillOpacity: 0.07, className: 'radio-busqueda' }} />}
        {estaciones.map((e) => <Marker key={e.id} position={[e.latitud, e.longitud]} icon={iconoEstacion} zIndexOffset={-200}
          eventHandlers={{ click: () => onEstacion?.(e) }} keyboard={interactivo} title={`Estación ${e.nombre}`}>
          <Tooltip direction="top" offset={[0, -12]} className="tip">{e.nombre}{e.referencia ? <><br /><small>{e.referencia}</small></> : null}</Tooltip>
        </Marker>)}
        {centro && <Marker position={[centro.lat, centro.lng]} icon={iconoUsuario(!!centro.gps)} zIndexOffset={300} interactive={false} />}
        {bicicletas.map((b) => <Marker key={b.id} position={[b.latitud, b.longitud]} title={`Bicicleta ${b.id}, batería ${b.bateria} %`}
          icon={iconoBici(b.bateria, varianteBici(b, bateriaMinima), b.id === seleccionId)} zIndexOffset={b.id === seleccionId ? 1000 : 0}
          eventHandlers={{ click: () => onSeleccionar?.(b.id) }} />)}
      </MapContainer>
    </div>
  )
}

/** Controles flotantes propios, accesibles con teclado; operan sobre la instancia de Leaflet. */
export function ControlesMapa({ mapa, onLocalizar, onActualizar, actualizando, localizando }: { mapa: L.Map | null; onLocalizar?: () => void; onActualizar?: () => void; actualizando?: boolean; localizando?: boolean }) {
  return <div className="controles-mapa">
    <div className="control-grupo">
      <button className="control" aria-label="Acercar" onClick={() => mapa?.zoomIn()}><svg viewBox="0 0 24 24" className="icono" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg></button>
      <button className="control" aria-label="Alejar" onClick={() => mapa?.zoomOut()}><svg viewBox="0 0 24 24" className="icono" aria-hidden="true"><path d="M5 12h14" /></svg></button>
    </div>
    {onLocalizar && <button className={`control${localizando ? ' girando-suave' : ''}`} aria-label="Usar mi ubicación" onClick={onLocalizar}><svg viewBox="0 0 24 24" className="icono" aria-hidden="true"><path d="M3 11 21 3l-8 18-2-8-8-2Z" /></svg></button>}
    {onActualizar && <button className="control" aria-label="Actualizar disponibilidad" onClick={onActualizar} disabled={actualizando}><svg viewBox="0 0 24 24" className={`icono${actualizando ? ' girando' : ''}`} aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36L21 8" /><path d="M21 3v5h-5" /></svg></button>}
  </div>
}
