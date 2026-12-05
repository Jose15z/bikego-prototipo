import { useEffect, useState } from 'react'
import { api, ApiError, formatoDistancia } from '../api'
import Icono from '../components/Icono'
import IncidenteForm from '../components/IncidenteForm'
import MapaBicicletas from '../components/MapaBicicletas'
import type { Bicicleta, Config, Ubicacion } from '../types'
import { BateriaBarra, nivelBateria } from '../ui/Bateria'
import { Alerta, Cargando, EstadoBici, esAlquilable } from '../ui/Estado'
import IlustracionBici from '../ui/IlustracionBici'

interface Props {
  bicicletaId: string
  ubicacion: Ubicacion | null
  config: Config | null
  onVolver: () => void
  onAlquilar: (id: string) => void
}

/** SWR-01.3 y SWR-01.6: el detalle se pide al servidor, que revalida la disponibilidad. */
export default function DetalleScreen({ bicicletaId, ubicacion, config, onVolver, onAlquilar }: Props) {
  const [bici, setBici] = useState<Bicicleta | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const minima = config?.bateriaMinima ?? 20

  const cargar = () => {
    setError(null)
    api.detalle(bicicletaId, ubicacion?.lat, ubicacion?.lng).then(setBici)
      .catch((e) => setError(e instanceof ApiError ? e : new ApiError(0, { codigo: 'ERROR', mensaje: 'No pudimos consultar la bicicleta', accionSugerida: null })))
  }
  useEffect(cargar, [bicicletaId, ubicacion]) // eslint-disable-line react-hooks/exhaustive-deps

  // Flujo alterno 2: si ya no está disponible se informa y se regresa al mapa.
  useEffect(() => {
    if (error?.codigo === 'BICICLETA_NO_DISPONIBLE') { const t = setTimeout(onVolver, 3500); return () => clearTimeout(t) }
  }, [error, onVolver])

  if (error) {
    const noDisponible = error.codigo === 'BICICLETA_NO_DISPONIBLE'
    return <div className="pagina pagina-estrecha">
      <button className="btn btn-fantasma volver" onClick={onVolver}><Icono nombre="izquierda" /> Mapa</button>
      <Alerta tono={noDisponible ? 'aviso' : 'error'} titulo={noDisponible ? 'Bicicleta no disponible' : 'No pudimos cargar la bicicleta'}
        acciones={<>{!noDisponible && <button className="btn btn-secundario btn-sm" onClick={cargar}>Reintentar</button>}<button className="btn btn-oscuro btn-sm" onClick={onVolver}>Volver al mapa</button></>}>
        <p>{error.message}</p>{noDisponible && <p className="nota">Te llevamos de vuelta al mapa…</p>}
      </Alerta>
    </div>
  }
  if (!bici) return <div className="pagina"><Cargando texto="Verificando disponibilidad…" /></div>

  const alquilable = esAlquilable(bici, minima)
  const nivel = nivelBateria(bici.bateria, minima)
  return <div className="pagina detalle">
    <button className="btn btn-fantasma volver" onClick={onVolver}><Icono nombre="izquierda" /> Mapa</button>
    <div className="detalle-rejilla">
      <section className="detalle-heroe">
        <div className="dh-texto"><p className="sobretitulo">Bicicleta eléctrica · BikeGo</p><h1>{bici.id}</h1><EstadoBici estado={bici.estado} bateria={bici.bateria} minima={minima} /></div>
        <IlustracionBici className="dh-ilustracion" />
        <div className={`dh-bateria nivel-${nivel}`}>
          <div className="dh-bateria-cifra"><Icono nombre="rayo" /><strong>{bici.bateria}</strong><span>%</span></div>
          <BateriaBarra valor={bici.bateria} minima={minima} grande />
          <p>{nivel === 'ok' ? 'Carga suficiente para tu recorrido' : nivel === 'baja' ? 'Carga baja: ideal para trayectos cortos' : `Bajo el mínimo de ${minima} %: no se puede alquilar`}</p>
        </div>
      </section>
      <section className="detalle-info">
        <dl className="datos-rejilla grande">
          <div><dt><Icono nombre="ruta" /> Autonomía estimada</dt><dd>{bici.autonomiaKm.toLocaleString('es-CO')} km</dd></div>
          <div><dt><Icono nombre="ubicacion" /> Distancia aproximada</dt><dd>{bici.distanciaMetros >= 0 ? formatoDistancia(bici.distanciaMetros) : 'Sin ubicación'}</dd></div>
          <div className="ancho"><dt><Icono nombre="estacion" /> Estación</dt><dd>{bici.estacion}</dd></div>
        </dl>
        <div className="detalle-mapa">
          <MapaBicicletas bicicletas={[bici]} seleccionId={bici.id} bateriaMinima={minima} encuadre="puntos" />
        </div>
        <div className="accion-fija">
          <button className="btn btn-primario btn-grande btn-bloque" disabled={!alquilable} onClick={() => onAlquilar(bici.id)}>
            <Icono nombre="abierto" /> {alquilable ? 'Alquilar esta bici' : 'No disponible para alquilar'}</button>
        </div>
        <IncidenteForm bicicletaId={bici.id} onEnviado={onVolver} />
      </section>
    </div>
  </div>
}
