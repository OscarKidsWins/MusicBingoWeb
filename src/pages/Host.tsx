import { QRCodeSVG } from 'qrcode.react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { AnnouncementOverlay, BallReveal, ClassicBoard, LastBalls } from '../components/Bingo'
import { SoundToggle } from '../components/SoundToggle'
import { useWakeLock } from '../components/FullscreenToggle'
import { backend } from '../lib/backend'
import { CLASSIC_MAX, claimDetail, claimLabel, randInt, type ClaimDetail } from '../lib/bingo'
import { useGame, usePlayers, useUid } from '../lib/hooks'
import { songKey } from '../lib/importers'
import { SourceList } from '../components/SongImporter'
import { playClaimSound, playJoinSound, unlockAudio } from '../lib/sound'
import { nowPlaying, spotifyEnabled, spotifyLoggedIn, spotifyLogin, redirectUri, type NowPlaying } from '../lib/spotify'
import type { ClaimType, Game, Player } from '../lib/types'
import { HEARTBEAT_MS, Winners } from './Play'

export default function Host() {
  const code = (useParams().code ?? '').toUpperCase()
  const { uid } = useUid()
  const game = useGame(code)
  const players = usePlayers(code)

  if (game === undefined || !uid) return <main className="page center">Cargando…</main>
  if (game === null) return <main className="page center">No existe la partida {code}. <Link to="/">Inicio</Link></main>
  if (game.hostId !== uid)
    return (
      <main className="page narrow center stack">
        <p>Esta partida la organiza otra persona.</p>
        <Link className="btn primary" to={`/jugar/${code}`}>Jugar en ella</Link>
      </main>
    )
  return <HostView key={code} game={game} players={players} />
}

function HostView({ game, players }: { game: Game; players: Player[] }) {
  const joinUrl = `${redirectUri()}#/jugar/${game.code}`
  const update = (d: Partial<Game>) => backend.updateGame(game.code, d)
  const claims = players.filter((p) => p.claim)
  useWakeLock(game.status !== 'finished')

  // aviso sonoro cuando alguien canta
  const prevClaims = useRef(claims.length)
  useEffect(() => {
    if (claims.length > prevClaims.current) playClaimSound()
    prevClaims.current = claims.length
  }, [claims.length])

  const share = async () => {
    const text = `¡Únete a "${game.title}"! Código ${game.code}`
    if (navigator.share) await navigator.share({ title: game.title, text, url: joinUrl }).catch(() => {})
    else {
      await navigator.clipboard.writeText(joinUrl)
      alert('Enlace copiado')
    }
  }

  return (
    <main className="page host" onClick={unlockAudio}>
      <header className="play-head">
        <div>
          <Link to="/" className="back">← Inicio</Link>
          <h1>{game.title}</h1>
          <span className="muted small">{game.mode === 'music' ? '🎵 Bingo musical' : '🎱 Bingo clásico'} · organizador</span>
        </div>
        <SoundToggle voice={game.mode === 'classic'} />
      </header>

      <section className="card join-box">
        <div>
          <div className="muted small">Código de la partida</div>
          <div className="big-code">{game.code}</div>
          <div className="muted small">Entrad en esta web y poned el código, o escanead el QR</div>
          <div className="row">
            <button className="btn secondary" onClick={share}>Compartir enlace</button>
            <a className="btn ghost" href={`#/jugar/${game.code}`} target="_blank" rel="noreferrer">
              Jugar yo también
            </a>
          </div>
        </div>
        <div className="qr">
          <QRCodeSVG value={joinUrl} size={132} marginSize={2} />
        </div>
      </section>

      <PlayersPanel players={players} />

      {claims.length > 0 && (
        <section className="card stack claims">
          <h2>🔔 Están cantando</h2>
          {claims.map((p) => (
            <ClaimRow key={p.id} game={game} player={p} />
          ))}
        </section>
      )}

      <section className="card stack">
        <div className="row between">
          <h2>Estado</h2>
          <span className={`tag status-${game.status}`}>
            {game.status === 'lobby' ? 'Esperando jugadores' : game.status === 'playing' ? 'En juego' : 'Terminada'}
          </span>
        </div>
        {game.status === 'lobby' && (
          <button className="btn primary big" onClick={() => update({ status: 'playing' })}>
            ▶ Empezar partida
          </button>
        )}
        {game.status === 'playing' && (
          <button className="btn ghost" onClick={() => confirm('¿Terminar la partida?') && update({ status: 'finished' })}>
            Terminar partida
          </button>
        )}
        {game.status === 'finished' && (
          <button className="btn ghost" onClick={() => update({ status: 'playing' })}>
            Reabrir partida
          </button>
        )}
      </section>

      {game.mode === 'classic' ? <ClassicHost game={game} paused={claims.length > 0} /> : <MusicHost game={game} />}

      <Winners game={game} />

      <AnnouncementOverlay list={game.announcements ?? []} />
    </main>
  )
}

// ------------------------------------------------------------ Jugadores conectados

/** Conectado = su móvil ha dado señales hace poco (los jugadores avisan cada 30 s) */
const isOnline = (p: Player, now: number) => now - (p.lastSeen ?? p.joinedAt) < HEARTBEAT_MS * 2 + 10_000

function PlayersPanel({ players }: { players: Player[] }) {
  const [now, setNow] = useState(Date.now())
  const [toast, setToast] = useState<string | null>(null)
  const known = useRef<Set<string> | null>(null)

  // refrescar el estado "conectado" aunque no cambie nada en la base de datos
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 10_000)
    return () => clearInterval(t)
  }, [])

  // aviso (sonido + mensaje) cuando entra alguien nuevo; al abrir el panel no avisa de los que ya estaban
  useEffect(() => {
    if (known.current === null) {
      known.current = new Set(players.map((p) => p.id))
      return
    }
    const nuevos = players.filter((p) => !known.current!.has(p.id))
    if (!nuevos.length) return
    nuevos.forEach((p) => known.current!.add(p.id))
    playJoinSound()
    setToast(nuevos.length === 1 ? `${nuevos[0].name} se ha unido` : `${nuevos.length} jugadores se han unido`)
  }, [players])

  // el aviso se quita solo a los 3,5 s (aparte, para que otros cambios de la lista no lo dejen fijo)
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 3500)
    return () => clearTimeout(t)
  }, [toast])

  const online = players.filter((p) => isOnline(p, now)).length
  const recent = (p: Player) => now - p.joinedAt < 8000

  return (
    <section className="card stack small-gap players-panel">
      <div className="row between">
        <h2>Jugadores</h2>
        <span className="tag status-playing">
          {online} conectado{online === 1 ? '' : 's'}
          {players.length > online && <span className="muted"> · {players.length - online} sin conexión</span>}
        </span>
      </div>
      {players.length === 0 ? (
        <p className="muted waiting-dots">Esperando a que se una alguien</p>
      ) : (
        <ul className="player-list">
          {players.map((p) => {
            const on = isOnline(p, now)
            return (
              <li key={p.id} className={`${on ? 'on' : 'off'} ${recent(p) ? 'new' : ''}`}>
                <span className="dot" title={on ? 'Conectado' : 'Sin conexión'} />
                <span className="pname">{p.name}</span>
                {p.claim && <span className="tag bingo">{claimLabel(p.claim.type)}</span>}
                <span className="muted small">
                  {on ? `entró ${hora(p.joinedAt)}` : `visto ${hace(now - (p.lastSeen ?? p.joinedAt))}`}
                </span>
              </li>
            )
          })}
        </ul>
      )}
      {toast && <div className="toast">👋 {toast}</div>}
    </section>
  )
}

const hora = (t: number) => new Date(t).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })
function hace(ms: number) {
  const min = Math.round(ms / 60_000)
  return min < 1 ? 'hace un momento' : min === 1 ? 'hace 1 min' : `hace ${min} min`
}

function ClaimRow({ game, player }: { game: Game; player: Player }) {
  const type = player.claim!.type
  const d = claimDetail(game, player, type)
  const lineaWinner = (game.announcements ?? []).find((a) => a.type === 'linea')
  const valid = d.valid
  const resolve = async (accept: boolean) => {
    if (accept)
      await backend.updateGame(game.code, {
        announcements: [
          ...(game.announcements ?? []),
          { type, playerId: player.id, playerName: player.name, at: Date.now() },
        ],
        ...(type === 'bingo' ? { status: 'finished' as const } : {}),
      })
    await backend.updatePlayer(game.code, player.id, {
      claim: null,
      // al rechazar, el jugador ve qué le faltaba
      rejected: accept ? null : { type, missing: d.missing, at: Date.now() },
    })
  }
  const what = type === 'linea' ? 'de la línea' : 'del cartón'
  return (
    <div className={`claim ${valid ? 'ok' : 'bad'}`}>
      <div className="claim-head">
        <div className="claim-who">
          <strong>{player.name}</strong> canta <b>{claimLabel(type)}</b>
        </div>
        <div className="claim-verdict">
          {valid ? '✅ Correcto: ' : '❌ No es correcto: '}
          <b>{d.okCount} de {d.total}</b> {what} han salido
        </div>
        {type === 'linea' && lineaWinner && (
          <div className="claim-already">
            ⚠️ La línea ya la cantó <b>{lineaWinner.playerName}</b>. Ahora se juega a bingo.
          </div>
        )}
      </div>

      <ClaimCard game={game} detail={d} type={type} />

      {!valid && (
        <div className="claim-missing">
          <b>Faltan por salir ({d.missing.length}):</b>
          <div className="missing-list">
            {d.missing.map((m, i) => (
              <span key={i} className="miss">{m}</span>
            ))}
          </div>
        </div>
      )}
      <p className="claim-legend small">
        <span className="lg-item"><span className="lg ok" /> ha salido</span>
        <span className="lg-item"><span className="lg bad" /> no ha salido</span>
        {type === 'linea' && <span className="lg-item">▢ la línea que más se acerca</span>}
      </p>

      <div className="row">
        <button className="btn primary" onClick={() => resolve(true)}>
          {valid ? 'Dar premio' : 'Dar premio igualmente'}
        </button>
        <button className="btn ghost" onClick={() => resolve(false)}>Rechazar</button>
      </div>
    </div>
  )
}

/** Cartón del jugador con cada casilla en verde (ha salido) o rojo (no ha salido) */
function ClaimCard({ game, detail, type }: { game: Game; detail: ClaimDetail; type: ClaimType }) {
  const cols = detail.rows[0]?.length ?? 1
  return (
    <div className={`claim-card ${game.mode}`} style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
      {detail.rows.map((row, r) =>
        row.map((c, i) => (
          <div
            key={`${r}-${i}`}
            className={[
              'cc',
              c.empty ? 'empty' : c.ok ? 'ok' : 'bad',
              type === 'linea' && r === detail.bestRow ? 'best' : '',
              type === 'linea' && r !== detail.bestRow ? 'dim' : '',
            ].join(' ')}
          >
            {!c.empty && (
              <>
                <span className="mark">{c.ok ? '✔' : '✘'}</span>
                <span className="lbl">{c.label}</span>
              </>
            )}
          </div>
        )),
      )}
    </div>
  )
}

// ------------------------------------------------------------ Bingo clásico

function ClassicHost({ game, paused }: { game: Game; paused: boolean }) {
  const drawn = game.drawn ?? []
  const auto = game.autoSeconds ?? 0
  const playing = game.status === 'playing'
  const left = CLASSIC_MAX - drawn.length
  const [busy, setBusy] = useState(false)

  const draw = async () => {
    if (busy || left <= 0) return
    setBusy(true)
    const rest = Array.from({ length: CLASSIC_MAX }, (_, i) => i + 1).filter((n) => !drawn.includes(n))
    await backend.updateGame(game.code, { drawn: [...drawn, rest[randInt(rest.length)]] })
    // deja tiempo a que termine la animación antes de la siguiente
    setTimeout(() => setBusy(false), 1500)
  }

  // modo automático: saca una bola cada X segundos; se para con el botón de pausa o si alguien canta
  const userPaused = !!game.autoPaused
  const running = auto > 0 && playing && !paused && !userPaused && left > 0
  const drawRef = useRef(draw)
  drawRef.current = draw
  useEffect(() => {
    if (!running) return
    const t = setInterval(() => void drawRef.current(), auto * 1000)
    return () => clearInterval(t)
  }, [running, auto, left])

  const setPaused = (p: boolean, reason: 'host' | 'hidden' = 'host') =>
    backend.updateGame(game.code, { autoPaused: p, autoPausedReason: p ? reason : null })

  // Si el organizador cambia de app o de pestaña, el móvil congela esta pantalla y no saldrían bolas:
  // mejor pausar a la vista de todos que dejar la partida parada sin que nadie sepa por qué.
  useEffect(() => {
    if (!running) return
    const onHide = () => {
      if (document.visibilityState === 'hidden') void setPaused(true, 'hidden')
    }
    document.addEventListener('visibilitychange', onHide)
    return () => document.removeEventListener('visibilitychange', onHide)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running])

  return (
    <section className="card stack">
      <h2>Bombo</h2>
      <LastBalls drawn={drawn} count={8} />
      {auto > 0 && playing && left > 0 ? (
        <>
          {userPaused ? (
            <button className="btn primary huge" onClick={() => setPaused(false)}>
              ▶ Reanudar
            </button>
          ) : (
            <button className="btn pause huge" onClick={() => setPaused(true)}>
              ⏸ Pausa
            </button>
          )}
          {running ? (
            <div className="auto-bar" title={`Siguiente bola en ${auto} s`}>
              {/* la barra se vacía hasta la siguiente bola */}
              <div key={drawn.length} style={{ animationDuration: `${auto}s` }} />
            </div>
          ) : (
            <p className="note center">
              {!userPaused
                ? '⏸ En pausa mientras compruebas a quien canta.'
                : game.autoPausedReason === 'hidden'
                  ? '⏸ Se ha pausado porque saliste de esta pantalla. Pulsa Reanudar para seguir.'
                  : '⏸ En pausa: no saldrán bolas hasta que pulses Reanudar.'}
            </p>
          )}
          <button className="btn ghost" disabled={busy} onClick={draw}>
            🎱 Sacar una bola ahora
          </button>
        </>
      ) : (
        <button className="btn primary huge" disabled={!playing || busy || left <= 0} onClick={draw}>
          {left <= 0 ? 'No quedan bolas' : '🎱 Sacar bola'}
        </button>
      )}
      {!playing && <p className="muted small center">Empieza la partida para sacar bolas.</p>}
      <div className="field">
        <span>Sacar bolas automáticamente</span>
        <div className="seg">
          {[0, 5, 8, 12, 20].map((s) => (
            <button
              key={s}
              className={auto === s ? 'on' : ''}
              onClick={() => backend.updateGame(game.code, { autoSeconds: s, autoPaused: false, autoPausedReason: null })}
            >
              {s === 0 ? 'Manual' : `${s} s`}
            </button>
          ))}
        </div>
        {auto > 0 && (
          <small className="muted">
            Deja esta pantalla abierta mientras salen las bolas. Si cambias de app o de pestaña, se pausa sola.
            {auto < 8 && ' Con las frases graciosas, mejor 8 s o más para que dé tiempo a oírlas.'}
          </small>
        )}
      </div>
      <ClassicBoard drawn={drawn} />
      <div className="row between">
        <span className="muted small">{drawn.length} bolas · quedan {left}</span>
        <button
          className="btn link"
          disabled={!drawn.length}
          onClick={() => confirm(`¿Deshacer la bola ${drawn[drawn.length - 1]}?`) && backend.updateGame(game.code, { drawn: drawn.slice(0, -1) })}
        >
          Deshacer última
        </button>
      </div>
      <BallReveal drawn={drawn} />
    </section>
  )
}

// ------------------------------------------------------------ Bingo musical

function MusicHost({ game }: { game: Game }) {
  const songs = game.songs ?? []
  const played = game.played ?? []
  const playedSet = new Set(played)
  const [filter, setFilter] = useState('')
  const [follow, setFollow] = useState(() => spotifyLoggedIn() && localStorage.getItem('mb:follow') !== '0')
  const [now, setNow] = useState<NowPlaying | null>(null)
  const [spErr, setSpErr] = useState<string | null>(null)

  const byKey = useMemo(() => {
    const m = new Map<string, string>()
    for (const s of songs) {
      if (s.spotifyId) m.set('id:' + s.spotifyId, s.id)
      m.set('t:' + songKey(s.title), s.id)
    }
    return m
  }, [songs])
  const match = (np: NowPlaying) => byKey.get('id:' + np.id) ?? byKey.get('t:' + songKey(np.title))

  const setPlayed = (id: string, on: boolean) =>
    backend.updateGame(game.code, { played: on ? [...played.filter((x) => x !== id), id] : played.filter((x) => x !== id) })

  // Seguir Spotify: mira cada 5 s qué suena en la cuenta del organizador y lo apunta como sonada
  const playedRef = useRef(played)
  playedRef.current = played
  useEffect(() => {
    localStorage.setItem('mb:follow', follow ? '1' : '0')
    if (!follow || game.status !== 'playing') return
    let stop = false
    const tick = async () => {
      try {
        const np = await nowPlaying()
        if (stop) return
        setNow(np)
        setSpErr(null)
        const id = np && np.isPlaying ? match(np) : undefined
        if (id && !playedRef.current.includes(id))
          await backend.updateGame(game.code, { played: [...playedRef.current, id] })
      } catch (e: any) {
        setSpErr(e?.message ?? String(e))
      }
    }
    void tick()
    const t = setInterval(tick, 5000)
    return () => {
      stop = true
      clearInterval(t)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [follow, game.status, game.code, byKey])

  const shown = songs.filter((s) => (s.title + ' ' + s.artist).toLowerCase().includes(filter.toLowerCase()))
  const nowId = now ? match(now) : undefined

  return (
    <section className="card stack">
      <h2>Canciones ({played.length} de {songs.length} han sonado)</h2>
      <SourceList sources={game.sources ?? []} songs={songs} />
      <p className="muted small">
        Pon la playlist en Spotify (mejor en aleatorio) y marca aquí cada canción cuando suene. Así la web puede
        comprobar si una línea o un bingo es correcto.
      </p>

      <div className="spotify-follow">
        {spotifyLoggedIn() ? (
          <label className="check">
            <input type="checkbox" checked={follow} onChange={(e) => setFollow(e.target.checked)} />
            Apuntar automáticamente lo que suena en mi Spotify
          </label>
        ) : (
          spotifyEnabled() &&
          <button className="btn spotify" onClick={() => void spotifyLogin()}>
            Conectar Spotify para apuntar las canciones solas
          </button>
        )}
        {follow && now && (
          <div className="now">
            {now.isPlaying ? '▶' : '⏸'} <b>{now.title}</b> · {now.artist}
            {!nowId && <span className="warn small"> (no está en la lista del bingo)</span>}
          </div>
        )}
        {follow && spErr && <div className="warn small">{spErr}</div>}
      </div>

      {played.length > 0 && (
        <div className="stack small-gap">
          <h3>Última que ha sonado</h3>
          {(() => {
            const s = songs.find((x) => x.id === played[played.length - 1])
            return s ? <div className="last-song">🎶 <b>{s.title}</b> · {s.artist}</div> : null
          })()}
        </div>
      )}

      <input placeholder="Buscar canción…" value={filter} onChange={(e) => setFilter(e.target.value)} />
      <ul className="song-list host-list">
        {shown.map((s) => {
          const on = playedSet.has(s.id)
          return (
            <li key={s.id} className={`${on ? 'played' : ''} ${s.id === nowId ? 'now-playing' : ''}`}>
              <button className="song-toggle" onClick={() => setPlayed(s.id, !on)}>
                <span className="box">{on ? '✔' : ''}</span>
                <span>
                  <span className="title">{s.title}</span>
                  <span className="muted small"> · {s.artist}</span>
                </span>
                {on && <span className="tag">#{played.indexOf(s.id) + 1}</span>}
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
