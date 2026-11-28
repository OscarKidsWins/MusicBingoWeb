import { useState } from 'react'
import { isMuted, setMuted, setVoiceOn, unlockAudio, voiceOn } from '../lib/sound'
import { FullscreenToggle } from './FullscreenToggle'

export function SoundToggle({ voice }: { voice?: boolean }) {
  const [muted, setM] = useState(isMuted())
  const [v, setV] = useState(voiceOn())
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
    </div>
  )
}
