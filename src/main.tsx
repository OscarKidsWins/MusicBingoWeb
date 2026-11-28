import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { handleSpotifyRedirect } from './lib/spotify.ts'

// Si volvemos del inicio de sesión de Spotify, primero guardamos el token
handleSpotifyRedirect().finally(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
})
