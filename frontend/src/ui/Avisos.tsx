import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import Icono from '../components/Icono'

type TonoAviso = 'ok' | 'error' | 'info'
interface Aviso { id: number; texto: string; tono: TonoAviso }
const Ctx = createContext<(texto: string, tono?: TonoAviso) => void>(() => undefined)

export const useAvisar = () => useContext(Ctx)

/** Notificaciones breves para confirmaciones del servidor; los errores de formulario siguen junto al formulario. */
export function ProveedorAvisos({ children }: { children: ReactNode }) {
  const [avisos, setAvisos] = useState<Aviso[]>([])
  const cerrar = (id: number) => setAvisos((a) => a.filter((x) => x.id !== id))
  const avisar = useCallback((texto: string, tono: TonoAviso = 'ok') => {
    const id = Date.now() + Math.random()
    setAvisos((a) => [...a.slice(-2), { id, texto, tono }])
    setTimeout(() => cerrar(id), 5200)
  }, [])
  return <Ctx.Provider value={avisar}>{children}
    <div className="avisos" aria-live="polite">{avisos.map((a) => <div key={a.id} className={`aviso aviso-${a.tono}`} role={a.tono === 'error' ? 'alert' : 'status'}>
      <Icono nombre={a.tono === 'ok' ? 'ok' : a.tono === 'error' ? 'alerta' : 'info'} /><span>{a.texto}</span>
      <button className="btn-icono" aria-label="Cerrar notificación" onClick={() => cerrar(a.id)}><Icono nombre="cerrar" /></button></div>)}</div>
  </Ctx.Provider>
}
