export type NivelBateria = 'ok' | 'baja' | 'critica'

/** Bajo la batería mínima del backend la bicicleta no es alquilable; por debajo de 40 % se advierte. */
export function nivelBateria(valor: number, minima = 20): NivelBateria {
  return valor < minima ? 'critica' : valor < 40 ? 'baja' : 'ok'
}

export function BateriaBarra({ valor, minima = 20, grande = false }: { valor: number; minima?: number; grande?: boolean }) {
  const nivel = nivelBateria(valor, minima)
  return (
    <div className={`bateria-barra nivel-${nivel}${grande ? ' grande' : ''}`} role="meter" aria-valuenow={valor}
      aria-valuemin={0} aria-valuemax={100} aria-label={`Batería ${valor} %`}>
      <span style={{ ['--v' as string]: `${Math.max(0, Math.min(100, valor))}%` }} />
    </div>
  )
}

export function BateriaAnillo({ valor, minima = 20, tam = 84 }: { valor: number; minima?: number; tam?: number }) {
  const nivel = nivelBateria(valor, minima)
  const r = 42, c = 2 * Math.PI * r
  return (
    <div className={`bateria-anillo nivel-${nivel}`} style={{ width: tam, height: tam }} role="img" aria-label={`Batería ${valor} %`}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle className="pista" cx="50" cy="50" r={r} />
        <circle className="carga" cx="50" cy="50" r={r} strokeDasharray={c}
          style={{ ['--c' as string]: c, ['--off' as string]: c * (1 - valor / 100) }} />
      </svg>
      <span><strong>{valor}</strong><small>%</small></span>
    </div>
  )
}
