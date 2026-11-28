import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { unlockAudio } from '../lib/sound'

/** Saca el código de partida de lo que lea el QR (enlace .../#/jugar/CODIGO) o de un código suelto */
function codeFrom(text: string): string | null {
  const m = text.match(/#\/jugar\/([A-Za-z0-9]{4,6})/)
  if (m) return m[1].toUpperCase()
  const t = text.trim().toUpperCase()
  return /^[A-Z0-9]{4,6}$/.test(t) ? t : null
}

type Detector = { detect: (src: HTMLVideoElement) => Promise<{ rawValue: string }[]> }
const canScan = () => 'BarcodeDetector' in window && !!navigator.mediaDevices?.getUserMedia

/** Escribir el código o escanear el QR con la cámara para entrar a una partida */
export function JoinBox({ title = 'Unirme a una partida', exclude }: { title?: string; exclude?: string }) {
  const nav = useNavigate()
  const [code, setCode] = useState('')
  const [scanning, setScanning] = useState(false)
  const [help, setHelp] = useState(false)

  const go = (c: string) => {
    unlockAudio()
    nav(`/jugar/${c}`)
  }

  const join = (e: React.FormEvent) => {
    e.preventDefault()
    const c = code.trim().toUpperCase()
    if (c.length >= 4 && c !== exclude) go(c)
  }

  return (
    <form className="card stack" onSubmit={join}>
      <h2>{title}</h2>
      <p className="muted small" style={{ margin: 0 }}>
        Escribe el código que te ha dado el organizador o escanea su código QR.
      </p>
      <input
        className="code-input"
        placeholder="CÓDIGO"
        value={code}
        maxLength={6}
        autoCapitalize="characters"
        autoComplete="off"
        onChange={(e) => setCode(e.target.value.toUpperCase())}
      />
      <button className="btn primary big" disabled={code.trim().length < 4}>
        ¡Entrar a jugar!
      </button>
      <button type="button" className="btn ghost" onClick={() => (canScan() ? setScanning(true) : setHelp(true))}>
        📷 Escanear código QR
      </button>
      {help && (
        <p className="note small">
          Abre la <b>cámara</b> del móvil y apunta al código QR de la pantalla del organizador: te aparecerá un enlace
          para entrar directamente a la partida.
        </p>
      )}
      {scanning && (
        <QrScanner
          onCode={(c) => {
            setScanning(false)
            if (c !== exclude) go(c)
          }}
          onClose={() => setScanning(false)}
          onFail={() => {
            setScanning(false)
            setHelp(true)
          }}
        />
      )}
    </form>
  )
}

function QrScanner({ onCode, onClose, onFail }: { onCode: (c: string) => void; onClose: () => void; onFail: () => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const [hint, setHint] = useState('Apunta al código QR del organizador')

  useEffect(() => {
    let stream: MediaStream | null = null
    let stop = false
    const run = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false })
        if (stop) return
        const v = video.current!
        v.srcObject = stream
        await v.play()
        const Ctor = (window as unknown as { BarcodeDetector: new (o: object) => Detector }).BarcodeDetector
        const detector = new Ctor({ formats: ['qr_code'] })
        while (!stop) {
          const codes = await detector.detect(v).catch(() => [])
          for (const c of codes) {
            const found = codeFrom(c.rawValue)
            if (found) return onCode(found)
            setHint('Ese QR no es de una partida de Bingo Party')
          }
          await new Promise((r) => setTimeout(r, 250))
        }
      } catch {
        if (!stop) onFail()
      }
    }
    void run()
    return () => {
      stop = true
      stream?.getTracks().forEach((t) => t.stop())
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="scanner" onClick={onClose}>
      <div className="scanner-box" onClick={(e) => e.stopPropagation()}>
        <video ref={video} playsInline muted />
        <div className="scanner-frame" />
        <p>{hint}</p>
        <button type="button" className="btn ghost" onClick={onClose}>
          Cancelar
        </button>
      </div>
    </div>
  )
}
