import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { hostedGames } from '../lib/hooks'
import { unlockAudio } from '../lib/sound'

export default function Home() {
  const nav = useNavigate()
  const [code, setCode] = useState('')
  const hosted = hostedGames()

  const join = (e: React.FormEvent) => {
    e.preventDefault()
    const c = code.trim().toUpperCase()
    if (c.length < 4) return
    unlockAudio()
    nav(`/jugar/${c}`)
  }

  return (
    <main className="page narrow">
      <header className="hero">
        <div className="logo">🎵🎱</div>
        <h1>Bingo Party</h1>
        <p className="muted">Bingo musical y bingo clásico desde el móvil</p>
      </header>

      <form className="card stack" onSubmit={join}>
        <h2>Unirme a una partida</h2>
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
          Entrar
        </button>
      </form>

      <div className="card stack">
        <h2>Organizar una partida</h2>
        <p className="muted">Crea un bingo musical con tu playlist o un bingo clásico de 90 bolas.</p>
        <Link className="btn secondary big" to="/crear">
          Crear partida
        </Link>
        {hosted.length > 0 && (
          <div className="stack small-gap">
            <h3>Mis partidas</h3>
            {hosted.map((h) => (
              <Link key={h.code} className="row-link" to={`/host/${h.code}`}>
                <span>{h.mode === 'music' ? '🎵' : '🎱'} {h.title}</span>
                <span className="tag">{h.code}</span>
              </Link>
            ))}
          </div>
        )}
      </div>
    </main>
  )
}
