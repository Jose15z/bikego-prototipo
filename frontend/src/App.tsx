import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { api, ApiError, sesion } from './api'
import EnlacesLegales from './components/EnlacesLegales'
import Icono, { type NombreIcono } from './components/Icono'
import { useConfig } from './hooks/useConfig'
import { useEsMovil } from './hooks/useMedia'
import AuthScreen from './screens/AuthScreen'
import ConfirmarScreen from './screens/ConfirmarScreen'
import CuentaScreen from './screens/CuentaScreen'
import DetalleScreen from './screens/DetalleScreen'
import FlotaScreen from './screens/FlotaScreen'
import HistorialScreen, { ReciboScreen } from './screens/HistorialScreen'
import ViajeScreen from './screens/ViajeScreen'
import type { Bicicleta, Ubicacion, Usuario, Viaje } from './types'
import { ProveedorAvisos } from './ui/Avisos'
import { Alerta, Cargando } from './ui/Estado'
import LimiteError from './ui/LimiteError'
const MapaScreen = lazy(() => import('./screens/MapaScreen'))
const EscanearScreen = lazy(() => import('./screens/EscanearScreen'))
const QrPruebaScreen = lazy(() => import('./screens/QrPruebaScreen'))

type Seccion = 'mapa' | 'historial' | 'cuenta' | 'flota' | 'qr'
type Pantalla =
  | { nombre: Seccion }
  | { nombre: 'recibo'; id: number }
  | { nombre: 'detalle'; bicicletaId: string }
  | { nombre: 'confirmar'; bicicletaId: string }
  | { nombre: 'escanear'; bicicleta: Bicicleta | null }
  | { nombre: 'viaje'; viaje: Viaje; recibidoEn: number }

const ROL: Record<string, string> = { CLIENTE: 'Comunidad BikeGo', OPERADOR: 'Operaciones', TECNICO: 'Servicio técnico' }

export default function App() {
  return <ProveedorAvisos><Aplicacion /></ProveedorAvisos>
}

function Aplicacion() {
  const [pantalla, setPantalla] = useState<Pantalla>({ nombre: 'mapa' })
  const [usuario, setUsuario] = useState<Usuario | null>(null)
  const [cargandoSesion, setCargandoSesion] = useState(true)
  const [ubicacion, setUbicacion] = useState<Ubicacion | null>(null)
  const [activo, setActivo] = useState<Viaje | null>(null)
  const [aviso, setAviso] = useState('')
  const esMovil = useEsMovil()
  const config = useConfig()

  const ir = (p: Pantalla) => { setPantalla(p); if (!esMovil || p.nombre !== 'mapa') window.scrollTo({ top: 0 }) }
  const abrirViaje = (v: Viaje) => { setActivo(v); setPantalla({ nombre: 'viaje', viaje: v, recibidoEn: performance.now() }) }
  const buscarActivo = () => api.historial().then((vs) => { const v = vs.find((x) => x.estado === 'EN_CURSO'); if (v) abrirViaje(v) })
  const recuperar = async () => {
    if (!sesion.token()) { setCargandoSesion(false); return }
    setCargandoSesion(true); setAviso('')
    try { const u = await api.me(); setUsuario(u); await buscarActivo() }
    catch (e) { if (e instanceof ApiError && e.status === 401) sesion.limpiar(); else setAviso('No pudimos conectar con BikeGo. Comprueba la conexión e intenta de nuevo.') }
    finally { setCargandoSesion(false) }
  }
  useEffect(() => {
    recuperar()
    const expirar = () => { sesion.limpiar(); setUsuario(null); setActivo(null); setPantalla({ nombre: 'mapa' }); setAviso('Tu sesión venció. Inicia sesión de nuevo.') }
    window.addEventListener('sesion-expirada', expirar); return () => window.removeEventListener('sesion-expirada', expirar)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const autenticar = (u: Usuario) => { setUsuario(u); setAviso(''); buscarActivo().catch((e) => setAviso(e.message)) }
  const actualizarUsuario = () => { api.me().then(setUsuario).catch((e) => setAviso(e.message)) }
  const salir = async () => { try { await api.logout(); sesion.limpiar(); setUsuario(null); setActivo(null); setPantalla({ nombre: 'mapa' }) } catch (e) { setAviso(e instanceof Error ? e.message : 'No pudimos cerrar la sesión') } }
  const volverMapa = useCallback(() => setPantalla({ nombre: 'mapa' }), [])

  if (cargandoSesion) return <div className="pantalla-carga"><img src="/bike.svg" alt="" /><Cargando texto="Preparando tu próximo viaje…" /></div>
  if (!usuario) return <><AuthScreen onAutenticado={autenticar} />{aviso && <div className="aviso-global"><Alerta tono="error" acciones={sesion.token() ? <button className="btn btn-secundario btn-sm" onClick={recuperar}>Reintentar conexión</button> : undefined}>{aviso}</Alerta></div>}</>

  const personal = usuario.rol !== 'CLIENTE'
  const nav: { id: Seccion; titulo: string; corto: string; icono: NombreIcono }[] = [
    { id: 'mapa', titulo: 'Explorar', corto: 'Explorar', icono: 'mapa' },
    { id: 'historial', titulo: 'Mis viajes', corto: 'Viajes', icono: 'historial' },
    { id: 'cuenta', titulo: 'Cuenta y pagos', corto: 'Cuenta', icono: 'cuenta' },
    ...(personal ? [{ id: 'flota' as const, titulo: 'Centro de flota', corto: 'Flota', icono: 'flota' as const }] : []),
  ]
  const seccionActiva: Seccion | null = (['mapa', 'historial', 'cuenta', 'flota', 'qr'] as string[]).includes(pantalla.nombre) ? pantalla.nombre as Seccion
    : pantalla.nombre === 'recibo' ? 'historial' : pantalla.nombre === 'detalle' || pantalla.nombre === 'confirmar' ? 'mapa' : null
  const enMapa = pantalla.nombre === 'mapa'
  const escaneando = pantalla.nombre === 'escanear'
  const escanear = () => (activo ? abrirViaje(activo) : ir({ nombre: 'escanear', bicicleta: null }))

  const contenido = <>
    {pantalla.nombre === 'mapa' && <MapaScreen ubicacion={ubicacion} onUbicacion={setUbicacion} esMovil={esMovil} config={config} onQr={() => ir({ nombre: 'qr' })}
      onDetalle={(id) => ir({ nombre: 'detalle', bicicletaId: id })} onAlquilar={(id) => ir({ nombre: 'confirmar', bicicletaId: id })} />}
    {pantalla.nombre === 'detalle' && <DetalleScreen bicicletaId={pantalla.bicicletaId} ubicacion={ubicacion} config={config} onVolver={volverMapa} onAlquilar={(id) => ir({ nombre: 'confirmar', bicicletaId: id })} />}
    {pantalla.nombre === 'confirmar' && <ConfirmarScreen bicicletaId={pantalla.bicicletaId} ubicacion={ubicacion} usuario={usuario} config={config} onVolver={volverMapa}
      onEscanear={(b) => ir({ nombre: 'escanear', bicicleta: b })} onActualizarUsuario={actualizarUsuario} />}
    {pantalla.nombre === 'escanear' && <EscanearScreen bicicleta={pantalla.bicicleta} config={config} onVolver={volverMapa} onMetodoPagoActualizado={actualizarUsuario}
      onViajeIniciado={abrirViaje} onCuenta={() => ir({ nombre: 'cuenta' })} onViajeActivo={() => buscarActivo().catch((e) => setAviso(e.message))} />}
    {pantalla.nombre === 'viaje' && <ViajeScreen key={pantalla.viaje.idViaje} viajeInicial={pantalla.viaje} recibidoEn={pantalla.recibidoEn} onFinalizado={(id) => { setActivo(null); ir({ nombre: 'recibo', id }); actualizarUsuario() }} />}
    {pantalla.nombre === 'cuenta' && <CuentaScreen usuario={usuario} onActualizar={actualizarUsuario} onSalir={salir} />}
    {pantalla.nombre === 'historial' && <HistorialScreen onViaje={abrirViaje} onRecibo={(id) => ir({ nombre: 'recibo', id })} onExplorar={volverMapa} />}
    {pantalla.nombre === 'recibo' && <ReciboScreen id={pantalla.id} onActualizar={actualizarUsuario} onVolver={() => ir({ nombre: 'historial' })} />}
    {pantalla.nombre === 'qr' && <QrPruebaScreen onVolver={volverMapa} />}
    {pantalla.nombre === 'flota' && <FlotaScreen usuario={usuario} config={config} esMovil={esMovil} />}
  </>

  return <div className={`shell${esMovil ? ' shell-movil' : ' shell-escritorio'}${enMapa ? ' en-mapa' : ''}${escaneando ? ' escaneando' : ''}`}>
    {!esMovil && <aside className="barra-lateral" aria-label="BikeGo">
      <button className="marca" aria-label="BikeGo, inicio" onClick={volverMapa}><img src="/bike.svg" alt="" /><span>BikeGo<i>.</i></span></button>
      <button className="btn btn-primario cta-escanear" onClick={escanear} aria-label={activo ? 'Ver mi viaje' : 'Escanear QR'}><Icono nombre={activo ? 'rayo' : 'qr'} /><span>{activo ? 'Ver mi viaje' : 'Escanear QR'}</span></button>
      <nav aria-label="Navegación principal">
        <p className="nav-grupo">Movilidad</p>
        {nav.filter((n) => n.id !== 'flota').map((n) => <BotonNav key={n.id} {...n} activo={seccionActiva === n.id} onClick={() => ir({ nombre: n.id })} />)}
        <BotonNav id="qr" titulo="Códigos de bicicletas" corto="Códigos" icono="qr" activo={seccionActiva === 'qr'} onClick={() => ir({ nombre: 'qr' })} />
        {personal && <><p className="nav-grupo">Operación</p><BotonNav id="flota" titulo="Centro de flota" corto="Flota" icono="flota" activo={seccionActiva === 'flota'} onClick={() => ir({ nombre: 'flota' })} /></>}
      </nav>
      <div className="barra-pie">
        <div className="perfil-mini"><span className="avatar" aria-hidden="true">{usuario.nombre.charAt(0)}</span><span className="perfil-texto"><strong>{usuario.nombre.split(' ')[0]}</strong><small>{ROL[usuario.rol] ?? usuario.rol}</small></span>
          <button className="btn-icono" onClick={salir} aria-label="Salir" title="Cerrar sesión"><Icono nombre="salir" /></button></div>
        <EnlacesLegales />
      </div>
    </aside>}
    <main className="principal" id="contenido">
      {aviso && <div className="aviso-global"><Alerta tono="error" acciones={<button className="btn btn-fantasma btn-sm" onClick={() => setAviso('')}>Cerrar aviso</button>}>{aviso}</Alerta></div>}
      {activo && pantalla.nombre !== 'viaje' && !escaneando && <button className="banner-viaje" onClick={() => abrirViaje(activo)}>
        <span className="punto-vivo" aria-hidden="true" /><span>Viaje en curso · <strong>{activo.idBicicleta}</strong></span><span className="banner-accion">Retomar <Icono nombre="flecha" /></span></button>}
      <Suspense fallback={<Cargando />}>
        <LimiteError key={pantalla.nombre} onReiniciar={volverMapa}><div className="transicion">{contenido}</div></LimiteError>
      </Suspense>
    </main>
    {esMovil && !escaneando && <nav className="nav-inferior" aria-label="Navegación principal">
      {nav.slice(0, 2).map((n) => <BotonNav key={n.id} {...n} activo={seccionActiva === n.id} onClick={() => ir({ nombre: n.id })} />)}
      <button className="nav-escanear" onClick={escanear} aria-label={activo ? 'Ver mi viaje en curso' : 'Escanear QR'}><span><Icono nombre={activo ? 'rayo' : 'qr'} /></span><small>{activo ? 'Mi viaje' : 'Escanear'}</small></button>
      {nav.slice(2).map((n) => <BotonNav key={n.id} {...n} activo={seccionActiva === n.id} onClick={() => ir({ nombre: n.id })} />)}
    </nav>}
  </div>
}

function BotonNav({ titulo, corto, icono, activo, onClick }: { id: string; titulo: string; corto: string; icono: NombreIcono; activo: boolean; onClick: () => void }) {
  return <button className={`nav-item${activo ? ' activo' : ''}`} aria-current={activo ? 'page' : undefined} aria-label={titulo} onClick={onClick} title={titulo}>
    <Icono nombre={icono} /><span className="nav-largo">{titulo}</span><span className="nav-corto">{corto}</span>
  </button>
}
