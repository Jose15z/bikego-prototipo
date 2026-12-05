import { useCallback, useEffect, useRef, useState } from 'react'
import { api, ApiError } from '../api'
import Icono, { type NombreIcono } from '../components/Icono'
import MetodoPagoForm from '../components/MetodoPagoForm'
import QrScanner, { leerQrDeImagen, type EstadoCamara } from '../components/QrScanner'
import { validarFormulario } from '../components/validarFormulario'
import type { Bicicleta, Config, Viaje } from '../types'

interface Props {
  bicicleta: Bicicleta | null
  config: Config | null
  onVolver: () => void
  onViajeIniciado: (v: Viaje) => void
  onMetodoPagoActualizado: () => void
  onCuenta: () => void
  onViajeActivo: () => void
}

type Modo = 'camara' | 'imagen' | 'manual'
type Fase = { tipo: 'leer' } | { tipo: 'procesando'; qr: string } | { tipo: 'exito'; viaje: Viaje } | { tipo: 'error'; error: ApiError; qr: string | null }

const TITULOS: Record<string, string> = {
  QR_INVALIDO: 'Código QR no válido',
  BICICLETA_NO_ENCONTRADA: 'Bicicleta no registrada',
  BICICLETA_NO_COINCIDE: 'No es la bicicleta seleccionada',
  BICICLETA_EN_USO: 'Bicicleta en uso',
  BICICLETA_EN_MANTENIMIENTO: 'Bicicleta en mantenimiento',
  BATERIA_INSUFICIENTE: 'Batería insuficiente',
  BICICLETA_NO_DISPONIBLE: 'Bicicleta no disponible',
  CUENTA_SUSPENDIDA: 'Cuenta suspendida',
  CUENTA_NO_VERIFICADA: 'Cuenta sin verificar',
  DEUDA_PENDIENTE: 'Tienes un saldo pendiente',
  VIAJE_EN_CURSO: 'Ya tienes un viaje activo',
  USUARIO_BLOQUEADO: 'Bloqueo temporal',
  SIN_METODO_PAGO: 'Sin método de pago',
  PAGO_RECHAZADO: 'Pago rechazado',
  DESBLOQUEO_FALLIDO: 'El candado no respondió',
  SIN_CONEXION: 'Sin conexión',
  DATOS_INVALIDOS: 'Revisa el identificador',
}

/** Etapa en la que el backend rechaza cada código, según el orden de AlquilerService.iniciar. */
const ETAPA_ERROR: Record<string, number> = {
  QR_INVALIDO: 0, BICICLETA_NO_ENCONTRADA: 0, BICICLETA_NO_COINCIDE: 0, BICICLETA_EN_USO: 0, BICICLETA_EN_MANTENIMIENTO: 0, BATERIA_INSUFICIENTE: 0, BICICLETA_NO_DISPONIBLE: 0,
  USUARIO_NO_ENCONTRADO: 1, CUENTA_SUSPENDIDA: 1, CUENTA_NO_VERIFICADA: 1, USUARIO_BLOQUEADO: 1, VIAJE_EN_CURSO: 1, DEUDA_PENDIENTE: 1,
  SIN_METODO_PAGO: 2, PAGO_RECHAZADO: 2,
  DESBLOQUEO_FALLIDO: 3,
}

/** F-02 Iniciar alquiler mediante código QR (SWR-02.1 a SWR-02.7). */
export default function EscanearScreen({ bicicleta, config, onVolver, onViajeIniciado, onMetodoPagoActualizado, onCuenta, onViajeActivo }: Props) {
  const [modo, setModo] = useState<Modo>('camara')
  const [fase, setFase] = useState<Fase>({ tipo: 'leer' })
  const [seleccionada, setSeleccionada] = useState<string | null>(bicicleta?.id ?? null)
  const [idManual, setIdManual] = useState('')
  const [errorManual, setErrorManual] = useState('')
  const [camara, setCamara] = useState<EstadoCamara>('iniciando')
  const [linterna, setLinterna] = useState<((b: boolean) => Promise<void>) | null>(null)
  const [linternaEncendida, setLinternaEncendida] = useState(false)
  const [pagoActualizado, setPagoActualizado] = useState(false)
  const intentos = config?.intentosDesbloqueo ?? 3

  const iniciar = useCallback(async (contenido: string, idSeleccion: string | null) => {
    setFase({ tipo: 'procesando', qr: contenido })
    try {
      const viaje = await api.iniciarAlquiler(idSeleccion, contenido)
      setFase({ tipo: 'exito', viaje })
    } catch (e) {
      setFase({ tipo: 'error', qr: contenido, error: e instanceof ApiError ? e : new ApiError(0, { codigo: 'ERROR', mensaje: 'No se pudo iniciar el alquiler', accionSugerida: null }) })
    }
  }, [])
  const leer = useCallback((texto: string) => iniciar(texto, seleccionada), [iniciar, seleccionada])

  const subirImagen = async (archivo: File | undefined) => {
    if (!archivo) return
    try { iniciar(await leerQrDeImagen(archivo), seleccionada) }
    catch { setFase({ tipo: 'error', qr: null, error: new ApiError(422, { codigo: 'QR_INVALIDO', mensaje: 'No encontramos un código QR legible en la imagen. Prueba con otra foto o escribe el ID impreso.', accionSugerida: 'REINTENTAR_O_INGRESAR_ID' }) }) }
  }

  const alternarLinterna = async () => {
    if (!linterna) return
    try { await linterna(!linternaEncendida); setLinternaEncendida(!linternaEncendida) } catch { setLinterna(null) }
  }
  const recibirLinterna = useCallback((c: ((b: boolean) => Promise<void>) | null) => setLinterna(() => c), [])
  const volverALeer = (m: Modo = modo) => { setFase({ tipo: 'leer' }); setModo(m); setPagoActualizado(false); setLinternaEncendida(false) }

  if (fase.tipo !== 'leer') {
    return <SecuenciaDesbloqueo fase={fase} bicicletaId={seleccionada} intentos={intentos}
      onContinuar={onViajeIniciado}
      acciones={fase.tipo === 'error' ? <AccionesError error={fase.error} qr={fase.qr} seleccionada={seleccionada} pagoActualizado={pagoActualizado}
        onReintentar={(qr, sel) => { setSeleccionada(sel); iniciar(qr, sel) }} onLeer={volverALeer} onVolver={onVolver} onCuenta={onCuenta} onViajeActivo={onViajeActivo}
        onPago={() => { setPagoActualizado(true); onMetodoPagoActualizado() }} /> : null} />
  }

  return <div className="escaner" role="region" aria-label="Escanear código QR">
    <header className="escaner-barra">
      <button className="btn-icono oscuro" aria-label="Cancelar y volver" onClick={onVolver}><Icono nombre="cerrar" /></button>
      <div className="escaner-titulo"><h1>{seleccionada ? `Escanea el QR de ${seleccionada}` : 'Escanea cualquier bici'}</h1><p>{seleccionada ? 'Paso 2 de 3 · Desbloqueo' : 'Usa el QR del manubrio'}</p></div>
      {modo === 'camara' && linterna
        ? <button className={`btn-icono oscuro${linternaEncendida ? ' encendida' : ''}`} aria-pressed={linternaEncendida} aria-label={linternaEncendida ? 'Apagar linterna' : 'Encender linterna'} onClick={alternarLinterna}><Icono nombre="linterna" /></button>
        : <span className="btn-icono-espacio" />}
    </header>

    <div className="escaner-visor">
      {modo === 'camara' && <>
        <QrScanner onLeido={leer} onEstado={setCamara} onLinterna={recibirLinterna} />
        {camara !== 'sin-permiso' && camara !== 'sin-camara' && <div className="marco-qr" aria-hidden="true"><span className="esq a" /><span className="esq b" /><span className="esq c" /><span className="esq d" /><span className="linea-escaneo" /></div>}
        {camara === 'iniciando' && <p className="escaner-estado"><span className="spinner claro" /> Abriendo la cámara…</p>}
        {(camara === 'sin-permiso' || camara === 'sin-camara') && <div className="escaner-sin-camara" role="alert">
          <Icono nombre="sinCamara" />
          <h2>{camara === 'sin-permiso' ? 'Sin acceso a la cámara' : 'No encontramos una cámara'}</h2>
          <p>{camara === 'sin-permiso' ? 'Permite el uso de la cámara en la configuración del navegador, o desbloquea con el ID impreso bajo el QR.' : 'Puedes subir una foto del código o escribir el ID impreso bajo el QR.'}</p>
          <div className="acciones"><button className="btn btn-primario" onClick={() => setModo('manual')}><Icono nombre="teclado" /> Ingresar ID</button><button className="btn btn-vidrio" onClick={() => setModo('imagen')}><Icono nombre="imagen" /> Subir imagen</button></div>
        </div>}
      </>}
      {modo === 'imagen' && <div className="escaner-panel">
        <Icono nombre="imagen" />
        <h2>Lee el QR desde una foto</h2>
        <p>Usa una captura nítida del código de la bicicleta.</p>
        <label className="btn btn-primario archivo">Elegir imagen<input type="file" accept="image/*" onChange={(e) => subirImagen(e.target.files?.[0])} /></label>
      </div>}
      {modo === 'manual' && <form noValidate className="escaner-panel" onSubmit={(e) => {
        e.preventDefault()
        const invalido = validarFormulario(e, 'manual-error'); if (invalido) { setErrorManual(invalido); return }
        setErrorManual(''); iniciar(idManual.trim(), seleccionada)
      }}>
        <Icono nombre="teclado" />
        <h2>Ingresa el ID de la bici</h2>
        <p>Está impreso bajo el código QR del manubrio.</p>
        <label htmlFor="idbici" className="sr-only">ID impreso bajo el QR</label>
        <input id="idbici" aria-label="ID impreso bajo el QR" className="campo-id" placeholder={seleccionada ?? 'BG-001'} autoComplete="off" autoCapitalize="characters" value={idManual} onChange={(e) => setIdManual(e.target.value.toUpperCase())} required minLength={3} maxLength={20} />
        {errorManual && <p id="manual-error" className="error-texto" role="alert">{errorManual}</p>}
        <button className="btn btn-primario btn-grande btn-bloque"><Icono nombre="abierto" /> Desbloquear</button>
      </form>}
    </div>

    <footer className="escaner-pie">
      {modo === 'camara' && camara === 'activa' && <p className="escaner-instruccion">Centra el código dentro del marco. Se lee solo.</p>}
      <div className="segmentado oscuro" role="tablist" aria-label="Forma de lectura">
        {([['camara', 'Cámara', 'camara'], ['imagen', 'Imagen', 'imagen'], ['manual', 'Ingresar ID', 'teclado']] as [Modo, string, NombreIcono][]).map(([m, t, i]) =>
          <button key={m} role="tab" aria-selected={modo === m} className={modo === m ? 'activo' : ''} onClick={() => setModo(m)}><Icono nombre={i} /> {t}</button>)}
      </div>
    </footer>
    <div id="lector-imagen-oculto" hidden />
  </div>
}

function SecuenciaDesbloqueo({ fase, bicicletaId, intentos, onContinuar, acciones }: { fase: Exclude<Fase, { tipo: 'leer' }>; bicicletaId: string | null; intentos: number; onContinuar: (v: Viaje) => void; acciones: React.ReactNode }) {
  const etapas = [
    { titulo: 'Validando bicicleta', detalle: 'Código QR, estado y batería' },
    { titulo: 'Validando cuenta', detalle: 'Estado, saldos y viajes activos' },
    { titulo: 'Validando pago', detalle: 'Autorización con la pasarela' },
    { titulo: 'Enviando orden de desbloqueo', detalle: `Hasta ${intentos} intentos con el candado` },
    { titulo: 'Confirmando tu viaje', detalle: 'El tiempo empieza tras la confirmación' },
  ]
  // Solo hay resultado por etapa cuando el servidor responde; mientras tanto todas quedan "en verificación".
  const fallo = fase.tipo === 'error' ? (ETAPA_ERROR[fase.error.codigo] ?? -1) : null
  const estadoEtapa = (i: number) => fase.tipo === 'procesando' ? 'pendiente' : fase.tipo === 'exito' ? 'hecha' : fallo === -1 ? 'sin-resultado' : i < fallo! ? 'hecha' : i === fallo ? 'fallida' : 'omitida'
  const titulo = fase.tipo === 'procesando' ? 'Desbloqueando tu bici' : fase.tipo === 'exito' ? '¡Bici desbloqueada!' : (TITULOS[fase.error.codigo] ?? 'No se pudo iniciar el alquiler')
  const exito = fase.tipo === 'exito'
  const boton = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!exito) return
    boton.current?.focus()
    const t = setTimeout(() => onContinuar(fase.viaje), 2200)
    return () => clearTimeout(t)
  }, [exito]) // eslint-disable-line react-hooks/exhaustive-deps

  return <div className={`desbloqueo desbloqueo-${fase.tipo}`} role="region" aria-label="Estado del desbloqueo">
    <div className="desbloqueo-emblema" aria-hidden="true">
      <span className="anillo" /><span className="anillo r2" />
      <Icono nombre={fase.tipo === 'exito' ? 'abierto' : fase.tipo === 'error' ? 'alerta' : 'candado'} />
    </div>
    <p className="sobretitulo">{fase.tipo === 'exito' ? `Viaje #${fase.viaje.idViaje}` : `Paso 3 de 3 · ${bicicletaId ?? 'Bicicleta escaneada'}`}</p>
    <h1 aria-live="assertive">{titulo}</h1>
    {fase.tipo === 'procesando' && <p className="desbloqueo-sub">BikeGo valida cada paso en el servidor. Si el candado tarda, puede tomar unos segundos más.</p>}
    {fase.tipo === 'exito' && <p className="desbloqueo-sub">{fase.viaje.idBicicleta} está lista. El candado confirmó la apertura y tu viaje ya comenzó.</p>}
    {fase.tipo === 'error' && <p className="desbloqueo-sub">{fase.error.message}</p>}
    <ol className="etapas" aria-label="Validaciones">
      {etapas.map((e, i) => { const est = estadoEtapa(i); return <li key={e.titulo} className={`etapa etapa-${est}`} style={{ ['--i' as string]: i }}>
        <span className="etapa-marca" aria-hidden="true">{est === 'hecha' ? <Icono nombre="check" /> : est === 'fallida' ? <Icono nombre="cerrar" /> : <i />}</span>
        <span><strong>{e.titulo}</strong><small>{est === 'fallida' ? 'Aquí se detuvo el proceso' : est === 'omitida' ? 'No se ejecutó' : est === 'sin-resultado' ? 'Sin confirmación del servidor' : e.detalle}</small></span>
        <span className="sr-only">{({ pendiente: 'en verificación', hecha: 'completada', fallida: 'falló', omitida: 'no ejecutada', 'sin-resultado': 'sin confirmar' } as Record<string, string>)[est]}</span>
      </li> })}
    </ol>
    {fase.tipo === 'procesando' && <div className="progreso-indeterminado" aria-hidden="true"><span /></div>}
    {fase.tipo === 'error' && fase.error.codigo === 'DESBLOQUEO_FALLIDO' && <p className="nota claro"><Icono nombre="escudo" /> No se creó ningún viaje ni se hizo ningún cobro.</p>}
    {fase.tipo === 'exito' && <button ref={boton} className="btn btn-primario btn-grande" onClick={() => onContinuar(fase.viaje)}>Comenzar viaje <Icono nombre="flecha" /></button>}
    {acciones && <div className="desbloqueo-acciones">{acciones}</div>}
  </div>
}

function AccionesError({ error, qr, seleccionada, pagoActualizado, onReintentar, onLeer, onVolver, onCuenta, onViajeActivo, onPago }: {
  error: ApiError; qr: string | null; seleccionada: string | null; pagoActualizado: boolean
  onReintentar: (qr: string, sel: string | null) => void; onLeer: (m?: Modo) => void; onVolver: () => void; onCuenta: () => void; onViajeActivo: () => void; onPago: () => void
}) {
  const c = error.codigo
  if (error.accionSugerida === 'ACTUALIZAR_METODO_PAGO' || c === 'SIN_METODO_PAGO') {
    return pagoActualizado && qr
      ? <><p className="nota claro"><Icono nombre="ok" /> Método de pago actualizado.</p><button className="btn btn-primario btn-grande" onClick={() => onReintentar(qr, seleccionada)}>Reintentar desbloqueo</button><button className="btn btn-vidrio" onClick={onVolver}>Volver al mapa</button></>
      : <><div className="formulario-claro"><MetodoPagoForm onGuardado={onPago} /></div><button className="btn btn-vidrio" onClick={onVolver}>Volver al mapa</button></>
  }
  if (c === 'QR_INVALIDO' || c === 'DATOS_INVALIDOS' || c === 'BICICLETA_NO_ENCONTRADA') return <><button className="btn btn-primario btn-grande" onClick={() => onLeer('camara')}>Escanear de nuevo</button><button className="btn btn-vidrio" onClick={() => onLeer('manual')}><Icono nombre="teclado" /> Ingresar ID</button></>
  if (c === 'BICICLETA_NO_COINCIDE' && qr) return <><button className="btn btn-primario btn-grande" onClick={() => onReintentar(qr, null)}>Alquilar la bici escaneada</button><button className="btn btn-vidrio" onClick={() => onLeer('camara')}>Escanear {seleccionada}</button></>
  if (c === 'DESBLOQUEO_FALLIDO' && qr) return <><button className="btn btn-primario btn-grande" onClick={() => onReintentar(qr, seleccionada)}>Intentar de nuevo</button><button className="btn btn-vidrio" onClick={onVolver}>Elegir otra bici</button></>
  if (c === 'VIAJE_EN_CURSO') return <><button className="btn btn-primario btn-grande" onClick={onViajeActivo}>Ver mi viaje activo</button><button className="btn btn-vidrio" onClick={onVolver}>Volver al mapa</button></>
  if (['CUENTA_SUSPENDIDA', 'CUENTA_NO_VERIFICADA', 'DEUDA_PENDIENTE', 'USUARIO_BLOQUEADO'].includes(c)) return <><button className="btn btn-primario btn-grande" onClick={onCuenta}>Ir a Cuenta y pagos</button><button className="btn btn-vidrio" onClick={onVolver}>Volver al mapa</button></>
  if (c === 'SIN_CONEXION' && qr) return <><button className="btn btn-primario btn-grande" onClick={() => onReintentar(qr, seleccionada)}>Reintentar</button><button className="btn btn-vidrio" onClick={onVolver}>Volver al mapa</button></>
  return <><button className="btn btn-primario btn-grande" onClick={onVolver}>Elegir otra bici</button><button className="btn btn-vidrio" onClick={() => onLeer('camara')}>Escanear otra vez</button></>
}
