import { useEffect, useMemo, useRef, useState } from 'react'
import type L from 'leaflet'
import Icono from '../components/Icono'
import MapaBicicletas, { ControlesMapa } from '../components/MapaBicicletas'
import { formatoDistancia } from '../api'
import { MENSAJE_PERMISO, useExplorar } from '../hooks/useExplorar'
import type { Bicicleta, Config, Ubicacion } from '../types'
import { BateriaAnillo, BateriaBarra, nivelBateria } from '../ui/Bateria'
import { Alerta, EstadoBici, EstadoVacio, FilaEsqueleto, esAlquilable } from '../ui/Estado'
import HojaInferior, { type EstadoHoja } from '../ui/HojaInferior'
import IlustracionBici from '../ui/IlustracionBici'

interface Props {
  ubicacion: Ubicacion | null
  onUbicacion: (u: Ubicacion) => void
  onDetalle: (id: string) => void
  onAlquilar: (id: string) => void
  onQr: () => void
  esMovil: boolean
  config: Config | null
}

const km = (m: number) => `${(m / 1000).toLocaleString('es-CO')} km`
const hace = (d: Date | null, ahora: number) => {
  if (!d) return ''
  const s = Math.round((ahora - d.getTime()) / 1000)
  return s < 10 ? 'Actualizado ahora' : s < 60 ? `Actualizado hace ${s} s` : `Actualizado hace ${Math.round(s / 60)} min`
}

/** F-01 Consultar bicicletas disponibles cercanas: mapa protagonista con hoja inferior (móvil) o panel contextual (escritorio). */
export default function MapaScreen({ ubicacion, onUbicacion, onDetalle, onAlquilar, onQr, esMovil, config }: Props) {
  const ex = useExplorar(ubicacion, onUbicacion, config)
  const minima = config?.bateriaMinima ?? 20
  const [mapa, setMapa] = useState<L.Map | null>(null)
  const [seleccionId, setSeleccionId] = useState<string | null>(null)
  const [ultimaSeleccion, setUltimaSeleccion] = useState<Bicicleta | null>(null)
  const [hoja, setHoja] = useState<EstadoHoja>('media')
  const [panelAbierto, setPanelAbierto] = useState(true)
  const [buscador, setBuscador] = useState(false)
  const [ahora, setAhora] = useState(Date.now())
  useEffect(() => { const t = setInterval(() => setAhora(Date.now()), 10000); return () => clearInterval(t) }, [])

  const bicis = ex.busqueda?.bicicletas ?? []
  const seleccion = bicis.find((b) => b.id === seleccionId) ?? null
  // Si la bici elegida desaparece de los resultados (alquilada, mantenimiento o batería), se informa en lugar de ofrecerla.
  const yaNoDisponible = !!seleccionId && !!ex.busqueda && !seleccion && ultimaSeleccion?.id === seleccionId
  const seleccionar = (id: string) => {
    setSeleccionId(id); setUltimaSeleccion(bicis.find((b) => b.id === id) ?? null)
    if (esMovil) setHoja('media'); else setPanelAbierto(true)
  }
  const cerrarSeleccion = () => { setSeleccionId(null); setUltimaSeleccion(null) }
  useEffect(() => { cerrarSeleccion() }, [ubicacion?.lat, ubicacion?.lng])

  const centro = ubicacion ? { lat: ubicacion.lat, lng: ubicacion.lng, etiqueta: ubicacion.etiqueta, gps: ubicacion.origen === 'gps' } : null
  const masCercana = bicis.length ? bicis.reduce((a, b) => (b.distanciaMetros < a.distanciaMetros ? b : a)) : null
  const mapaNodo = <MapaBicicletas centro={centro} radioMetros={ubicacion ? ex.radio : undefined} bicicletas={bicis} estaciones={ex.estaciones}
    seleccionId={seleccionId} bateriaMinima={minima} onSeleccionar={seleccionar} onMapa={setMapa}
    encuadre="radio" hojaMovil={esMovil} onEstacion={(e) => ex.elegirEstacion(e.id)} />

  const avisoPermiso = !ubicacion && ex.permiso !== 'pendiente' && ex.permiso !== 'concedido'
  const contenidoResultados = <>
    {avisoPermiso && <Alerta tono="aviso" icono="ubicacion" titulo="Elige tu punto de partida"
      acciones={<>{esMovil && <button className="btn btn-oscuro btn-sm" onClick={() => setBuscador(true)}>Elegir estación</button>}
        {ex.permiso !== 'no-soportado' && <button className="btn btn-secundario btn-sm" onClick={ex.pedirUbicacion}>Reintentar ubicación</button>}</>}>
      {MENSAJE_PERMISO[ex.permiso as keyof typeof MENSAJE_PERMISO]}</Alerta>}
    {ubicacion && ex.permiso === 'impreciso' && ubicacion.origen === 'estacion' && <p className="nota">Buscando desde una estación porque el GPS no fue lo bastante preciso.</p>}
    {ex.errorEstaciones && <Alerta tono="error" titulo="No pudimos cargar las estaciones" acciones={<button className="btn btn-secundario btn-sm" onClick={ex.cargarEstaciones}>Reintentar</button>} />}
    {ex.error && <Alerta tono="error" titulo="No pudimos consultar la disponibilidad" acciones={<button className="btn btn-secundario btn-sm" onClick={ex.actualizar}>Reintentar</button>}>{ex.error}</Alerta>}
    {!ubicacion && ex.permiso === 'pendiente' && <div className="lista-esqueleto"><p className="nota"><span className="punto-vivo" /> Buscando tu ubicación…</p><FilaEsqueleto /><FilaEsqueleto /></div>}
    {ubicacion && ex.cargando && !ex.busqueda && <div className="lista-esqueleto"><FilaEsqueleto /><FilaEsqueleto /><FilaEsqueleto /></div>}
    {ex.busqueda && bicis.length === 0 && <EstadoVacio titulo="No hay bicis en este radio" icono="bicicleta"
      acciones={ex.busqueda.puedeAmpliar
        ? <button className="btn btn-primario" onClick={ex.ampliar}>Ampliar a {km(Math.min(ex.radio + 1000, ex.busqueda.radioMaximoMetros))}</button>
        : esMovil ? <button className="btn btn-secundario" onClick={() => setBuscador(true)}>Probar otra estación</button> : null}>
      {ex.busqueda.mensaje ?? 'Prueba con otra estación o un radio mayor.'}</EstadoVacio>}
    {bicis.length > 0 && <ul className="lista-bicis" aria-label="Bicicletas disponibles">{bicis.map((b, i) => <li key={b.id} style={{ ['--i' as string]: Math.min(i, 12) }}>
      <TarjetaBici bici={b} minima={minima} activa={b.id === seleccionId} onClick={() => seleccionar(b.id)} />
    </li>)}</ul>}
  </>

  const panelSeleccion = yaNoDisponible
    ? <div className="panel-bici"><Alerta tono="aviso" titulo={`${seleccionId} ya no está disponible`} acciones={<button className="btn btn-secundario btn-sm" onClick={cerrarSeleccion}>Ver otras bicis</button>}>
        Otra persona la alquiló o cambió su estado mientras mirabas. Elige otra bicicleta cercana.</Alerta></div>
    : seleccion ? <PanelBici bici={seleccion} minima={minima} onCerrar={cerrarSeleccion} onAlquilar={() => onAlquilar(seleccion.id)} onDetalle={() => onDetalle(seleccion.id)} /> : null

  const selectorRadio = <div className="segmentado" role="group" aria-label="Radio de búsqueda">
    {ex.radios.map((r) => <button key={r} className={r === ex.radio ? 'activo' : ''} aria-pressed={r === ex.radio} onClick={() => ex.setRadio(r)}>{r / 1000} km</button>)}
  </div>

  if (esMovil) {
    return <section className="explorar es-movil" aria-label="Explorar bicicletas" data-response-ms={ex.tiempoMs ?? undefined}>
      <div className="explorar-lienzo">{mapaNodo}</div>
      <div className="buscador-flotante">
        <button className="buscador" onClick={() => setBuscador(true)} aria-haspopup="dialog">
          <span className="buscador-icono"><Icono nombre="buscar" /></span>
          <span className="buscador-texto"><strong>Encuentra una bici cerca</strong>
            <small>{ubicacion ? `${ubicacion.origen === 'gps' ? 'Cerca de ti' : ubicacion.etiqueta} · ${km(ex.radio)}` : 'Elige una estación o usa tu ubicación'}</small></span>
        </button>
      </div>
      <div className={`controles-movil hoja-${hoja}`}><ControlesMapa mapa={mapa} onLocalizar={ex.pedirUbicacion} localizando={ex.localizando} onActualizar={ubicacion ? ex.actualizar : undefined} actualizando={ex.cargando} /></div>
      <HojaInferior estado={hoja} onEstado={setHoja} etiqueta="Bicicletas disponibles">
        {panelSeleccion ?? <>
          <div className="resumen-busqueda">
            <div><h1 id="titulo-explorar" aria-live="polite">{ex.busqueda ? `${bicis.length} ${bicis.length === 1 ? 'bici disponible' : 'bicis disponibles'}` : 'Bicis cerca de ti'}</h1>
              <p>{masCercana ? <>La más cercana a <strong>{formatoDistancia(masCercana.distanciaMetros)}</strong> · {hace(ex.actualizadoEn, ahora)}</> : ubicacion ? `En ${km(ex.radio)} a la redonda` : 'Tu próxima bicicleta te espera'}</p></div>
          </div>
          {selectorRadio}
          {contenidoResultados}
          <button className="btn btn-fantasma btn-bloque" onClick={onQr}><Icono nombre="qr" /> Códigos de bicicletas</button>
        </>}
      </HojaInferior>
      {buscador && <SelectorUbicacion ex={ex} ubicacion={ubicacion} onCerrar={() => setBuscador(false)} />}
    </section>
  }

  return <section className={`explorar es-escritorio${panelAbierto ? '' : ' panel-cerrado'}`} aria-labelledby="titulo-explorar" data-response-ms={ex.tiempoMs ?? undefined}>
    <div className="explorar-lienzo">
      {mapaNodo}
      <div className="barra-mapa">
        <div className="campo-estacion">
          <Icono nombre="buscar" />
          <label htmlFor="estacion">Estación</label>
          <select id="estacion" value={ex.estacionElegida?.id ?? ''} onChange={(e) => (e.target.value ? ex.elegirEstacion(e.target.value) : ex.pedirUbicacion())}>
            <option value="">Mi ubicación actual</option>
            {ex.estaciones.map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}
          </select>
        </div>
        {selectorRadio}
      </div>
      {ex.estacionElegida?.referencia && <p className="referencia-estacion"><Icono nombre="estacion" /><span><strong>Punto de encuentro</strong> {ex.estacionElegida.referencia}</span></p>}
      <ControlesMapa mapa={mapa} onLocalizar={ex.pedirUbicacion} localizando={ex.localizando} onActualizar={ubicacion ? ex.actualizar : undefined} actualizando={ex.cargando} />
      <div className="leyenda-mapa" aria-label="Leyenda del mapa">
        <span><i className="ley ley-ok" /> Disponible</span><span><i className="ley ley-baja" /> Batería bajo 40 %</span><span><i className="ley ley-estacion" /> Estación</span><span><i className="ley ley-yo" /> Punto de búsqueda</span>
      </div>
      {!panelAbierto && <button className="btn btn-blanco abrir-panel" onClick={() => setPanelAbierto(true)}><Icono nombre="panel" /> {bicis.length} disponibles</button>}
    </div>
    <aside className="panel-contexto" aria-label="Panel de bicicletas" hidden={!panelAbierto}>
      <header className="panel-cabecera">
        <div><p className="sobretitulo">{ubicacion ? (ubicacion.origen === 'gps' ? 'Cerca de tu ubicación' : `Cerca de ${ubicacion.etiqueta}`) : 'Explorar'}</p>
          <h1 id="titulo-explorar">Bicicletas cerca de ti</h1></div>
        <button className="btn-icono" aria-label="Ocultar panel" onClick={() => setPanelAbierto(false)}><Icono nombre="panel" /></button>
      </header>
      {panelSeleccion ?? <>
        <div className="metricas-busqueda" aria-live="polite">
          <div><strong>{ex.busqueda ? bicis.length : '—'}</strong><span>disponibles</span></div>
          <div><strong>{masCercana ? formatoDistancia(masCercana.distanciaMetros) : '—'}</strong><span>la más cercana</span></div>
          <div><strong>{bicis.length ? `${Math.round(bicis.reduce((s, b) => s + b.bateria, 0) / bicis.length)} %` : '—'}</strong><span>batería media</span></div>
        </div>
        <div className="panel-desplazable">{contenidoResultados}</div>
        <footer className="panel-pie"><span>{hace(ex.actualizadoEn, ahora) || 'Solo se muestran bicis alquilables'}</span><button className="enlace" onClick={onQr}>Códigos de bicicletas <Icono nombre="externo" /></button></footer>
      </>}
    </aside>
  </section>
}

function TarjetaBici({ bici, minima, activa, onClick }: { bici: Bicicleta; minima: number; activa: boolean; onClick: () => void }) {
  const nivel = nivelBateria(bici.bateria, minima)
  return <button className={`tarjeta-bici${activa ? ' activa' : ''}`} onClick={onClick} aria-pressed={activa}
    aria-label={`${bici.id}, ${bici.estacion}, a ${formatoDistancia(bici.distanciaMetros)}, batería ${bici.bateria} por ciento`}>
    <span className="tb-miniatura"><Icono nombre="bicicleta" /></span>
    <span className="tb-info"><strong>{bici.id}</strong><small>{bici.estacion}</small><small className="tb-meta"><Icono nombre="ubicacion" /> {formatoDistancia(bici.distanciaMetros)} · {bici.autonomiaKm.toLocaleString('es-CO')} km de autonomía</small></span>
    <span className={`tb-bateria nivel-${nivel}`}><strong>{bici.bateria}<small>%</small></strong><BateriaBarra valor={bici.bateria} minima={minima} /></span>
  </button>
}

function PanelBici({ bici, minima, onCerrar, onAlquilar, onDetalle }: { bici: Bicicleta; minima: number; onCerrar: () => void; onAlquilar: () => void; onDetalle: () => void }) {
  const alquilable = esAlquilable(bici, minima)
  return <div className="panel-bici" aria-live="polite">
    <div className="pb-cabecera">
      <div><p className="sobretitulo">Bicicleta eléctrica</p><h2>{bici.id}</h2><EstadoBici estado={bici.estado} bateria={bici.bateria} minima={minima} /></div>
      <button className="btn-icono" aria-label="Cerrar detalle de la bicicleta" onClick={onCerrar}><Icono nombre="cerrar" /></button>
    </div>
    <div className="pb-heroe"><IlustracionBici /><BateriaAnillo valor={bici.bateria} minima={minima} /></div>
    <dl className="datos-rejilla">
      <div><dt><Icono nombre="ruta" /> Autonomía</dt><dd>{bici.autonomiaKm.toLocaleString('es-CO')} km</dd></div>
      <div><dt><Icono nombre="ubicacion" /> Distancia</dt><dd>{bici.distanciaMetros >= 0 ? formatoDistancia(bici.distanciaMetros) : '—'}</dd></div>
      <div className="ancho"><dt><Icono nombre="estacion" /> Estación</dt><dd>{bici.estacion}</dd></div>
    </dl>
    <div className="pb-acciones">
      <button className="btn btn-primario btn-grande" onClick={onAlquilar} disabled={!alquilable}><Icono nombre="abierto" /> {alquilable ? 'Alquilar esta bici' : 'No disponible para alquilar'}</button>
      <button className="btn btn-secundario" onClick={onDetalle}>Ver detalles</button>
    </div>
    <p className="nota"><Icono nombre="escudo" /> Revalidamos la disponibilidad con el servidor antes de desbloquear.</p>
  </div>
}

function SelectorUbicacion({ ex, ubicacion, onCerrar }: { ex: ReturnType<typeof useExplorar>; ubicacion: Ubicacion | null; onCerrar: () => void }) {
  const [texto, setTexto] = useState('')
  const entrada = useRef<HTMLInputElement>(null)
  useEffect(() => {
    entrada.current?.focus()
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') onCerrar() }
    window.addEventListener('keydown', tecla); return () => window.removeEventListener('keydown', tecla)
  }, [onCerrar])
  const normal = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
  const lista = useMemo(() => ex.estaciones.filter((e) => normal(`${e.nombre} ${e.referencia ?? ''}`).includes(normal(texto))), [ex.estaciones, texto])
  return <div className="modal-fondo" onClick={onCerrar}>
    <div className="selector-ubicacion" role="dialog" aria-modal="true" aria-label="Elegir punto de partida" onClick={(e) => e.stopPropagation()}>
      <div className="su-cabecera">
        <div className="su-campo"><Icono nombre="buscar" /><input ref={entrada} type="search" placeholder="Buscar estación o lugar" aria-label="Buscar estación" value={texto} onChange={(e) => setTexto(e.target.value)} /></div>
        <button className="btn btn-fantasma btn-sm" onClick={onCerrar}>Cancelar</button>
      </div>
      <button className={`su-opcion su-gps${ubicacion?.origen === 'gps' ? ' activa' : ''}`} onClick={() => { ex.pedirUbicacion(); onCerrar() }}>
        <span className="su-icono lima"><Icono nombre="localizar" /></span>
        <span><strong>Usar mi ubicación actual</strong><small>{ex.permiso === 'denegado' ? 'Permiso denegado: actívalo en tu navegador' : ex.permiso === 'impreciso' ? 'GPS impreciso (más de 50 m)' : 'Requiere permiso de ubicación'}</small></span>
      </button>
      <p className="su-titulo">Estaciones BikeGo · {lista.length}</p>
      <ul className="su-lista">{lista.map((e) => <li key={e.id}><button className={`su-opcion${ubicacion?.etiqueta === e.nombre ? ' activa' : ''}`} onClick={() => { ex.elegirEstacion(e.id); onCerrar() }}>
        <span className="su-icono"><Icono nombre="estacion" /></span><span><strong>{e.nombre}</strong>{e.referencia && <small>{e.referencia}</small>}</span>
      </button></li>)}</ul>
      {lista.length === 0 && <p className="nota centrado">Ninguna estación coincide con “{texto}”.</p>}
    </div>
  </div>
}
