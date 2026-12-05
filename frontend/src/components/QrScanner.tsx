import { useEffect, useRef, useState } from 'react'
import { Html5Qrcode } from 'html5-qrcode'

export type EstadoCamara = 'iniciando' | 'activa' | 'sin-permiso' | 'sin-camara'

interface Props {
  onLeido: (contenido: string) => void
  onEstado?: (e: EstadoCamara) => void
  /** Se informa si la cámara permite linterna y cómo activarla. */
  onLinterna?: (control: ((encender: boolean) => Promise<void>) | null) => void
}

/** SWR-02.1: lee el QR con la cámara del dispositivo. La validación del contenido la hace siempre el servidor. */
export default function QrScanner({ onLeido, onEstado, onLinterna }: Props) {
  const contenedorId = 'lector-qr'
  const [estado, setEstado] = useState<EstadoCamara>('iniciando')
  const callbacks = useRef({ onLeido, onEstado, onLinterna })
  callbacks.current = { onLeido, onEstado, onLinterna }

  useEffect(() => {
    const qr = new Html5Qrcode(contenedorId, { verbose: false })
    let leido = false
    const cambiar = (e: EstadoCamara) => { setEstado(e); callbacks.current.onEstado?.(e) }
    const inicio = qr.start(
      { facingMode: 'environment' },
      { fps: 12, qrbox: (w, h) => { const lado = Math.floor(Math.min(w, h) * 0.68); return { width: lado, height: lado } }, disableFlip: false },
      (texto) => {
        if (leido) return
        leido = true
        navigator.vibrate?.(40)
        qr.stop().catch(() => undefined)
        callbacks.current.onLeido(texto)
      },
      () => undefined,
    ).then(() => {
      cambiar('activa')
      try {
        const linterna = qr.getRunningTrackCameraCapabilities().torchFeature()
        callbacks.current.onLinterna?.(linterna.isSupported() ? (encender) => linterna.apply(encender) : null)
      } catch { callbacks.current.onLinterna?.(null) }
    }).catch((e: unknown) => {
      const texto = String(e instanceof Error ? `${e.name} ${e.message}` : e)
      cambiar(/NotAllowed|Permission|denied/i.test(texto) ? 'sin-permiso' : 'sin-camara')
    })

    // Espera a que termine el arranque antes de liberar la cámara.
    return () => {
      inicio.then(() => (qr.isScanning ? qr.stop() : undefined)).then(() => qr.clear()).catch(() => undefined)
    }
  }, [])

  return <div id={contenedorId} className={`lector lector-${estado}`} />
}

/** Alternativa en computador: leer el QR desde una imagen. */
export async function leerQrDeImagen(archivo: File): Promise<string> {
  const qr = new Html5Qrcode('lector-imagen-oculto')
  try {
    return await qr.scanFile(archivo, false)
  } finally {
    qr.clear()
  }
}
