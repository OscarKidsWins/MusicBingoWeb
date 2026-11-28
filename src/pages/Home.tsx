import { Link } from 'react-router-dom'
import { Ball } from '../components/Bingo'
import { JoinBox } from '../components/JoinBox'
import { hostedGames } from '../lib/hooks'

export default function Home() {
  const hosted = hostedGames()

  return (
    <main className="page narrow">
      <header className="hero">
        <div className="hero-balls" aria-hidden="true">
          <span className="hero-note">♪</span>
          <Ball n={7} size="sm" />
          <Ball n={23} size="md" />
          <Ball n={45} size="sm" />
          <span className="hero-note pink">♫</span>
        </div>
        <h1>Bingo Party</h1>
        <p className="muted">Bingo musical y bingo clásico, cada uno desde su móvil</p>
      </header>

      <div className="features">
        <div className="feature"><b>🎵</b>Con tu playlist</div>
        <div className="feature"><b>🎱</b>90 bolas con voz</div>
        <div className="feature"><b>📱</b>Sin instalar nada</div>
      </div>

      <JoinBox />

      <div className="card stack">
        <h2>Organizar una partida</h2>
        <p className="muted" style={{ margin: 0 }}>Crea un bingo musical con tu playlist o un bingo clásico de 90 bolas.</p>
        <Link className="btn secondary big" to="/crear">
          ✨ Crear partida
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

      <p className="footer">🎉 Bingo Party · ¡que empiece la fiesta!</p>
    </main>
  )
}
