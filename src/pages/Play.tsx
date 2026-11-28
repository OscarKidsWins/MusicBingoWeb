import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  AnnouncementOverlay,
  Ball,
  BallReveal,
  ClassicCardView,
  LastBalls,
  MusicCardView,
} from '../components/Bingo'
import { SoundToggle } from '../components/SoundToggle'
import { JoinBox } from '../components/JoinBox'
import { useWakeLock } from '../components/FullscreenToggle'
import { backend } from '../lib/backend'
import { classicCard, claimLabel, musicCard } from '../lib/bingo'
import { useGame, useMarks, usePlayers, useUid } from '../lib/hooks'
import { playClaimSound, playMarkSound, unlockAudio } from '../lib/sound'
import type { ClaimType, Game, Player } from '../lib/types'

const NAME_KEY = 'mb:name'
export const HEARTBEAT_MS = 30_000

export default function Play() {
  const code = (useParams().code ?? '').toUpperCase()
  const { uid, error } = useUid()
  const game = useGame(code)
  const players = usePlayers(code)
  const me = players.find((p) => p.id === uid)

  if (error) return <Msg text={'No se ha podido conectar: ' + error} />
  if (game === undefined || !uid) return <Msg text="Cargando…" />
  if (game === null) return <Msg text={`No existe ninguna partida con el código ${code}.`} />
  if (!me && game.status === 'finished')
    return (
      <main className="page narrow stack">
        <div className="card stack finished-box">
          <div className="big-emoji">🏁</div>
          <h2 style={{ justifyContent: 'center' }}>Esta partida ya ha terminado</h2>
          <p className="muted" style={{ margin: 0 }}>Pide al organizador el código de la siguiente.</p>
        </div>
        <JoinBox title="Entrar en otra partida" exclude={code} />
      </main>
    )
  if (!me) return <JoinForm key={code} game={game} uid={uid} players={players} />
  return <PlayerView key={code} game={game} me={me} />
}

function Msg({ text }: { text: string }) {
  return (
    <main className="page narrow center">
      <p>{text}</p>
      <Link className="btn secondary" to="/">Volver al inicio</Link>
    </main>
  )
}

function JoinForm({ game, uid, players }: { game: Game; uid: string; players: Player[] }) {
  const [name, setName] = useState(localStorage.getItem(NAME_KEY) ?? '')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const join = async (e: React.FormEvent) => {
    e.preventDefault()
    unlockAudio()
    const n = name.trim()
    if (!n) return
    setBusy(true)
    localStorage.setItem(NAME_KEY, n)
    try {
      // si ya existía (p. ej. recargando la página) se respeta su cartón
      const existing = await backend.getPlayer(game.code, uid)
      if (existing) return
      const card =
        game.mode === 'music'
          ? musicCard(
              (game.songs ?? []).map((s) => s.id),
              game.gridSize ?? 4,
              players.map((p) => p.card as string[]),
            )
          : classicCard()
      const now = Date.now()
      await backend.setPlayer(game.code, { id: uid, name: n, joinedAt: now, lastSeen: now, card, claim: null })
    } catch (e: any) {
      setErr(e?.message ?? String(e))
      setBusy(false)
    }
  }

  return (
    <main className="page narrow">
      <form className="card stack" onSubmit={join}>
        <div className="center">
          <div className="logo">{game.mode === 'music' ? '🎵' : '🎱'}</div>
          <h1>{game.title}</h1>
          <p className="muted">
            {game.mode === 'music' ? 'Bingo musical' : 'Bingo clásico'} · {players.length} jugadores
          </p>
        </div>
        <label className="field">
          <span>Tu nombre</span>
          <input autoFocus maxLength={20} value={name} onChange={(e) => setName(e.target.value)} placeholder="Cómo te verán los demás" />
        </label>
        <button className="btn primary big" disabled={!name.trim() || busy}>
          {busy ? 'Entrando…' : 'Coger mi cartón'}
        </button>
        {err && <p className="warn">⚠️ {err}</p>}
      </form>
    </main>
  )
}

function PlayerView({ game, me }: { game: Game; me: Player }) {
  const { marks, toggle, setMarks } = useMarks(game.code)
  const [autoMark, setAutoMark] = useState(() => localStorage.getItem('mb:automark') === '1')
  const songs = useMemo(() => new Map((game.songs ?? []).map((s) => [s.id, s])), [game.songs])
  const drawn = useMemo(() => game.drawn ?? [], [game.drawn])

  // Bingo clásico: marcar solo los números que salen (opcional)
  useEffect(() => {
    localStorage.setItem('mb:automark', autoMark ? '1' : '0')
    if (!autoMark || game.mode !== 'classic') return
    const ds = new Set(drawn)
    const card = me.card as number[]
    const should = card.map((n, i) => (n > 0 && ds.has(n) ? i : -1)).filter((i) => i >= 0)
    setMarks((m) => (should.every((i) => m.includes(i)) ? m : [...new Set([...m, ...should])]))
  }, [autoMark, drawn, game.mode, me.card, setMarks])

  const onToggle = (i: number) => {
    playMarkSound()
    toggle(i)
  }

  // la línea solo se puede cantar una vez por partida
  const lineaWinner = (game.announcements ?? []).find((a) => a.type === 'linea')

  const claim = async (type: ClaimType) => {
    if (type === 'linea' && lineaWinner) {
      alert(`La línea ya la ha cantado ${lineaWinner.playerName}. Ahora se juega a BINGO.`)
      return
    }
    if (!confirm(`¿Cantar ${claimLabel(type)}?`)) return
    playClaimSound()
    await backend.updatePlayer(game.code, me.id, { claim: { type, at: Date.now() }, rejected: null })
  }

  const finished = game.status === 'finished'
  const waiting = game.status === 'lobby'
  useWakeLock(!finished)

  // "Sigo aquí": el organizador ve quién está conectado
  useEffect(() => {
    if (finished) return
    const ping = () => {
      if (document.visibilityState === 'visible')
        void backend.updatePlayer(game.code, me.id, { lastSeen: Date.now() }).catch(() => {})
    }
    ping()
    const t = setInterval(ping, HEARTBEAT_MS)
    document.addEventListener('visibilitychange', ping)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', ping)
    }
  }, [finished, game.code, me.id])

  return (
    <main className={`page play ${finished ? "" : "compact"}`} onClick={unlockAudio}>
      <header className="play-head">
        <div>
          <Link
            to="/"
            className="back"
            onClick={(e) => {
              if (!finished && !confirm('¿Salir de la partida? Podrás volver a entrar con el mismo código.')) e.preventDefault()
            }}
          >
            ← Salir
          </Link>
          <h1>{game.title}</h1>
          <span className="muted small">
            {me.name} · código <b>{game.code}</b>
          </span>
        </div>
        <SoundToggle voice={game.mode === 'classic'} />
      </header>

      {waiting && <p className="note center">Esperando a que el organizador empiece la partida…</p>}
      {finished && (
        <>
          <div className="card stack finished-box">
            <div className="big-emoji">🎉</div>
            <h2 style={{ justifyContent: 'center' }}>¡Partida terminada!</h2>
            <p className="muted" style={{ margin: 0 }}>Gracias por jugar. ¿Os apuntáis a otra?</p>
          </div>
          <Winners game={game} />
          <JoinBox title="Jugar otra partida" exclude={game.code} />
          <Link className="btn ghost" to="/">
            Volver al inicio
          </Link>
        </>
      )}
      {game.mode === 'classic' && game.status === 'playing' && !!game.autoSeconds && game.autoPaused && (
        <p className="note center pulse">⏸ Partida en pausa</p>
      )}
      {/* premios ya dados, en una línea (el anuncio grande sale aparte) */}
      {!finished && (game.announcements ?? []).length > 0 && (
        <p className="winners-line">
          🏆{' '}
          {(game.announcements ?? []).map((a, i) => (
            <span key={i}>
              {claimLabel(a.type).replace(/[¡!]/g, '')}: <b>{a.playerName}</b>
            </span>
          ))}
        </p>
      )}

      {game.mode === 'classic' && (
        <>
          <div className="balls-row">
            <LastBalls drawn={drawn} count={finished ? 6 : 4} />
            <div className="balls-info">
              <span>{drawn.length}/90</span>
              <label className="check">
                <input type="checkbox" checked={autoMark} onChange={(e) => setAutoMark(e.target.checked)} />
                Auto
              </label>
            </div>
          </div>
          <ClassicCardView card={me.card as number[]} marks={marks} drawn={drawn} onToggle={onToggle} />
          {/* en vertical sobra alto: la última bola se ve enorme debajo del cartón */}
          {!finished && (
            <div className="big-last" aria-live="polite">
              {drawn.length > 0 ? (
                <>
                  <span className="big-last-label">Última bola</span>
                  <Ball n={drawn[drawn.length - 1]} size="xl" />
                </>
              ) : (
                <span className="big-last-label">Todavía no ha salido ninguna bola</span>
              )}
            </div>
          )}
          <p className="rotate-hint">📱↻ Gira el móvil para ver los números más grandes</p>
        </>
      )}

      {game.mode === 'music' && (
        <>
          <p className="muted small center music-hint">
            Toca una canción cuando suene · {(game.played ?? []).length} canciones han sonado
          </p>
          <MusicCardView
            card={me.card as string[]}
            songs={songs}
            gridSize={game.gridSize ?? 4}
            marks={marks}
            onToggle={onToggle}
          />
        </>
      )}

      {!me.claim && me.rejected && !finished && (
        <div className="rejected" role="alert">
          <div className="rj-top">
            <span>❌ Tu {claimLabel(me.rejected.type).replace(/[¡!]/g, '')} no era correcta</span>
            <button
              className="x"
              aria-label="Cerrar aviso"
              onClick={() => void backend.updatePlayer(game.code, me.id, { rejected: null })}
            >
              ✕
            </button>
          </div>
          {me.rejected.missing.length > 0 && (
            <>
              <span className="small">
                {game.mode === 'music' ? 'Todavía no han sonado:' : 'Todavía no han salido:'}
              </span>
              <div className="missing-list">
                {me.rejected.missing.map((m, i) => (
                  <span key={i} className="miss">{m}</span>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {me.claim ? (
        <p className="note center pulse">
          Has cantado {claimLabel(me.claim.type)}. El organizador lo está comprobando…
        </p>
      ) : (
        !finished && (
          <div className="claim-row">
            <button
              className={`btn claim linea ${lineaWinner ? 'done' : ''}`}
              disabled={waiting || !!lineaWinner}
              onClick={() => claim('linea')}
            >
              {lineaWinner ? (
                <span className="done-label">
                  Línea ya cantada<small>{lineaWinner.playerName}</small>
                </span>
              ) : (
                '¡Línea!'
              )}
            </button>
            <button className="btn claim bingo" disabled={waiting} onClick={() => claim('bingo')}>
              ¡BINGO!
            </button>
          </div>
        )
      )}

      {game.mode === 'classic' && <BallReveal drawn={drawn} />}
      <AnnouncementOverlay list={game.announcements ?? []} myId={me.id} />
    </main>
  )
}

export function Winners({ game }: { game: Game }) {
  const list = game.announcements ?? []
  if (!list.length) return null
  return (
    <div className="card stack small-gap">
      <h3>Premios</h3>
      {list.map((a, i) => (
        <div key={i} className="winner">
          <span className={`tag ${a.type}`}>{claimLabel(a.type)}</span> {a.playerName}
        </div>
      ))}
    </div>
  )
}
