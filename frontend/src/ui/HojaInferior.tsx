import { useRef, type ReactNode } from 'react'

export type EstadoHoja = 'recogida' | 'media' | 'expandida'

/** Hoja inferior móvil: el tirador alterna alturas con toque, teclado o gesto vertical. */
export default function HojaInferior({ estado, onEstado, children, etiqueta }: { estado: EstadoHoja; onEstado: (e: EstadoHoja) => void; children: ReactNode; etiqueta: string }) {
  const inicio = useRef<number | null>(null)
  const orden: EstadoHoja[] = ['recogida', 'media', 'expandida']
  const mover = (dir: 1 | -1) => onEstado(orden[Math.max(0, Math.min(2, orden.indexOf(estado) + dir))])
  return (
    <section className={`hoja hoja-${estado}`} aria-label={etiqueta}>
      <button className="hoja-tirador" aria-label={estado === 'expandida' ? 'Contraer panel' : 'Expandir panel'} aria-expanded={estado === 'expandida'}
        onClick={() => onEstado(estado === 'expandida' ? 'media' : 'expandida')}
        onPointerDown={(e) => { inicio.current = e.clientY }}
        onPointerUp={(e) => { if (inicio.current === null) return; const dy = e.clientY - inicio.current; inicio.current = null; if (Math.abs(dy) > 30) { e.preventDefault(); mover(dy < 0 ? 1 : -1) } }}>
        <span />
      </button>
      <div className="hoja-contenido">{children}</div>
    </section>
  )
}
