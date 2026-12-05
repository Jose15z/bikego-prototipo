import { useEffect, useState } from 'react'
import { api, formatoCOP } from '../api'
import Icono from '../components/Icono'
import type { Recibo, Viaje } from '../types'
import { Alerta, EstadoVacio, FilaEsqueleto, Insignia, Cargando } from '../ui/Estado'

const duracion = (s: number) => { const m = Math.max(1, Math.ceil(s / 60)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min` }
const fecha = (iso: string) => new Date(iso).toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

export default function HistorialScreen({ onViaje, onRecibo, onExplorar }: { onViaje: (v: Viaje) => void; onRecibo: (id: number) => void; onExplorar: () => void }) {
  const [viajes, setViajes] = useState<Viaje[] | null>(null)
  const [error, setError] = useState('')
  const cargar = () => { setError(''); api.historial().then(setViajes).catch((e) => setError(e.message)) }
  useEffect(cargar, [])
  const finalizados = viajes?.filter((v) => v.estado !== 'EN_CURSO') ?? []
  return <div className="pagina">
    <header className="encabezado"><p className="sobretitulo">Cada recorrido cuenta</p><h1>Mis viajes</h1><p>Retoma tu viaje o consulta tus recibos.</p></header>
    {error && <Alerta tono="error" titulo="No pudimos cargar tus viajes" acciones={<button className="btn btn-secundario btn-sm" onClick={cargar}>Reintentar</button>}>{error}</Alerta>}
    {!viajes && !error && <div className="tarjeta"><FilaEsqueleto /><FilaEsqueleto /><FilaEsqueleto /></div>}
    {viajes && viajes.length > 0 && <div className="kpis kpis-3">
      <div className="kpi"><span>Viajes</span><strong>{viajes.length}</strong></div>
      <div className="kpi"><span>Tiempo en bici</span><strong>{duracion(finalizados.reduce((s, v) => s + v.segundosTranscurridos, 0))}</strong></div>
      <div className="kpi"><span>Total de viajes finalizados</span><strong>{formatoCOP(finalizados.reduce((s, v) => s + v.costoAcumulado, 0))}</strong></div>
    </div>}
    {viajes?.length === 0 && <div className="tarjeta"><EstadoVacio icono="ruta" titulo="Tu primera aventura te espera" acciones={<button className="btn btn-primario" onClick={onExplorar}>Explorar bicicletas</button>}>Elige una bicicleta en Explorar. Aquí aparecerán tus recorridos.</EstadoVacio></div>}
    {viajes && viajes.length > 0 && <ul className="lista-viajes">{viajes.map((v, i) => { const curso = v.estado === 'EN_CURSO'; return <li key={v.idViaje} style={{ ['--i' as string]: Math.min(i, 10) }}>
      <button className={`fila-viaje${curso ? ' en-curso' : ''}`} onClick={() => (curso ? onViaje(v) : onRecibo(v.idViaje))}>
        <span className="fv-icono"><Icono nombre={curso ? 'rayo' : 'bicicleta'} /></span>
        <span className="fv-info"><strong>{v.idBicicleta} <small>· Viaje #{v.idViaje}</small></strong><small>{fecha(v.horaInicio)} · {duracion(v.segundosTranscurridos)}</small></span>
        <span className="fv-estado">{curso ? <Insignia tono="lima" punto>En curso</Insignia> : v.conIncidente ? <Insignia tono="aviso">Con incidente</Insignia> : <Insignia tono="neutro">Finalizado</Insignia>}</span>
        <span className="fv-total"><strong>{formatoCOP(v.costoAcumulado)}</strong><small>{curso ? 'Retomar' : 'Ver recibo'} <Icono nombre="derecha" /></small></span>
      </button></li> })}</ul>}
  </div>
}

const ESTADO_PAGO: Record<string, [string, 'ok' | 'aviso' | 'neutro' | 'error']> = { PROCESADO: ['Pago procesado', 'ok'], PENDIENTE: ['Pago pendiente', 'aviso'], EN_REVISION: ['Cobro en revisión', 'aviso'], ANULADO: ['Cobro anulado', 'neutro'] }

export function ReciboScreen({ id, onActualizar, onVolver }: { id: number; onActualizar: () => void; onVolver: () => void }) {
  const [recibo, setRecibo] = useState<Recibo | null>(null)
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState(false)
  useEffect(() => { api.recibo(id).then(setRecibo).catch((e) => setError(e.message)) }, [id])
  const pagar = async () => { setOcupado(true); setError(''); try { setRecibo(await api.pagar(id)); onActualizar() } catch (e) { setError(e instanceof Error ? e.message : 'No fue posible procesar el pago') } finally { setOcupado(false) } }
  const [textoEstado, tono]: [string, 'ok' | 'aviso' | 'neutro' | 'error'] = recibo ? ESTADO_PAGO[recibo.estadoPago] ?? [recibo.estadoPago, 'neutro'] : ['', 'neutro']
  return <div className="pagina pagina-estrecha recibo">
    <button className="btn btn-fantasma volver no-imprimir" onClick={onVolver}><Icono nombre="izquierda" /> Mis viajes</button>
    <header className="encabezado"><p className="sobretitulo">Gracias por rodar con BikeGo</p><h1>Tu viaje, en resumen</h1></header>
    {error && <Alerta tono="error">{error}</Alerta>}
    {!recibo && !error && <Cargando texto="Preparando recibo…" />}
    {recibo && <section className="recibo-papel">
      <div className="rp-cabecera"><span className="marca-mini"><img src="/bike.svg" alt="" /> BikeGo</span><span className="codigo">{recibo.numero}</span></div>
      <p className="nota">{new Date(recibo.fecha).toLocaleString('es-CO')} · Viaje #{recibo.idViaje} · {recibo.bicicleta}</p>
      <div className="rp-total"><strong>{formatoCOP(recibo.total)}</strong><Insignia tono={tono} punto>{textoEstado}</Insignia></div>
      <dl className="rp-lineas">
        <div><dt>Tarifa de desbloqueo</dt><dd>{formatoCOP(recibo.tarifaBase)}</dd></div>
        <div><dt>{recibo.minutos} {recibo.minutos === 1 ? 'minuto' : 'minutos'} × {formatoCOP(recibo.tarifaMinuto)}</dt><dd>{formatoCOP(recibo.minutos * recibo.tarifaMinuto)}</dd></div>
        <div><dt>Recargo por más de 4 horas</dt><dd>{formatoCOP(recibo.recargo)}</dd></div>
        <div className="rp-suma"><dt>Total del viaje</dt><dd>{formatoCOP(recibo.total)}</dd></div>
      </dl>
      {recibo.estadoPago === 'PENDIENTE' && <div className="rp-pago no-imprimir"><p className="nota">Si tu tarjeta fue rechazada, actualízala en Cuenta y pagos y vuelve a intentar. Reintentar no duplica el cobro.</p><button className="btn btn-primario btn-bloque" onClick={pagar} disabled={ocupado}>{ocupado ? 'Procesando…' : 'Pagar viaje'}</button></div>}
      {recibo.estadoPago === 'ANULADO' && <p className="nota">El operador anuló el cobro. No tienes que pagar este viaje.</p>}
      {recibo.estadoPago === 'EN_REVISION' && <p className="nota">El viaje tuvo un incidente. El equipo de operación revisará el cobro.</p>}
      <button className="btn btn-secundario btn-bloque no-imprimir" onClick={() => window.print()}><Icono nombre="imprimir" /> Imprimir / guardar recibo PDF</button>
      <p className="nota centrado">El recibo también está en la bandeja de Cuenta y pagos.</p>
    </section>}
  </div>
}
