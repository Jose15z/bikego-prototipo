import { useEffect, useState } from 'react'
import { api, ApiError, formatoCOP, formatoDistancia } from '../api'
import Icono, { type NombreIcono } from '../components/Icono'
import MetodoPagoForm from '../components/MetodoPagoForm'
import type { Bicicleta, Config, Ubicacion, Usuario } from '../types'
import { BateriaAnillo } from '../ui/Bateria'
import { Alerta, Cargando, EstadoBici, Esqueleto } from '../ui/Estado'
import { useAvisar } from '../ui/Avisos'

interface Props {
  bicicletaId: string
  ubicacion: Ubicacion | null
  usuario: Usuario
  config: Config | null
  onVolver: () => void
  onEscanear: (b: Bicicleta) => void
  onActualizarUsuario: () => void
}

type Chequeo = { icono: NombreIcono; titulo: string; detalle: string; tono: 'ok' | 'aviso' | 'error' }

/**
 * Confirmación previa al desbloqueo. Revalida la bici (SWR-01.6) y resume las condiciones.
 * La revisión de la cuenta es informativa: el servidor vuelve a validar todo al desbloquear (SWR-02.3/02.4).
 */
export default function ConfirmarScreen({ bicicletaId, ubicacion, usuario, config, onVolver, onEscanear, onActualizarUsuario }: Props) {
  const [bici, setBici] = useState<Bicicleta | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const [verificando, setVerificando] = useState(false)
  const [verificacion, setVerificacion] = useState<{ ok: boolean; texto: string } | null>(null)
  const [mostrarTarjeta, setMostrarTarjeta] = useState(false)
  const avisar = useAvisar()
  const minima = config?.bateriaMinima ?? 20

  useEffect(() => {
    api.detalle(bicicletaId, ubicacion?.lat, ubicacion?.lng).then(setBici)
      .catch((e) => setError(e instanceof ApiError ? e : new ApiError(0, { codigo: 'ERROR', mensaje: 'No pudimos revalidar la bicicleta', accionSugerida: null })))
  }, [bicicletaId, ubicacion])

  const verificarPago = async () => {
    setVerificando(true); setVerificacion(null)
    try { await api.validarPago(); setVerificacion({ ok: true, texto: 'La pasarela autorizó tu método de pago.' }) }
    catch (e) { setVerificacion({ ok: false, texto: e instanceof Error ? e.message : 'No fue posible verificar el pago' }) }
    finally { setVerificando(false); onActualizarUsuario() }
  }

  if (error) return <div className="pagina pagina-estrecha">
    <Alerta tono={error.codigo === 'BICICLETA_NO_DISPONIBLE' ? 'aviso' : 'error'} titulo={error.codigo === 'BICICLETA_NO_DISPONIBLE' ? `${bicicletaId} ya no está disponible` : 'No pudimos revalidar la bicicleta'}
      acciones={<button className="btn btn-oscuro btn-sm" onClick={onVolver}>Elegir otra bici</button>}>{error.message}</Alerta>
  </div>
  if (!bici) return <div className="pagina"><Cargando texto="Revalidando la bicicleta con el servidor…" /></div>

  const bloqueado = usuario.bloqueadoHasta && new Date(usuario.bloqueadoHasta) > new Date()
  const chequeos: Chequeo[] = [
    usuario.estadoCuenta === 'ACTIVA'
      ? { icono: 'escudo', titulo: 'Cuenta activa', detalle: usuario.correo, tono: 'ok' }
      : { icono: 'alerta', titulo: 'Cuenta no habilitada', detalle: `Estado: ${usuario.estadoCuenta.replace(/_/g, ' ').toLowerCase()}`, tono: 'error' },
    usuario.deudaPendiente > 0
      ? { icono: 'moneda', titulo: `Saldo pendiente de ${formatoCOP(usuario.deudaPendiente)}`, detalle: 'Debes pagarlo antes de un nuevo alquiler.', tono: 'error' }
      : { icono: 'moneda', titulo: 'Sin saldos pendientes', detalle: 'Tu cuenta está al día.', tono: 'ok' },
    ...(bloqueado ? [{ icono: 'reloj' as NombreIcono, titulo: 'Bloqueo temporal por pago', detalle: `Hasta ${new Date(usuario.bloqueadoHasta!).toLocaleString('es-CO')}`, tono: 'error' as const }] : []),
    usuario.metodoPago
      ? { icono: 'tarjeta', titulo: usuario.metodoPago, detalle: 'Se verifica con la pasarela al desbloquear.', tono: 'ok' }
      : { icono: 'tarjeta', titulo: 'Sin método de pago', detalle: 'Agrega una tarjeta para poder alquilar.', tono: 'error' },
  ]
  const hayBloqueos = chequeos.some((c) => c.tono === 'error')

  return <div className="pagina confirmar">
    <button className="btn btn-fantasma volver" onClick={onVolver}><Icono nombre="izquierda" /> Volver</button>
    <header className="encabezado"><p className="sobretitulo">Paso 1 de 3 · Confirmación</p><h1>Confirma tu alquiler</h1><p>Revisa la bici y las condiciones. Después escanearás el QR del manubrio para desbloquearla.</p></header>
    <div className="confirmar-rejilla">
      <section className="tarjeta tarjeta-bici-resumen">
        <BateriaAnillo valor={bici.bateria} minima={minima} tam={96} />
        <div><p className="sobretitulo">Tu bici</p><h2>{bici.id}</h2><EstadoBici estado={bici.estado} bateria={bici.bateria} minima={minima} />
          <ul className="lista-datos"><li><Icono nombre="ruta" /> {bici.autonomiaKm.toLocaleString('es-CO')} km de autonomía estimada</li><li><Icono nombre="estacion" /> {bici.estacion}</li>{bici.distanciaMetros >= 0 && <li><Icono nombre="ubicacion" /> A {formatoDistancia(bici.distanciaMetros)}</li>}</ul></div>
        <span className="sello-revalidado"><Icono nombre="check" /> Disponibilidad confirmada ahora</span>
      </section>

      <section className="tarjeta">
        <h2 className="titulo-seccion">Condiciones del alquiler</h2>
        {config ? <dl className="tarifas">
          <div><dt>Desbloqueo</dt><dd>{formatoCOP(config.tarifaBase)}</dd></div>
          <div><dt>Por minuto iniciado</dt><dd>{formatoCOP(config.tarifaMinuto)}</dd></div>
          <div><dt>Recargo después de 4 horas</dt><dd>{formatoCOP(config.recargoLargo)}</dd></div>
        </dl> : <div className="pila"><Esqueleto alto={18} /><Esqueleto alto={18} /><Esqueleto alto={18} /></div>}
        <ul className="lista-condiciones">
          <li><Icono nombre="reloj" /> El tiempo se cobra desde que el candado confirma el desbloqueo.</li>
          <li><Icono nombre="candado" /> Si el candado no responde tras {config?.intentosDesbloqueo ?? 3} intentos, no se inicia el viaje ni se cobra.</li>
          <li><Icono nombre="ubicacion" /> Finaliza el viaje en una zona habilitada.</li>
          <li><Icono nombre="info" /> Pagos simulados: no se realizan cargos bancarios.</li>
        </ul>
      </section>

      <section className="tarjeta">
        <div className="titulo-con-accion"><h2 className="titulo-seccion">Tu cuenta y pago</h2>
          {usuario.metodoPago && <button className="btn btn-secundario btn-sm" onClick={verificarPago} disabled={verificando}>{verificando ? 'Verificando…' : 'Verificar pago ahora'}</button>}</div>
        <ul className="chequeos">{chequeos.map((c) => <li key={c.titulo} className={`chequeo chequeo-${c.tono}`}>
          <span className="chequeo-icono"><Icono nombre={c.icono} /></span><span><strong>{c.titulo}</strong><small>{c.detalle}</small></span>
          <Icono nombre={c.tono === 'ok' ? 'ok' : 'alerta'} className="chequeo-estado" /></li>)}</ul>
        {verificacion && <Alerta tono={verificacion.ok ? 'ok' : 'error'}>{verificacion.texto}</Alerta>}
        {!usuario.metodoPago || mostrarTarjeta
          ? <MetodoPagoForm onGuardado={() => { setMostrarTarjeta(false); onActualizarUsuario(); avisar('Tarjeta validada y guardada.') }} />
          : <button className="enlace" onClick={() => setMostrarTarjeta(true)}>Usar otra tarjeta</button>}
        <p className="nota"><Icono nombre="escudo" /> Esta revisión es orientativa: al desbloquear, BikeGo valida de nuevo la bici, tu cuenta y el pago.</p>
      </section>
    </div>
    <div className="accion-fija">
      {hayBloqueos && <p className="nota aviso-texto"><Icono nombre="alerta" /> Hay puntos por resolver; el servidor podría rechazar el desbloqueo.</p>}
      <button className="btn btn-primario btn-grande btn-bloque" onClick={() => onEscanear(bici)}><Icono nombre="qr" /> Escanear QR para desbloquear</button>
    </div>
  </div>
}
