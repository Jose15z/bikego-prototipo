import { useEffect, useState } from 'react'
import { api, formatoCOP } from '../api'
import BandejaMensajes from '../components/BandejaMensajes'
import CreditosFotos from '../components/CreditosFotos'
import EnlacesLegales from '../components/EnlacesLegales'
import Icono from '../components/Icono'
import MetodoPagoForm from '../components/MetodoPagoForm'
import type { Rechazo, Usuario } from '../types'
import { useAvisar } from '../ui/Avisos'
import { Alerta, Insignia } from '../ui/Estado'

const ROL: Record<string, string> = { CLIENTE: 'Ciclista', OPERADOR: 'Operación', TECNICO: 'Servicio técnico' }

export default function CuentaScreen({ usuario, onActualizar, onSalir }: { usuario: Usuario; onActualizar: () => void; onSalir: () => void }) {
  const [resultado, setResultado] = useState<{ ok: boolean; texto: string } | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [rechazos, setRechazos] = useState<Rechazo[]>([])
  const avisar = useAvisar()
  const cargar = () => api.rechazos().then(setRechazos).catch((e) => setResultado({ ok: false, texto: e.message }))
  useEffect(() => { cargar() }, [])
  const validar = async () => {
    setOcupado(true); setResultado(null)
    try { await api.validarPago(); setResultado({ ok: true, texto: 'Tu método de pago está autorizado para alquilar.' }) }
    catch (e) { setResultado({ ok: false, texto: e instanceof Error ? e.message : 'No fue posible validar' }) }
    finally { setOcupado(false); onActualizar(); cargar() }
  }
  const [marca, ultimos] = usuario.metodoPago ? [usuario.metodoPago.split(' terminada en ')[0], usuario.metodoPago.split(' terminada en ')[1]] : [null, null]
  return <div className="pagina cuenta">
    <header className="encabezado"><p className="sobretitulo">Tu espacio</p><h1>Cuenta y pagos</h1><p>Todo listo para tu próximo recorrido.</p></header>
    <div className="cuenta-rejilla">
      <section className="tarjeta perfil">
        <div className="perfil-cabecera"><span className="avatar grande" aria-hidden="true">{usuario.nombre.charAt(0)}</span>
          <div><h2>{usuario.nombre}</h2><p className="nota">{usuario.correo}</p>
            <div className="fila-insignias"><Insignia tono="lima">{ROL[usuario.rol] ?? usuario.rol}</Insignia><Insignia tono={usuario.estadoCuenta === 'ACTIVA' ? 'ok' : 'error'} punto>{usuario.estadoCuenta === 'ACTIVA' ? 'Cuenta activa' : usuario.estadoCuenta.replace(/_/g, ' ').toLowerCase()}</Insignia></div></div></div>
        <dl className="datos-lista">
          <div><dt>Saldo pendiente</dt><dd className={usuario.deudaPendiente > 0 ? 'texto-error' : ''}>{formatoCOP(usuario.deudaPendiente)}</dd></div>
          <div><dt>Alquileres</dt><dd>{usuario.bloqueadoHasta ? 'Bloqueados temporalmente' : 'Habilitados'}</dd></div>
        </dl>
        {usuario.bloqueadoHasta && <Alerta tono="aviso" titulo="Bloqueo temporal">Hasta {new Date(usuario.bloqueadoHasta).toLocaleString('es-CO')}. Actualiza tu tarjeta para volver a alquilar.</Alerta>}
        <button className="btn btn-secundario btn-bloque" onClick={onSalir}><Icono nombre="salir" /> Cerrar sesión</button>
      </section>
      <section className="tarjeta pago">
        <h2 className="titulo-seccion">Método de pago</h2>
        <div className={`tarjeta-credito${usuario.metodoPago ? '' : ' vacia'}`}>
          <span className="sr-only">{usuario.metodoPago ?? 'Sin tarjeta registrada'}</span>
          <span className="tc-chip" aria-hidden="true" /><span className="tc-marca" aria-hidden="true">{marca ?? 'BikeGo Pay'}</span>
          <span className="tc-numero" aria-hidden={!!ultimos}>{ultimos ? `•••• •••• •••• ${ultimos}` : 'Todavía no tienes una tarjeta registrada.'}</span>
          <span className="tc-titular" aria-hidden="true">{usuario.nombre}</span>
        </div>
        <button className="btn btn-oscuro btn-bloque" onClick={validar} disabled={ocupado || !usuario.metodoPago}><Icono nombre="escudo" /> {ocupado ? 'Validando…' : 'Validar método de pago'}</button>
        {resultado && <Alerta tono={resultado.ok ? 'ok' : 'error'}>{resultado.texto}</Alerta>}
        <MetodoPagoForm onGuardado={() => { avisar('Tarjeta validada y guardada.'); onActualizar(); cargar() }} />
      </section>
    </div>
    {rechazos.length > 0 && <section className="tarjeta"><h2 className="titulo-seccion">Actividad de pagos</h2><ul className="actividad-lista">{rechazos.map((r) => <li key={r.id}><span className="act-icono error"><Icono nombre="alerta" /></span><span>{r.motivo}</span><small>{new Date(r.fecha).toLocaleString('es-CO')}</small></li>)}</ul></section>}
    <BandejaMensajes />
    <footer className="cuenta-pie"><p className="nota">Los movimientos de esta versión no generan cargos bancarios.</p><EnlacesLegales /><CreditosFotos /></footer>
  </div>
}
