import { useEffect, useState } from 'react'
import { frasesModo, isMuted, setFrasesModo, setMuted, setVoiceOn, unlockAudio, voiceOn } from '../lib/sound'
import type { ModoFrases } from '../lib/phrases-spicy'
import { FullscreenToggle } from './FullscreenToggle'

// el botón va rotando: graciosas → atrevidas → solo número → graciosas…
const MODOS: Record<ModoFrases, { icon: string; title: string; next: ModoFrases }> = {
  graciosas: { icon: '😂', title: 'Frases graciosas', next: 'atrevidas' },
  atrevidas: { icon: '🌶️', title: 'Frases atrevidas (para adultos)', next: 'off' },
  off: { icon: '🙂', title: 'Solo el número, sin frases', next: 'graciosas' },
}

export function SoundToggle({ voice }: { voice?: boolean }) {
  const [muted, setM] = useState(isMuted())
  const [v, setV] = useState(voiceOn())
  const [modo, setModo] = useState<ModoFrases>(frasesModo())
  const [hint, setHint] = useState<string | null>(null)
  useEffect(() => {
    if (!hint) return
    const t = setTimeout(() => setHint(null), 2000)
    return () => clearTimeout(t)
  }, [hint])
  return (
    <div className="sound-toggle">
      <FullscreenToggle />
      <button
        className="icon-btn"
        title={muted ? 'Activar sonido' : 'Silenciar'}
        onClick={() => {
          unlockAudio()
          setMuted(!muted)
          setM(!muted)
        }}
      >
        {muted ? '🔇' : '🔊'}
      </button>
      {voice && !muted && (
        <button
          className={`icon-btn ${v ? '' : 'off'}`}
          title={v ? 'Quitar la voz' : 'Cantar los números en voz alta'}
          onClick={() => {
            setVoiceOn(!v)
            setV(!v)
          }}
        >
          🗣️
        </button>
      )}
      {voice && !muted && v && (
        <button
          className={`icon-btn ${modo === 'off' ? 'off' : ''}`}
          title={MODOS[modo].title}
          aria-label={MODOS[modo].title}
          onClick={() => {
            const next = MODOS[modo].next
            setFrasesModo(next)
            setModo(next)
            setHint(MODOS[next].title)
          }}
        >
          {MODOS[modo].icon}
        </button>
      )}
      {hint && <div className="toast">{hint}</div>}
    </div>
  )
}
