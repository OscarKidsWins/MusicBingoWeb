import { useEffect, useState } from 'react'

type FsDoc = Document & { webkitFullscreenElement?: Element; webkitExitFullscreen?: () => Promise<void> }
type FsEl = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> }

const doc = document as FsDoc
const root = document.documentElement as FsEl
const canFullscreen = !!(root.requestFullscreen || root.webkitRequestFullscreen)
const isFull = () => !!(doc.fullscreenElement || doc.webkitFullscreenElement)
// Abierta desde el icono de la pantalla de inicio (ya ocupa toda la pantalla)
const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true

/** Botón de pantalla completa. En iPhone (sin API de pantalla completa) explica cómo añadirla a la pantalla de inicio. */
export function FullscreenToggle() {
  const [full, setFull] = useState(isFull())
  const [help, setHelp] = useState(false)

  useEffect(() => {
    const on = () => setFull(isFull())
    document.addEventListener('fullscreenchange', on)
    document.addEventListener('webkitfullscreenchange', on)
    return () => {
      document.removeEventListener('fullscreenchange', on)
      document.removeEventListener('webkitfullscreenchange', on)
    }
  }, [])

  if (isStandalone()) return null

  const toggle = async () => {
    try {
      if (!canFullscreen) return setHelp(true)
      if (isFull()) await (doc.exitFullscreen?.() ?? doc.webkitExitFullscreen?.())
      else await (root.requestFullscreen?.({ navigationUI: 'hide' }) ?? root.webkitRequestFullscreen?.())
    } catch {
      setHelp(true)
    }
  }

  return (
    <>
      <button
        className="icon-btn fs-btn"
        title={full ? 'Salir de pantalla completa' : 'Pantalla completa'}
        aria-label={full ? 'Salir de pantalla completa' : 'Pantalla completa'}
        onClick={toggle}
      >
        {/* flechas hacia fuera (ampliar) o hacia dentro (reducir) */}
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
          {full ? (
            <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />
          ) : (
            <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
          )}
        </svg>
      </button>
      {help && (
        <div className="announce" onClick={() => setHelp(false)}>
          <div className="card stack help-box">
            <h2>Pantalla completa</h2>
            <p>
              Este navegador no deja poner la web a pantalla completa. Para verla sin barras, añádela a la pantalla
              de inicio:
            </p>
            <p>
              <b>iPhone (Safari):</b> botón <b>Compartir</b> ⬆️ → <b>Añadir a pantalla de inicio</b>.
              <br />
              <b>Android:</b> menú <b>⋮</b> → <b>Añadir a pantalla de inicio</b>.
            </p>
            <p className="muted small">Después ábrela desde ese icono y ocupará toda la pantalla.</p>
            <button className="btn primary">Entendido</button>
          </div>
        </div>
      )}
    </>
  )
}

/** Mantiene la pantalla encendida mientras se juega (si el navegador lo permite) */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null
    let stopped = false
    const request = async () => {
      try {
        lock = await navigator.wakeLock.request('screen')
      } catch {
        /* sin permiso: no pasa nada */
      }
    }
    // al volver a la pestaña el bloqueo se pierde: lo pedimos otra vez
    const onVisible = () => document.visibilityState === 'visible' && !stopped && void request()
    void request()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      stopped = true
      document.removeEventListener('visibilitychange', onVisible)
      void lock?.release()
    }
  }, [active])
}
