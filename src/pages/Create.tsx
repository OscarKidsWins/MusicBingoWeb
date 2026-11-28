import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import SongImporter from '../components/SongImporter'
import { backend } from '../lib/backend'
import { randomCode } from '../lib/bingo'
import { rememberHosted, useUid } from '../lib/hooks'
import { unlockAudio } from '../lib/sound'
import type { Game, GameMode, Song, SongSource } from '../lib/types'

// El borrador se guarda para no perderlo al ir y volver del inicio de sesión de Spotify
const DRAFT_KEY = 'mb:draft'
interface Draft {
  mode: GameMode
  title: string
  gridSize: number
  songs: Song[]
  sources: SongSource[]
}
const loadDraft = (): Draft => ({
  mode: 'music',
  title: '',
  gridSize: 4,
  songs: [],
  sources: [],
  ...JSON.parse(localStorage.getItem(DRAFT_KEY) ?? '{}'),
})

export default function Create() {
  const nav = useNavigate()
  const { uid, error } = useUid()
  const [d, setD] = useState<Draft>(loadDraft)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  useEffect(() => localStorage.setItem(DRAFT_KEY, JSON.stringify(d)), [d])
  const set = (p: Partial<Draft>) => setD((x) => ({ ...x, ...p }))

  const need = d.gridSize * d.gridSize
  const canCreate = !!uid && (d.mode === 'classic' || d.songs.length >= need)

  const create = async () => {
    if (!uid) return
    unlockAudio()
    setBusy(true)
    setErr(null)
    try {
      let code = randomCode()
      while (await backend.getGame(code)) code = randomCode()
      const title = d.title.trim() || (d.mode === 'music' ? 'Bingo musical' : 'Bingo')
      const game: Game = {
        code,
        mode: d.mode,
        title,
        hostId: uid,
        status: 'lobby',
        createdAt: Date.now(),
        announcements: [],
        ...(d.mode === 'music'
          ? { songs: d.songs, sources: d.sources ?? [], gridSize: d.gridSize, played: [] }
          : { drawn: [], autoSeconds: 0 }),
      }
      await backend.createGame(game)
      rememberHosted({ code, title, mode: d.mode, at: Date.now() })
      localStorage.removeItem(DRAFT_KEY)
      nav(`/host/${code}`, { replace: true })
    } catch (e: any) {
      setErr(e?.message ?? String(e))
      setBusy(false)
    }
  }

  return (
    <main className="page narrow">
      <Link to="/" className="back">← Inicio</Link>
      <h1>Nueva partida</h1>

      <div className="mode-pick">
        <button className={d.mode === 'music' ? 'on' : ''} onClick={() => set({ mode: 'music' })}>
          <span className="emoji">🎵</span>
          <strong>Bingo musical</strong>
          <small>Cartones con canciones de tu playlist</small>
        </button>
        <button className={d.mode === 'classic' ? 'on' : ''} onClick={() => set({ mode: 'classic' })}>
          <span className="emoji">🎱</span>
          <strong>Bingo clásico</strong>
          <small>90 bolas con animación y sonido</small>
        </button>
      </div>

      <div className="card stack">
        <label className="field">
          <span>Nombre de la partida</span>
          <input
            placeholder={d.mode === 'music' ? 'Bingo musical' : 'Bingo'}
            value={d.title}
            onChange={(e) => set({ title: e.target.value })}
          />
        </label>

        {d.mode === 'music' && (
          <label className="field">
            <span>Tamaño del cartón</span>
            <div className="seg">
              {[3, 4, 5].map((n) => (
                <button key={n} className={d.gridSize === n ? 'on' : ''} onClick={() => set({ gridSize: n })}>
                  {n}×{n}
                  <small>{n * n} canciones</small>
                </button>
              ))}
            </div>
          </label>
        )}
        {d.mode === 'classic' && (
          <p className="muted">
            Cartones de 3 filas con 15 números del 1 al 90. Tú sacas las bolas (a mano o automático) y salen con
            animación y voz en el móvil de cada jugador.
          </p>
        )}
      </div>

      {d.mode === 'music' && (
        <div className="card stack">
          <h2>Playlist</h2>
          <SongImporter songs={d.songs} sources={d.sources ?? []} onChange={(songs, sources) => set({ songs, sources })} />
          {d.songs.length < need && (
            <p className="warn">
              Necesitas al menos {need} canciones para cartones de {d.gridSize}×{d.gridSize}
              {d.songs.length > 0 && ` (te faltan ${need - d.songs.length})`}. Mejor el doble o más, para que los
              cartones sean distintos.
            </p>
          )}
        </div>
      )}

      {(error || err) && <p className="warn">⚠️ {error ?? err}</p>}
      <button className="btn primary big sticky-bottom" disabled={!canCreate || busy} onClick={create}>
        {busy ? 'Creando…' : 'Crear partida'}
      </button>
    </main>
  )
}
