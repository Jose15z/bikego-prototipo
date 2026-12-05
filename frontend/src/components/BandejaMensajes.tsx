import { useEffect, useState } from 'react'
import { api } from '../api'
import type { Mensaje } from '../types'
import Icono from './Icono'
import { EstadoVacio } from '../ui/Estado'

export default function BandejaMensajes() {
  const [mensajes, setMensajes] = useState<Mensaje[] | null>(null)
  const [error, setError] = useState('')
  const cargar = () => { setError(''); api.mensajes().then(setMensajes).catch((e) => setError(e.message)) }
  useEffect(() => { cargar(); const t = setInterval(cargar, 30000); return () => clearInterval(t) }, [])
  return <section className="tarjeta bandeja">
    <div className="titulo-con-accion"><h2 className="titulo-seccion"><Icono nombre="campana" /> Notificaciones</h2><button className="btn btn-fantasma btn-sm" onClick={cargar}><Icono nombre="refrescar" /> Actualizar</button></div>
    <p className="nota">Comunicaciones de tu cuenta y novedades de tus viajes.</p>
    {error && <p className="error-texto" role="alert">{error}</p>}
    {mensajes?.length === 0 && <EstadoVacio icono="campana" titulo="Todo al día">No tienes mensajes nuevos.</EstadoVacio>}
    <div className="mensajes">{mensajes?.map((m) => <details key={m.id} className="mensaje">
      <summary><span className="msj-icono"><Icono nombre={m.asunto.toLowerCase().includes('recibo') ? 'recibo' : 'campana'} /></span><span><strong>{m.asunto}</strong><small>{new Date(m.fecha).toLocaleString('es-CO')}</small></span><Icono nombre="derecha" className="msj-flecha" /></summary>
      <pre className="mensaje-contenido">{m.contenido}</pre><small className="nota">Para: {m.destinatario} · {m.canal}</small>
    </details>)}</div>
  </section>
}
