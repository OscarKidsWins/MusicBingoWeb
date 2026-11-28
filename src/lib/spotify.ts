/**
 * Spotify (solo para el administrador): inicio de sesión con PKCE, sin servidor.
 * En el panel de Spotify Developer hay que añadir como "Redirect URI" la dirección
 * exacta de la web (ver README): p. ej. http://127.0.0.1:5173/ y https://TU_USUARIO.github.io/MusicBingoWeb/
 */
import type { Song } from './types'
import { spotifySong } from './importers'

const CLIENT_ID = (import.meta.env.VITE_SPOTIFY_CLIENT_ID as string | undefined) || undefined
const PLAYLIST_PROXY = (import.meta.env.VITE_PLAYLIST_PROXY_URL as string | undefined) || undefined

// ------------------------------------------------------------ Importar pegando un enlace (sin cuenta)

export const linkImportEnabled = () => !!PLAYLIST_PROXY

/** Acepta enlaces open.spotify.com/playlist/ID o /album/ID, URIs spotify:playlist:ID o el ID solo */
export function spotifyLinkFrom(input: string): { type: 'playlist' | 'album'; id: string } | null {
  const s = input.trim()
  const m = s.match(/(playlist|album)[/:]([A-Za-z0-9]{10,40})/)
  if (m) return { type: m[1] as 'playlist' | 'album', id: m[2] }
  return /^[A-Za-z0-9]{10,40}$/.test(s) ? { type: 'playlist', id: s } : null
}

/** Lee la lista mediante nuestro Cloudflare Worker (máximo 100 canciones por lista) */
export async function importFromLink(input: string): Promise<{ name: string; songs: Song[] }> {
  const link = spotifyLinkFrom(input)
  if (!link) throw new Error('Eso no parece un enlace de una playlist o álbum de Spotify')
  if (!PLAYLIST_PROXY) throw new Error('Falta configurar VITE_PLAYLIST_PROXY_URL')
  const r = await fetch(`${PLAYLIST_PROXY}?id=${link.id}&type=${link.type}`)
  const j = await r.json().catch(() => ({ error: 'Respuesta no válida' }))
  if (!r.ok) throw new Error(j.error ?? `Error ${r.status}`)
  const songs = (j.tracks as { id: string; title: string; artist: string }[])
    .map((t) => spotifySong(t.title, t.artist, t.id))
    .filter((s): s is Song => !!s)
  return { name: j.name ?? '', songs }
}

// ------------------------------------------------------------ Con cuenta (requiere app de Spotify con Web API = Premium)
const SCOPES = [
  'playlist-read-private',
  'playlist-read-collaborative',
  'user-library-read',
  'user-read-currently-playing',
  'user-read-playback-state',
].join(' ')
const API = 'https://api.spotify.com/v1'
const TOKEN_KEY = 'mb:spotify:token'
const VERIFIER_KEY = 'mb:spotify:verifier'
const RETURN_KEY = 'mb:spotify:return'

interface Token {
  access_token: string
  refresh_token?: string
  expires_at: number
}

export const spotifyEnabled = () => !!CLIENT_ID
export const redirectUri = () => window.location.origin + window.location.pathname

function b64url(bytes: ArrayBuffer | Uint8Array) {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
  return btoa(String.fromCharCode(...arr)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export async function spotifyLogin() {
  if (!CLIENT_ID) throw new Error('Falta VITE_SPOTIFY_CLIENT_ID')
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(48)))
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)))
  localStorage.setItem(VERIFIER_KEY, verifier)
  localStorage.setItem(RETURN_KEY, window.location.hash || '#/')
  const p = new URLSearchParams({
    client_id: CLIENT_ID,
    response_type: 'code',
    redirect_uri: redirectUri(),
    scope: SCOPES,
    code_challenge_method: 'S256',
    code_challenge: challenge,
  })
  window.location.href = 'https://accounts.spotify.com/authorize?' + p.toString()
}

async function tokenRequest(body: Record<string, string>) {
  const r = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: CLIENT_ID ?? '', ...body }),
  })
  if (!r.ok) throw new Error('Spotify no ha aceptado el inicio de sesión (' + r.status + ')')
  const j = await r.json()
  const prev = loadToken()
  const t: Token = {
    access_token: j.access_token,
    refresh_token: j.refresh_token ?? prev?.refresh_token,
    expires_at: Date.now() + (j.expires_in - 60) * 1000,
  }
  localStorage.setItem(TOKEN_KEY, JSON.stringify(t))
  return t
}

/** Llamar al arrancar la web: si venimos de Spotify con ?code=..., cambia el código por un token */
export async function handleSpotifyRedirect() {
  const params = new URLSearchParams(window.location.search)
  const code = params.get('code')
  const error = params.get('error')
  if (!code && !error) return
  const back = localStorage.getItem(RETURN_KEY) ?? '#/'
  try {
    if (code) {
      await tokenRequest({
        grant_type: 'authorization_code',
        code,
        redirect_uri: redirectUri(),
        code_verifier: localStorage.getItem(VERIFIER_KEY) ?? '',
      })
    }
  } catch (e) {
    console.error(e)
  } finally {
    localStorage.removeItem(VERIFIER_KEY)
    window.history.replaceState(null, '', redirectUri() + back)
  }
}

function loadToken(): Token | null {
  const v = localStorage.getItem(TOKEN_KEY)
  return v ? JSON.parse(v) : null
}

export const spotifyLoggedIn = () => !!loadToken()
export const spotifyLogout = () => localStorage.removeItem(TOKEN_KEY)

async function accessToken() {
  let t = loadToken()
  if (!t) throw new Error('No has iniciado sesión en Spotify')
  if (Date.now() > t.expires_at) {
    if (!t.refresh_token) throw new Error('La sesión de Spotify ha caducado')
    t = await tokenRequest({ grant_type: 'refresh_token', refresh_token: t.refresh_token })
  }
  return t.access_token
}

async function api<T>(path: string): Promise<T | null> {
  const r = await fetch(path.startsWith('http') ? path : API + path, {
    headers: { Authorization: 'Bearer ' + (await accessToken()) },
  })
  if (r.status === 204) return null
  if (r.status === 401) {
    spotifyLogout()
    throw new Error('La sesión de Spotify ha caducado, vuelve a conectar')
  }
  if (!r.ok) {
    const msg =
      r.status === 403
        ? 'Spotify no permite leer esta lista (las listas oficiales de Spotify están bloqueadas para apps; cópiala a una lista tuya)'
        : r.status === 404
          ? 'No se encuentra la lista en Spotify'
          : 'Error de Spotify (' + r.status + ')'
    throw Object.assign(new Error(msg), { status: r.status })
  }
  return r.json()
}

export interface PlaylistInfo {
  id: string
  name: string
  total: number
  image?: string
}

interface Page<T> {
  items: T[]
  next: string | null
}

export async function myPlaylists(): Promise<PlaylistInfo[]> {
  const out: PlaylistInfo[] = []
  let url: string | null = '/me/playlists?limit=50'
  while (url) {
    const page: Page<any> | null = await api<Page<any>>(url)
    if (!page) break
    for (const p of page.items) {
      if (!p) continue
      out.push({
        id: p.id,
        name: p.name,
        total: p.items?.total ?? p.tracks?.total ?? 0,
        image: p.images?.[0]?.url,
      })
    }
    url = page.next
  }
  return out
}

/** Acepta un enlace (open.spotify.com/playlist/ID), una URI (spotify:playlist:ID) o el ID */
export function playlistIdFrom(input: string): string | null {
  const s = input.trim()
  const m = s.match(/playlist[/:]([A-Za-z0-9]{10,})/)
  if (m) return m[1]
  return /^[A-Za-z0-9]{10,}$/.test(s) ? s : null
}

function toSongs(items: any[]): Song[] {
  const out: Song[] = []
  for (const it of items) {
    // la API nueva devuelve "item"; la antigua, "track"
    const t = it?.item ?? it?.track
    if (!t || t.type === 'episode' || !t.name) continue
    const s = spotifySong(t.name, (t.artists ?? []).map((a: any) => a.name).join(', '), t.id)
    if (s) out.push(s)
  }
  return out
}

async function allPages(first: string): Promise<Song[]> {
  const songs: Song[] = []
  let url: string | null = first
  while (url) {
    const page: Page<any> | null = await api<Page<any>>(url)
    if (!page) break
    songs.push(...toSongs(page.items))
    url = page.next
  }
  return songs
}

export async function playlistName(id: string): Promise<string> {
  const j = await api<{ name?: string }>(`/playlists/${id}?fields=name`)
  return j?.name ?? ''
}

export async function playlistSongs(id: string): Promise<Song[]> {
  try {
    return await allPages(`/playlists/${id}/items?limit=50`)
  } catch (e: any) {
    if (e?.status === 404) return allPages(`/playlists/${id}/tracks?limit=50`)
    throw e
  }
}

export const likedSongs = () => allPages('/me/tracks?limit=50')

export interface NowPlaying {
  id: string
  title: string
  artist: string
  isPlaying: boolean
}

export async function nowPlaying(): Promise<NowPlaying | null> {
  const j = await api<any>('/me/player/currently-playing')
  const t = j?.item
  if (!t || t.type !== 'track') return null
  return {
    id: t.id,
    title: t.name,
    artist: (t.artists ?? []).map((a: any) => a.name).join(', '),
    isPlaying: !!j.is_playing,
  }
}
