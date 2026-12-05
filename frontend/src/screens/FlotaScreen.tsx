import { useEffect, useMemo, useState, type FormEvent } from 'react'
import type L from 'leaflet'
import { api } from '../api'
import BandejaMensajes from '../components/BandejaMensajes'
import Icono, { type NombreIcono } from '../components/Icono'
import MapaBicicletas, { ControlesMapa } from '../components/MapaBicicletas'
import { validarFormulario } from '../components/validarFormulario'
import type { BiciFlota, Config, Evento, Usuario } from '../types'
import { useAvisar } from '../ui/Avisos'
import { BateriaBarra } from '../ui/Bateria'
import { Alerta, Cargando, EstadoBici, EstadoVacio, Insignia } from '../ui/Estado'

type Filtro = 'todas' | 'disponibles' | 'uso' | 'mantenimiento' | 'baja'
type Orden = { campo: 'id' | 'estacion' | 'estado' | 'bateria'; asc: boolean }
const POR_PAGINA = 20

/** F-07/F-08: centro de operación para personal (OPERADOR, TECNICO). El backend rechaza estas consultas a clientes. */
export default function FlotaScreen({ usuario, config, esMovil }: { usuario: Usuario; config: Config | null; esMovil: boolean }) {
  const minima = config?.bateriaMinima ?? 20
  const [bicis, setBicis] = useState<BiciFlota[] | null>(null)
  const [eventos, setEventos] = useState<Evento[]>([])
  const [errorCarga, setErrorCarga] = useState('')
  const [actualizadoEn, setActualizadoEn] = useState<Date | null>(null)
  const [filtroMapa, setFiltroMapa] = useState<Filtro>('todas')
  const [seleccion, setSeleccion] = useState<string | null>(null)
  const [mapa, setMapa] = useState<L.Map | null>(null)
  const [busqueda, setBusqueda] = useState('')
  const [estadoTabla, setEstadoTabla] = useState('')
  const [estacionTabla, setEstacionTabla] = useState('')
  const [orden, setOrden] = useState<Orden>({ campo: 'id', asc: true })
  const [pagina, setPagina] = useState(0)
  const [filtroEventos, setFiltroEventos] = useState('')
  const [tipo, setTipo] = useState('Preventivo')
  const [descripcion, setDescripcion] = useState('')
  const [errorForm, setErrorForm] = useState('')
  const [baterias, setBaterias] = useState<Record<number, number>>({})
  const [ocupado, setOcupado] = useState(false)
  const avisar = useAvisar()

  const cargar = async () => { const [b, e] = await Promise.all([api.flota(), api.eventos()]); setBicis(b); setEventos(e); setActualizadoEn(new Date()); setErrorCarga('') }
  useEffect(() => {
    const refrescar = () => cargar().catch((e) => setErrorCarga(e.message))
    refrescar(); const t = setInterval(refrescar, 30000); return () => clearInterval(t)
  }, [])
  const actuar = async (accion: () => Promise<unknown>, texto: string) => {
    setOcupado(true)
    try { await accion(); await cargar(); avisar(texto) } catch (e) { avisar(e instanceof Error ? e.message : 'No fue posible completar la operación', 'error') } finally { setOcupado(false) }
  }

  const lista = bicis ?? []
  const alquilable = (b: BiciFlota) => b.estado === 'DISPONIBLE' && b.bateria >= minima
  const kpi = useMemo(() => {
    const disp = lista.filter(alquilable).length
    return {
      total: lista.length, disponibles: disp, uso: lista.filter((b) => b.estado === 'EN_USO').length,
      mant: lista.filter((b) => b.estado === 'EN_MANTENIMIENTO').length,
      baja: lista.filter((b) => b.estado === 'DISPONIBLE' && b.bateria < minima).length,
      bateria: lista.length ? Math.round(lista.reduce((s, b) => s + b.bateria, 0) / lista.length) : 0,
      incidentes: eventos.filter((e) => e.clase === 'INCIDENTE' && e.estado === 'ABIERTO').length,
      dispPct: lista.length ? Math.round((disp / lista.length) * 100) : 0,
    }
  }, [lista, eventos, minima]) // eslint-disable-line react-hooks/exhaustive-deps

  const pasaFiltro = (b: BiciFlota, f: Filtro) => f === 'todas' || (f === 'disponibles' && alquilable(b)) || (f === 'uso' && b.estado === 'EN_USO')
    || (f === 'mantenimiento' && b.estado === 'EN_MANTENIMIENTO') || (f === 'baja' && b.estado === 'DISPONIBLE' && b.bateria < minima)
  const enMapa = lista.filter((b) => pasaFiltro(b, filtroMapa))
  const estacionesTabla = useMemo(() => [...new Set(lista.map((b) => b.estacion))].sort(), [lista])
  const tabla = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    const filtradas = lista.filter((b) => (!q || b.id.toLowerCase().includes(q) || b.estacion.toLowerCase().includes(q)) && (!estadoTabla || pasaFiltro(b, estadoTabla as Filtro)) && (!estacionTabla || b.estacion === estacionTabla))
    const k = orden.campo
    return filtradas.sort((a, b) => (a[k] < b[k] ? -1 : a[k] > b[k] ? 1 : 0) * (orden.asc ? 1 : -1))
  }, [lista, busqueda, estadoTabla, estacionTabla, orden]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => setPagina(0), [busqueda, estadoTabla, estacionTabla, orden])
  const paginas = Math.max(1, Math.ceil(tabla.length / POR_PAGINA))
  const visibles = tabla.slice(pagina * POR_PAGINA, (pagina + 1) * POR_PAGINA)
  const rangos = [[0, minima - 1], [minima, 39], [40, 59], [60, 79], [80, 100]].map(([a, z]) => ({ etiqueta: `${a}–${z} %`, n: lista.filter((b) => b.bateria >= a && b.bateria <= z).length, critico: a === 0 }))
  const maxRango = Math.max(1, ...rangos.map((r) => r.n))

  const bici = lista.find((b) => b.id === seleccion) ?? null
  const mantAbierto = (id: string) => eventos.find((e) => e.bicicletaId === id && e.clase === 'MANTENIMIENTO' && e.estado === 'ABIERTO')
  const eventosVisibles = eventos.filter((e) => !filtroEventos || e.bicicletaId === filtroEventos)
  const ordenarPor = (campo: Orden['campo']) => setOrden((o) => ({ campo, asc: o.campo === campo ? !o.asc : true }))

  const crear = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); if (ocupado) return
    const invalido = validarFormulario(e, 'flota-form-error'); if (invalido) { setErrorForm(invalido); return }
    setErrorForm('')
    if (bici) actuar(() => api.mantenimiento({ bicicletaId: bici.id, tipo, descripcion, latitud: bici.latitud, longitud: bici.longitud }), 'Mantenimiento registrado. La bicicleta ya no está disponible en el mapa.').then(() => setDescripcion(''))
  }
  const cerrarMant = (ev: Evento) => actuar(() => api.cerrarMantenimiento(ev.id, baterias[ev.id] ?? 100), 'Mantenimiento cerrado y bicicleta disponible.')

  if (!bicis && !errorCarga) return <div className="pagina"><Cargando texto="Cargando la flota…" /></div>
  const filtros: [Filtro, string, number][] = [['todas', 'Todas', kpi.total], ['disponibles', 'Alquilables', kpi.disponibles], ['uso', 'En uso', kpi.uso], ['mantenimiento', 'Mantenimiento', kpi.mant], ['baja', 'Batería bajo mínimo', kpi.baja]]

  return <div className="pagina pagina-ancha flota">
    <header className="encabezado encabezado-accion">
      <div><p className="sobretitulo">Operación BikeGo · {usuario.rol === 'OPERADOR' ? 'Operación' : 'Servicio técnico'}</p><h1>Centro de flota</h1><p>Cuida las bicicletas y acompaña a quienes están en camino.</p></div>
      <div className="acciones"><span className="nota">{actualizadoEn ? `Actualizado ${actualizadoEn.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })}` : ''}</span>
        <button className="btn btn-secundario" disabled={ocupado} onClick={() => actuar(cargar, 'Información actualizada')}><Icono nombre="refrescar" /> Actualizar</button></div>
    </header>
    {errorCarga && <Alerta tono="error" titulo="No pudimos cargar la flota" acciones={<button className="btn btn-secundario btn-sm" onClick={() => cargar().catch((e) => setErrorCarga(e.message))}>Reintentar</button>}>{errorCarga}</Alerta>}

    <div className="kpis">
      <Kpi icono="bicicleta" titulo="Bicicletas" valor={kpi.total} nota={`${kpi.dispPct} % alquilables`} barra={kpi.dispPct} />
      <Kpi icono="rayo" titulo="Alquilables" valor={kpi.disponibles} nota={`Disponibles con ≥ ${minima} % de batería`} tono="ok" />
      <Kpi icono="ruta" titulo="En uso" valor={kpi.uso} nota="Viajes activos ahora" tono="uso" />
      <Kpi icono="llave" titulo="En mantenimiento" valor={kpi.mant} nota="Fuera del mapa de clientes" tono="aviso" />
      <Kpi icono="bateria" titulo="Batería media" valor={`${kpi.bateria} %`} nota={`${kpi.baja} bajo el mínimo`} />
      <Kpi icono="alerta" titulo="Incidentes abiertos" valor={kpi.incidentes} nota="Reportes por atender" tono={kpi.incidentes ? 'error' : undefined} />
    </div>

    <div className="flota-principal">
      <section className="tarjeta flota-mapa">
        <div className="titulo-con-accion"><h2 className="titulo-seccion">Mapa de la flota</h2><span className="nota">{enMapa.length} visibles</span></div>
        <div className="chips" role="group" aria-label="Filtrar mapa por estado">{filtros.map(([f, t, n]) => <button key={f} className={`chip${filtroMapa === f ? ' activo' : ''}`} aria-pressed={filtroMapa === f} onClick={() => setFiltroMapa(f)}>{t} <span>{n}</span></button>)}</div>
        <div className="flota-lienzo">
          {bicis && <MapaBicicletas bicicletas={enMapa} encuadre="puntos" seleccionId={seleccion} bateriaMinima={minima} onSeleccionar={setSeleccion} onMapa={setMapa} />}
          <ControlesMapa mapa={mapa} />
          <div className="leyenda-mapa"><span><i className="ley ley-ok" /> Alquilable</span><span><i className="ley ley-baja" /> &lt; 40 %</span><span><i className="ley ley-critica" /> Bajo mínimo</span><span><i className="ley ley-uso" /> En uso</span><span><i className="ley ley-mant" /> Mantenimiento</span></div>
        </div>
      </section>

      <aside className="tarjeta flota-panel" aria-label="Detalle de la bicicleta seleccionada">
        {bici ? <>
          <div className="titulo-con-accion"><div><p className="sobretitulo">Bicicleta seleccionada</p><h2>{bici.id}</h2></div><button className="btn-icono" aria-label="Cerrar selección" onClick={() => setSeleccion(null)}><Icono nombre="cerrar" /></button></div>
          <EstadoBici estado={bici.estado} bateria={bici.bateria} minima={minima} />
          <div className="fp-bateria"><strong>{bici.bateria}<small>%</small></strong><BateriaBarra valor={bici.bateria} minima={minima} grande /></div>
          <dl className="datos-lista"><div><dt>Estación</dt><dd>{bici.estacion}</dd></div><div><dt>Coordenadas</dt><dd>{bici.latitud.toFixed(5)}, {bici.longitud.toFixed(5)}</dd></div></dl>
          {(() => { const ev = mantAbierto(bici.id); if (ev) return <div className="fp-accion"><Alerta tono="aviso" icono="llave" titulo={`Mantenimiento #${ev.id} abierto`}>{ev.tipo} · {ev.descripcion}</Alerta>
              <CierreMantenimiento ev={ev} minima={minima} valor={baterias[ev.id] ?? 100} onValor={(v) => setBaterias({ ...baterias, [ev.id]: v })} onCerrar={() => cerrarMant(ev)} ocupado={ocupado} /></div>
            if (bici.estado === 'EN_USO') return <Alerta tono="info" titulo="En viaje">No se puede iniciar mantenimiento durante un viaje.</Alerta>
            return <form noValidate className="formulario compacto" onSubmit={crear}>
              <h3>Registrar mantenimiento</h3>
              {bici.estado === 'EN_MANTENIMIENTO' && <p className="nota">Esta bicicleta figura en mantenimiento sin una orden abierta. Registra la orden para poder cerrarla después.</p>}
              <label>Tipo<select value={tipo} onChange={(e) => setTipo(e.target.value)}><option>Preventivo</option><option>Correctivo</option></select></label>
              <label>Trabajo a realizar<textarea className="resize-none" minLength={10} maxLength={2000} value={descripcion} onChange={(e) => setDescripcion(e.target.value)} required /></label>
              {errorForm && <p id="flota-form-error" className="error-texto" role="alert">{errorForm}</p>}
              <button disabled={ocupado} className="btn btn-oscuro btn-bloque"><Icono nombre="llave" /> Registrar mantenimiento</button>
              <p className="nota">La bicicleta saldrá del mapa de clientes hasta cerrar el mantenimiento.</p>
            </form> })()}
        </> : <>
          <h2 className="titulo-seccion">Distribución de batería</h2>
          <div className="histograma" role="img" aria-label={rangos.map((r) => `${r.etiqueta}: ${r.n}`).join(', ')}>
            {rangos.map((r) => <div key={r.etiqueta} className={`hist-barra${r.critico ? ' critico' : ''}`}><span className="hist-n">{r.n}</span><span className="hist-col" style={{ ['--h' as string]: `${(r.n / maxRango) * 100}%` }} /><span className="hist-et">{r.etiqueta}</span></div>)}
          </div>
          <h2 className="titulo-seccion">Composición de la flota</h2>
          <div className="barra-composicion" role="img" aria-label={`Alquilables ${kpi.disponibles}, en uso ${kpi.uso}, mantenimiento ${kpi.mant}, bajo mínimo ${kpi.baja}`}>
            {[['ok', kpi.disponibles], ['uso', kpi.uso], ['aviso', kpi.mant], ['error', kpi.baja]].map(([t, n]) => <span key={t} className={`seg seg-${t}`} style={{ flexGrow: Number(n) }} />)}
          </div>
          <ul className="leyenda-composicion"><li><i className="seg-ok" />Alquilables <b>{kpi.disponibles}</b></li><li><i className="seg-uso" />En uso <b>{kpi.uso}</b></li><li><i className="seg-aviso" />Mantenimiento <b>{kpi.mant}</b></li><li><i className="seg-error" />Bajo mínimo <b>{kpi.baja}</b></li></ul>
          <p className="nota"><Icono nombre="info" /> Selecciona una bicicleta en el mapa o en el inventario para ver acciones.</p>
        </>}
      </aside>
    </div>

    <section className="tarjeta inventario">
      <div className="titulo-con-accion"><h2 className="titulo-seccion">Inventario</h2><span className="nota">{tabla.length} de {lista.length} bicicletas</span></div>
      <div className="filtros-tabla">
        <div className="campo-buscar"><Icono nombre="buscar" /><input type="search" placeholder="Buscar por ID o estación" aria-label="Buscar en el inventario" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} /></div>
        <label className="sr-only" htmlFor="estado-tabla">Estado</label>
        <select id="estado-tabla" value={estadoTabla} onChange={(e) => setEstadoTabla(e.target.value)}><option value="">Todos los estados</option>{filtros.slice(1).map(([f, t]) => <option key={f} value={f}>{t}</option>)}</select>
        <label className="sr-only" htmlFor="estacion-tabla">Estación</label>
        <select id="estacion-tabla" value={estacionTabla} onChange={(e) => setEstacionTabla(e.target.value)}><option value="">Todas las estaciones</option>{estacionesTabla.map((e) => <option key={e}>{e}</option>)}</select>
      </div>
      {esMovil
        ? <ul className="inventario-movil">{visibles.map((b) => <li key={b.id}><button className={`fila-inv${seleccion === b.id ? ' activa' : ''}`} onClick={() => setSeleccion(b.id)}><strong>{b.id}</strong><small>{b.estacion}</small><EstadoBici estado={b.estado} bateria={b.bateria} minima={minima} /><span className="inv-bat">{b.bateria} %</span></button></li>)}</ul>
        : <div className="tabla-envoltura"><table className="tabla">
          <thead><tr>{([['id', 'Bicicleta'], ['estacion', 'Estación'], ['estado', 'Estado'], ['bateria', 'Batería']] as [Orden['campo'], string][]).map(([c, t]) =>
            <th key={c} aria-sort={orden.campo === c ? (orden.asc ? 'ascending' : 'descending') : 'none'}><button onClick={() => ordenarPor(c)}>{t} <Icono nombre={orden.campo === c && !orden.asc ? 'arriba' : 'derecha'} className={orden.campo === c ? 'orden-activo' : 'orden-inactivo'} /></button></th>)}<th><span className="sr-only">Acciones</span></th></tr></thead>
          <tbody>{visibles.map((b) => <tr key={b.id} className={seleccion === b.id ? 'activa' : ''}>
            <td><strong>{b.id}</strong></td><td>{b.estacion}</td><td><EstadoBici estado={b.estado} bateria={b.bateria} minima={minima} /></td>
            <td><div className="celda-bateria"><BateriaBarra valor={b.bateria} minima={minima} /><span>{b.bateria} %</span></div></td>
            <td><button className="btn btn-fantasma btn-sm" aria-label={`Ver ${b.id} en el mapa`} onClick={() => { setSeleccion(b.id); setFiltroMapa('todas'); window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }) }}>Ver en mapa</button></td>
          </tr>)}</tbody></table></div>}
      {tabla.length === 0 && <EstadoVacio icono="buscar" titulo="Sin resultados">Ninguna bicicleta coincide con los filtros.</EstadoVacio>}
      <div className="paginacion"><button className="btn btn-secundario btn-sm" disabled={pagina === 0} onClick={() => setPagina(pagina - 1)}><Icono nombre="izquierda" /> Anterior</button><span>Página {pagina + 1} de {paginas}</span><button className="btn btn-secundario btn-sm" disabled={pagina >= paginas - 1} onClick={() => setPagina(pagina + 1)}>Siguiente <Icono nombre="derecha" /></button></div>
    </section>

    <section className="flota-eventos">
      <div className="titulo-con-accion"><h2 className="titulo-seccion">Historial de operaciones</h2>
        <div className="campo campo-en-linea"><label htmlFor="filtro-eventos">Filtrar historial por bicicleta</label><select id="filtro-eventos" value={filtroEventos} onChange={(e) => setFiltroEventos(e.target.value)}><option value="">Todas las bicicletas</option>{[...new Set(eventos.map((e) => e.bicicletaId))].sort().map((id) => <option key={id} value={id}>{id}</option>)}</select></div></div>
      {eventosVisibles.length === 0 && <div className="tarjeta"><EstadoVacio icono="lista" titulo="Sin registros">No hay reportes ni mantenimientos registrados.</EstadoVacio></div>}
      <ul className="lista-eventos">{eventosVisibles.map((e) => <li key={e.id} className="tarjeta evento">
        <span className={`act-icono ${e.clase === 'INCIDENTE' ? 'error' : 'aviso'}`}><Icono nombre={e.clase === 'INCIDENTE' ? 'alerta' : 'llave'} /></span>
        <div className="evento-cuerpo">
          <div className="titulo-con-accion"><h3>#{e.id} · {e.bicicletaId} · {e.tipo}</h3><Insignia tono={e.estado === 'ABIERTO' ? 'aviso' : e.estado === 'RESUELTO' || e.estado === 'CERRADO' ? 'ok' : 'neutro'} punto>{e.estado.toLowerCase()}</Insignia></div>
          <p>{e.descripcion}</p>
          <p className="nota">{e.clase === 'INCIDENTE' ? 'Incidente' : 'Mantenimiento'} · {e.responsable} · {new Date(e.fecha).toLocaleString('es-CO')}{e.viajeId ? ` · Viaje #${e.viajeId}` : ''} · {e.latitud.toFixed(4)}, {e.longitud.toFixed(4)}</p>
          {e.clase === 'MANTENIMIENTO' && e.estado === 'ABIERTO' && <CierreMantenimiento ev={e} minima={minima} valor={baterias[e.id] ?? 100} onValor={(v) => setBaterias({ ...baterias, [e.id]: v })} onCerrar={() => cerrarMant(e)} ocupado={ocupado} />}
          {e.clase === 'INCIDENTE' && e.viajeId && e.estado !== 'RESUELTO' && usuario.rol === 'OPERADOR' && <div className="acciones">{[['REVISAR', 'Revisar cobro'], ['ANULAR', 'Anular cobro'], ['COBRAR', 'Autorizar cobro']].map(([a, t]) =>
            <button disabled={ocupado} key={a} className="btn btn-secundario btn-sm" onClick={() => actuar(() => api.revisar(e.id, a), 'Estado del cobro actualizado.')}>{t}</button>)}</div>}
        </div>
      </li>)}</ul>
    </section>
    <BandejaMensajes />
  </div>
}

function Kpi({ icono, titulo, valor, nota, tono, barra }: { icono: NombreIcono; titulo: string; valor: number | string; nota: string; tono?: 'ok' | 'uso' | 'aviso' | 'error'; barra?: number }) {
  return <div className={`kpi${tono ? ` kpi-${tono}` : ''}`}><span className="kpi-icono"><Icono nombre={icono} /></span><span>{titulo}</span><strong>{valor}</strong><small>{nota}</small>
    {barra !== undefined && <span className="kpi-barra"><i style={{ ['--v' as string]: `${barra}%` }} /></span>}</div>
}

function CierreMantenimiento({ ev, minima, valor, onValor, onCerrar, ocupado }: { ev: Evento; minima: number; valor: number; onValor: (v: number) => void; onCerrar: () => void; ocupado: boolean }) {
  return <div className="cierre-mant">
    <label>Batería al entregar (%)<input aria-label={`Batería para mantenimiento ${ev.id}`} type="number" min={minima} max={100} value={valor} onChange={(e) => onValor(Number(e.target.value))} /></label>
    <button disabled={ocupado} className="btn btn-oscuro btn-sm" onClick={onCerrar}><Icono nombre="check" /> Cerrar mantenimiento</button>
  </div>
}
