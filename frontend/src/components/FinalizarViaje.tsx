import { useEffect, useState } from 'react'
import { MapContainer, Marker, TileLayer, Tooltip } from 'react-leaflet'
import L from 'leaflet'
import { api, formatoDistancia } from '../api'
import type { Estacion, Zona } from '../types'
import { posicionGPS } from './IncidenteForm'
import Icono from './Icono'
import { Alerta } from '../ui/Estado'

type Posicion = { lat: number; lng: number; precision: number }
const iconoZona = (dentro: boolean) => L.divIcon({ className: 'mk-contenedor', html: `<div class="mk-zona${dentro ? ' dentro' : ''}"></div>`, iconSize: [22, 22], iconAnchor: [11, 11] })
const iconoYo = L.divIcon({ className: 'mk-contenedor', html: '<div class="mk-usuario"><span></span></div>', iconSize: [24, 24], iconAnchor: [12, 12] })

/** F-05: finalizar en zona habilitada con precisión de 30 m o menos; el servidor confirma el cierre del candado. */
export default function FinalizarViaje({ id, onFinalizado }: { id: number; onFinalizado: (id: number) => void }) {
  const [estaciones, setEstaciones] = useState<Estacion[]>([])
  const [posicion, setPosicion] = useState<Posicion | null>(null)
  const [zonas, setZonas] = useState<Zona[]>([])
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState<'' | 'gps' | 'zona' | 'cerrar'>('')
  const [simulacion, setSimulacion] = useState(false)
  useEffect(() => { api.estaciones().then(setEstaciones).catch((e) => setError(e.message)) }, [])

  const comprobar = async (p: Posicion) => {
    setError(''); setPosicion(null); setZonas([])
    if (p.precision > 30) { setError('La precisión debe ser de 30 m o menos. Intenta de nuevo al aire libre.'); return }
    const z = await api.zonas(p.lat, p.lng); setPosicion(p); setZonas(z)
  }
  const gps = async () => {
    setOcupado('gps'); setSimulacion(false)
    try { const p = await posicionGPS(); await comprobar({ lat: p.coords.latitude, lng: p.coords.longitude, precision: p.coords.accuracy }) }
    catch (e) { setError(e instanceof Error ? e.message : 'No pudimos obtener tu ubicación') }
    finally { setOcupado('') }
  }
  const porEstacion = async (idEstacion: string) => {
    const est = estaciones.find((s) => s.id === idEstacion); if (!est) return
    setSimulacion(true); setOcupado('zona')
    try { await comprobar({ lat: est.latitud, lng: est.longitud, precision: 0 }) } catch (e) { setError(e instanceof Error ? e.message : 'Error al consultar zonas') }
    finally { setOcupado('') }
  }
  const finalizar = async () => {
    if (!posicion) return
    setOcupado('cerrar'); setError('')
    try {
      // Revalidar una posición GPS real al confirmar para evitar cerrar con una lectura antigua.
      const p = simulacion ? posicion : await posicionGPS().then((p) => ({ lat: p.coords.latitude, lng: p.coords.longitude, precision: p.coords.accuracy }))
      await api.finalizar(id, p.lat, p.lng, p.precision)
      try { await api.pagar(id) } catch { /* El recibo conserva el pago pendiente para poder reintentar. */ }
      onFinalizado(id)
    } catch (e) { setError(e instanceof Error ? e.message : 'No pudimos finalizar el viaje') }
    finally { setOcupado('') }
  }
  const dentro = zonas.find((z) => z.dentro)
  const paso = !posicion ? 1 : dentro ? 3 : 2

  return <section className="tarjeta finalizar">
    <h2 className="titulo-seccion">Finalizar viaje</h2>
    <ol className="pasos-finalizar">
      <li className={paso > 1 ? 'hecho' : 'actual'}>Ubicación</li><li className={paso === 3 ? 'hecho' : paso === 2 ? 'actual' : ''}>Zona habilitada</li><li className={paso === 3 ? 'actual' : ''}>Confirmar</li>
    </ol>
    <p className="nota">Estaciona en una zona habilitada. Confirmaremos el cierre del candado antes de terminar tu viaje.</p>
    <div className="finalizar-opciones">
      <button className="btn btn-oscuro" onClick={gps} disabled={!!ocupado}><Icono nombre="localizar" /> {ocupado === 'gps' ? 'Obteniendo ubicación…' : 'Comprobar mi ubicación GPS'}</button>
      <div className="campo"><label htmlFor="estacion-devolucion">O elige la estación de devolución</label>
        <select id="estacion-devolucion" disabled={!!ocupado} defaultValue="" onChange={(e) => porEstacion(e.target.value)}>
          <option value="" disabled>Selecciona una estación</option>{estaciones.map((e) => <option value={e.id} key={e.id}>{e.nombre}</option>)}</select></div>
    </div>
    {posicion && zonas.length > 0 && <>
      <div className="mapa-zonas"><MapContainer center={[posicion.lat, posicion.lng]} zoom={16} zoomControl={false} scrollWheelZoom={false} style={{ height: '100%' }}>
        <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" maxZoom={19} />
        <Marker position={[posicion.lat, posicion.lng]} icon={iconoYo} />
        {zonas.slice(0, 5).map((z) => <Marker key={z.id} position={[z.latitud, z.longitud]} icon={iconoZona(z.dentro)}><Tooltip>{z.nombre} · {formatoDistancia(z.distanciaMetros)}</Tooltip></Marker>)}
      </MapContainer></div>
      {dentro ? <Alerta tono="ok" titulo={`Zona habilitada: ${dentro.nombre}`}>Puedes finalizar tu viaje aquí.</Alerta>
        : <Alerta tono="aviso" titulo="Estás fuera de zona">La más cercana es {zonas[0].nombre}, a {formatoDistancia(zonas[0].distanciaMetros)}. Acércate y vuelve a comprobar.</Alerta>}
    </>}
    {error && <p className="error-texto" role="alert">{error}</p>}
    <button className="btn btn-primario btn-grande btn-bloque" disabled={!!ocupado || !posicion || !dentro} onClick={finalizar}>
      <Icono nombre="candado" /> {ocupado === 'cerrar' ? 'Cerrando candado…' : 'Finalizar viaje y pagar'}</button>
  </section>
}
