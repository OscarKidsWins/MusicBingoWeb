export type GameMode = 'music' | 'classic'
export type GameStatus = 'lobby' | 'playing' | 'finished'
export type ClaimType = 'linea' | 'bingo'

export interface Song {
  id: string
  title: string
  artist: string
  /** id de la pista en Spotify, si viene de Spotify (sirve para detectar la canción que suena) */
  spotifyId?: string
  /** id de la lista importada de la que viene (SongSource.id) */
  source?: string
}

/** Una lista importada: playlist o álbum de Spotify, archivo o texto escrito */
export interface SongSource {
  id: string
  name: string
  kind: 'spotify' | 'file' | 'text'
  /** enlace para abrirla en Spotify */
  url?: string
}

export interface Announcement {
  type: ClaimType
  playerId: string
  playerName: string
  at: number
}

export interface Game {
  code: string
  mode: GameMode
  title: string
  hostId: string
  status: GameStatus
  createdAt: number
  // --- Bingo musical ---
  songs?: Song[]
  /** listas de las que se han importado las canciones */
  sources?: SongSource[]
  gridSize?: number
  /** ids de canciones que ya han sonado, en orden */
  played?: string[]
  // --- Bingo clásico (90 bolas) ---
  drawn?: number[]
  /** segundos entre bolas en modo automático (0 = manual) */
  autoSeconds?: number
  /** el organizador ha pausado las bolas automáticas */
  autoPaused?: boolean
  /** 'host' = pulsó Pausa; 'hidden' = salió de la pantalla del organizador */
  autoPausedReason?: 'host' | 'hidden' | null
  announcements?: Announcement[]
}

/** Cartón musical: lista de ids de canciones (gridSize x gridSize, por filas).
 *  Cartón clásico: 3 filas x 9 columnas, 0 = casilla vacía. */
export type Card = string[] | number[]

export interface Claim {
  type: ClaimType
  at: number
}

export interface Player {
  id: string
  name: string
  joinedAt: number
  /** última vez que su móvil dio señales (cada ~30 s mientras tiene la web abierta) */
  lastSeen?: number
  card: Card
  claim?: Claim | null
  /** último canto rechazado por el organizador, con lo que faltaba (se muestra al jugador) */
  rejected?: { type: ClaimType; missing: string[]; at: number } | null
}
