import confetti from 'canvas-confetti'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { CLASSIC_COLS, CLASSIC_MAX, claimLabel } from '../lib/bingo'
import { playBallSound, playWinSound, speakNumber } from '../lib/sound'
import type { Announcement, Song } from '../lib/types'

// ------------------------------------------------------------ Bolas

const BALL_COLORS = ['#e53935', '#fb8c00', '#fdd835', '#43a047', '#00acc1', '#1e88e5', '#5e35b1', '#d81b60', '#6d4c41']
export const ballColor = (n: number) => BALL_COLORS[Math.min(8, Math.floor(n / 10))]

export function Ball({ n, size = 'md' }: { n: number; size?: 'sm' | 'md' | 'xl' }) {
  return (
    <div className={`ball ball-${size}`} style={{ '--ball': ballColor(n) } as React.CSSProperties}>
      <span>{n}</span>
    </div>
  )
}

/**
 * Cuando sale una bola nueva: animación a pantalla completa + sonido + voz.
 * La primera carga no anima (para no repetir bolas antiguas al entrar).
 */
export function BallReveal({ drawn }: { drawn: number[] }) {
  const seen = useRef<number | null>(null)
  const [show, setShow] = useState<{ n: number; k: number } | null>(null)

  useEffect(() => {
    if (seen.current === null) {
      seen.current = drawn.length
      return
    }
    if (drawn.length > seen.current) {
      const n = drawn[drawn.length - 1]
      setShow({ n, k: drawn.length })
      playBallSound()
      const t1 = setTimeout(() => speakNumber(n), 900)
      const t2 = setTimeout(() => setShow(null), 3200)
      seen.current = drawn.length
      return () => {
        clearTimeout(t1)
        clearTimeout(t2)
      }
    }
    seen.current = drawn.length
  }, [drawn])

  if (!show) return null
  return (
    <div className="reveal" key={show.k} onClick={() => setShow(null)}>
      <div className="bombo">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="mini" style={{ '--i': i, '--ball': BALL_COLORS[i] } as React.CSSProperties} />
        ))}
      </div>
      <div className="reveal-ball">
        <Ball n={show.n} size="xl" />
      </div>
      <div className="reveal-count">Bola nº {show.k}</div>
    </div>
  )
}

export function LastBalls({ drawn, count = 6 }: { drawn: number[]; count?: number }) {
  const last = drawn.slice(-count).reverse()
  if (!last.length) return <p className="muted center">Todavía no ha salido ninguna bola</p>
  return (
    <div className="last-balls">
      {last.map((n, i) => (
        <div key={n} className={i === 0 ? 'newest' : ''}>
          <Ball n={n} size={i === 0 ? 'md' : 'sm'} />
        </div>
      ))}
    </div>
  )
}

/** Tablero 1-90 con las bolas que han salido */
export function ClassicBoard({ drawn }: { drawn: number[] }) {
  const set = new Set(drawn)
  const last = drawn[drawn.length - 1]
  return (
    <div className="board">
      {Array.from({ length: CLASSIC_MAX }, (_, i) => i + 1).map((n) => (
        <div
          key={n}
          className={`cell ${set.has(n) ? 'on' : ''} ${n === last ? 'last' : ''}`}
          style={set.has(n) ? ({ '--ball': ballColor(n) } as React.CSSProperties) : undefined}
        >
          {n}
        </div>
      ))}
    </div>
  )
}

// ------------------------------------------------------------ Cartones

export function ClassicCardView({
  card,
  marks,
  drawn,
  onToggle,
  showHints,
}: {
  card: number[]
  marks: number[]
  drawn?: number[]
  onToggle?: (i: number) => void
  showHints?: boolean
}) {
  const ds = new Set(drawn ?? [])
  return (
    <div className="classic-card" style={{ gridTemplateColumns: `repeat(${CLASSIC_COLS}, 1fr)` }}>
      {card.map((n, i) =>
        n === 0 ? (
          <div key={i} className="cc-cell empty" />
        ) : (
          <button
            key={i}
            className={`cc-cell ${marks.includes(i) ? 'marked' : ''} ${showHints && ds.has(n) && !marks.includes(i) ? 'hint' : ''}`}
            onClick={() => onToggle?.(i)}
            disabled={!onToggle}
          >
            {n}
          </button>
        ),
      )}
    </div>
  )
}

export function MusicCardView({
  card,
  songs,
  gridSize,
  marks,
  onToggle,
}: {
  card: string[]
  songs: Map<string, Song>
  gridSize: number
  marks: number[]
  onToggle?: (i: number) => void
}) {
  const ref = useRef<HTMLDivElement>(null)

  // Letra lo más grande posible en cada casilla sin que se corte el título ni el artista.
  // Se recalcula al cambiar el tamaño (girar el móvil, pantalla completa…).
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const fitAll = () => el.querySelectorAll<HTMLElement>('.mc-cell').forEach(fitCell)
    fitAll()
    const ro = new ResizeObserver(fitAll)
    ro.observe(el)
    void document.fonts?.ready.then(fitAll) // la fuente de títulos llega un poco después
    return () => ro.disconnect()
  }, [card, songs, gridSize])

  return (
    <div ref={ref} className={`music-card g${gridSize}`} style={{ gridTemplateColumns: `repeat(${gridSize}, 1fr)` }}>
      {card.map((id, i) => {
        const s = songs.get(id)
        return (
          <button
            key={i}
            className={`mc-cell ${marks.includes(i) ? 'marked' : ''}`}
            onClick={() => onToggle?.(i)}
            disabled={!onToggle}
          >
            <span className="fit">
              <span className="t">{s?.title ?? '?'}</span>
              {s?.artist && <span className="a">{s.artist}</span>}
            </span>
          </button>
        )
      })}
    </div>
  )
}

/** Busca (por bisección) el tamaño de letra más grande con el que el texto cabe entero en la casilla */
function fitCell(cell: HTMLElement) {
  const box = cell.querySelector<HTMLElement>('.fit')
  if (!box) return
  const cs = getComputedStyle(cell)
  const w = cell.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)
  const h = cell.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)
  if (w <= 0 || h <= 0) return
  const fits = (px: number) => {
    box.style.fontSize = `${px}px`
    return box.scrollHeight <= h && box.scrollWidth <= w
  }
  const best = () => {
    let lo = 6
    let hi = Math.min(72, h) // nunca más alto que la casilla
    if (!fits(lo)) return lo
    while (hi - lo > 0.5) {
      const mid = (lo + hi) / 2
      if (fits(mid)) lo = mid
      else hi = mid
    }
    return Math.floor(lo * 2) / 2
  }
  // 1º sin partir palabras; si una palabra larga obliga a letra muy pequeña, probamos a partirla con guion
  box.classList.remove('breakable')
  let size = best()
  if (size < 13) {
    box.classList.add('breakable')
    const broken = best()
    // solo compensa si la letra crece bastante
    if (broken >= size * 1.3) size = broken
    else box.classList.remove('breakable')
  }
  box.style.fontSize = `${size}px`
}

// ------------------------------------------------------------ Anuncios de línea / bingo

export function AnnouncementOverlay({ list, myId }: { list: Announcement[]; myId?: string }) {
  const seen = useRef<number | null>(null)
  const [show, setShow] = useState<Announcement | null>(null)

  useEffect(() => {
    if (seen.current === null) {
      seen.current = list.length
      return
    }
    if (list.length > seen.current) {
      const a = list[list.length - 1]
      setShow(a)
      playWinSound()
      const mine = a.playerId === myId
      const burst = (o: confetti.Options) => confetti({ particleCount: mine ? 160 : 80, spread: 90, ...o })
      burst({ origin: { y: 0.6 } })
      if (a.type === 'bingo') {
        setTimeout(() => burst({ origin: { x: 0.1, y: 0.7 }, angle: 60 }), 300)
        setTimeout(() => burst({ origin: { x: 0.9, y: 0.7 }, angle: 120 }), 500)
      }
      const t = setTimeout(() => setShow(null), 5000)
      seen.current = list.length
      return () => clearTimeout(t)
    }
    seen.current = list.length
  }, [list, myId])

  if (!show) return null
  return (
    <div className="announce" onClick={() => setShow(null)}>
      <div className="announce-box">
        <div className="big">{claimLabel(show.type)}</div>
        <div>{show.playerId === myId ? '¡Has ganado tú! 🎉' : `para ${show.playerName}`}</div>
      </div>
    </div>
  )
}
