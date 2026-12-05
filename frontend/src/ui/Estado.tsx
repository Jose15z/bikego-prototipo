import Icono, { type NombreIcono } from '../components/Icono'

export type Tono = 'ok' | 'aviso' | 'error' | 'neutro' | 'uso' | 'lima'

export function Insignia({ tono = 'neutro', children, punto = false }: { tono?: Tono; children: React.ReactNode; punto?: boolean }) {
  return <span className={`insignia insignia-${tono}`}>{punto && <i aria-hidden="true" />}{children}</span>
}

/** /api/bicicletas devuelve la etiqueta ("Disponible") y /api/flota el código (DISPONIBLE); ambos se normalizan al código. */
export const codigoEstado = (estado: string) => estado.normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().toUpperCase().replace(/\s+/g, '_')
export const esAlquilable = (b: { estado: string; bateria: number }, minima = 20) => codigoEstado(b.estado) === 'DISPONIBLE' && b.bateria >= minima

const ESTADOS: Record<string, [string, Tono]> = {
  DISPONIBLE: ['Disponible', 'ok'],
  EN_USO: ['En uso', 'uso'],
  EN_MANTENIMIENTO: ['En mantenimiento', 'aviso'],
}

/** Estado tal como lo informa el backend; una bici disponible bajo la batería mínima no se presenta como alquilable. */
export function EstadoBici({ estado: original, bateria, minima = 20 }: { estado: string; bateria: number; minima?: number }) {
  const estado = codigoEstado(original)
  if (estado === 'DISPONIBLE' && bateria < minima) return <Insignia tono="error" punto>Batería bajo el mínimo</Insignia>
  const [texto, tono] = ESTADOS[estado] ?? [estado.replace(/_/g, ' ').toLowerCase(), 'neutro']
  return <Insignia tono={tono} punto>{texto}</Insignia>
}

export function EstadoVacio({ icono = 'bicicleta', titulo, children, acciones }: { icono?: NombreIcono; titulo: string; children?: React.ReactNode; acciones?: React.ReactNode }) {
  return <div className="estado-vacio"><span className="estado-icono"><Icono nombre={icono} /></span><h3>{titulo}</h3>{children && <p>{children}</p>}{acciones && <div className="acciones">{acciones}</div>}</div>
}

export function Alerta({ tono = 'error', titulo, children, acciones, icono }: { tono?: 'error' | 'aviso' | 'ok' | 'info'; titulo?: string; children?: React.ReactNode; acciones?: React.ReactNode; icono?: NombreIcono }) {
  const ic: NombreIcono = icono ?? (tono === 'ok' ? 'ok' : tono === 'info' ? 'info' : 'alerta')
  return <div className={`alerta alerta-${tono}`} role={tono === 'error' ? 'alert' : 'status'}>
    <Icono nombre={ic} />
    <div>{titulo && <strong>{titulo}</strong>}{children && <div className="alerta-texto">{children}</div>}{acciones && <div className="acciones">{acciones}</div>}</div>
  </div>
}

export function Esqueleto({ alto = 16, ancho = '100%', radio }: { alto?: number; ancho?: number | string; radio?: number }) {
  return <span className="esqueleto" style={{ height: alto, width: ancho, borderRadius: radio }} aria-hidden="true" />
}

export function FilaEsqueleto() {
  return <div className="fila-esqueleto" aria-hidden="true"><Esqueleto alto={44} ancho={44} radio={12} /><div><Esqueleto alto={12} ancho="45%" /><Esqueleto alto={10} ancho="70%" /></div><Esqueleto alto={20} ancho={40} /></div>
}

export function Cargando({ texto = 'Cargando…' }: { texto?: string }) {
  return <div className="cargando" role="status"><span className="spinner" aria-hidden="true" /><p>{texto}</p></div>
}
