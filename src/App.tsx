import { HashRouter, Route, Routes } from 'react-router-dom'
import Home from './pages/Home'
import Create from './pages/Create'
import Host from './pages/Host'
import Play from './pages/Play'
import { backend } from './lib/backend'

// HashRouter (#/ruta) para que funcione en GitHub Pages sin configurar el servidor
export default function App() {
  return (
    <HashRouter>
      {backend.kind === 'local' && (
        <div className="local-banner">
          Modo local de prueba: la partida solo se comparte entre pestañas de este navegador.
        </div>
      )}
      <div className="bunting" aria-hidden="true" />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/crear" element={<Create />} />
        <Route path="/host/:code" element={<Host />} />
        <Route path="/jugar/:code" element={<Play />} />
        <Route path="*" element={<Home />} />
      </Routes>
    </HashRouter>
  )
}
