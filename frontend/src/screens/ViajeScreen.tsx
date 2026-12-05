import { useEffect, useRef, useState } from 'react'
import { api, formatoCOP } from '../api'
import Icono from '../components/Icono'
import FinalizarViaje from '../components/FinalizarViaje'
import IncidenteForm from '../components/IncidenteForm'
import type { Viaje } from '../types'
import { Insignia } from '../ui/Estado'

interface Props {
  viajeInicial: Viaje
  onFinalizado: (id: number) => void
  recibidoEn: number
}

const reloj = (s: number) => {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), seg = s % 60
  const dos = (n: number) => n.toString().padStart(2, '0')
  return h > 0 ? `${h}:${dos(m)}:${dos(seg)}` : `${dos(m)}:${dos(seg)}`
}

/** SWR-02.8: viaje en curso con tiempo, distancia estimada y costo acumulado (sincronizado con el servidor cada 15 s). */
export default function ViajeScreen({ viajeInicial, recibidoEn, onFinalizado }: Props) {
  const [viaje, setViaje] = useState(viajeInicial)
  const [segundos, setSegundos] = useState(viajeInicial.segundosTranscurridos)
  const [msRender, setMsRender] = useState<number | null>(null)
  const [sincronizado, setSincronizado] = useState(true)
  const inicioLocal = useRef(Date.now() - viajeInicial.segundosTranscurridos * 1000)

  useEffect(() => { setMsRender(Math.round(performance.now() - recibidoEn)) }, [recibidoEn])
  useEffect(() => { const t = setInterval(() => setSegundos(Math.floor((Date.now() - inicioLocal.current) / 1000)), 1000); return () => clearInterval(t) }, [])
  useEffect(() => {
    const t = setInterval(() => {
      api.viaje(viaje.idViaje).then((v) => { setViaje(v); setSincronizado(true); inicioLocal.current = Date.now() - v.segundosTranscurridos * 1000 })
        .catch(() => setSincronizado(false))
    }, 15000)
    return () => clearInterval(t)
  }, [viaje.idViaje])

  const costo = viaje.tarifaBase + Math.ceil(segundos / 60) * viaje.tarifaMinuto
  const distancia = (viaje.velocidadPromedioKmh * segundos) / 3600

  return <div className="pagina viaje">
    <section className="viaje-heroe">
      <div className="vh-superior">
        {viaje.conIncidente ? <Insignia tono="aviso" punto>Con incidente · cobro en revisión</Insignia> : <Insignia tono="lima" punto>Viaje en curso</Insignia>}
        <span className="vh-sync" title={sincronizado ? 'Sincronizado con el servidor' : 'Sin conexión: el tiempo sigue contando localmente'}>
          <Icono nombre={sincronizado ? 'refrescar' : 'sinConexion'} /> {sincronizado ? 'Sincronizado' : 'Sin conexión'}</span>
      </div>
      <p className="vh-bici"><Icono nombre="bicicleta" /> {viaje.idBicicleta} · Viaje #{viaje.idViaje}</p>
      <h1 className="vh-reloj" aria-label={`Tiempo transcurrido ${reloj(segundos)}`}><span aria-hidden="true">{reloj(segundos)}</span></h1>
      <p className="vh-inicio">Desde las {new Date(viaje.horaInicio).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })}</p>
      <dl className="vh-metricas">
        <div><dt>Costo acumulado</dt><dd>{formatoCOP(costo)}</dd></div>
        <div><dt>Distancia estimada</dt><dd>{distancia.toFixed(2).replace('.', ',')} km</dd></div>
        <div><dt>Tarifa</dt><dd>{formatoCOP(viaje.tarifaBase)} + {formatoCOP(viaje.tarifaMinuto)}/min</dd></div>
      </dl>
      <p className="vh-nota"><Icono nombre="info" /> La distancia se estima con una velocidad promedio de {viaje.velocidadPromedioKmh} km/h; BikeGo no rastrea tu recorrido.</p>
    </section>
    <div className="viaje-cuerpo">
      <FinalizarViaje id={viaje.idViaje} onFinalizado={onFinalizado} />
      <section className="tarjeta"><h2 className="titulo-seccion">¿Algo no va bien?</h2><p className="nota">Reporta daños, un candado bloqueado o un accidente. Adjuntamos tu ubicación GPS.</p><IncidenteForm bicicletaId={viaje.idBicicleta} /></section>
    </div>
    {msRender !== null && <p className="metrica">Pantalla mostrada {msRender} ms después de la confirmación del candado</p>}
  </div>
}
