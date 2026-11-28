import Papa from 'papaparse'
import type { Song } from './types'
import { uid } from './bingo'

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s*[([].*?[)\]]\s*/g, ' ') // quita "(Remastered 2011)", "[Live]"...
    .replace(/\s+-\s+.*(remaster|version|edit|mix|live).*$/i, '')
    .replace(/[^a-z0-9 ]/g, '')
    .replace(/\s+/g, ' ')
    .trim()

/** Clave para comparar canciones aunque estén escritas un poco distinto */
export const songKey = (title: string) => norm(title)

function makeSong(title: string, artist: string, spotifyId?: string): Song | null {
  title = title.trim()
  artist = artist.trim()
  if (!title) return null
  return { id: uid(), title, artist, ...(spotifyId ? { spotifyId } : {}) }
}

/** Quita duplicados (mismo título y artista) */
export function dedupe(songs: Song[]): Song[] {
  const seen = new Set<string>()
  return songs.filter((s) => {
    const k = norm(s.title) + '|' + norm(s.artist)
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
}

/**
 * TXT: una canción por línea. Separadores aceptados (el primero que aparezca):
 *   "Título - Artista", "Título;Artista", "Título<TAB>Artista", "Título, Artista"
 * Con artistFirst = true se interpreta "Artista - Título".
 */
export function parseTxt(text: string, artistFirst = false): Song[] {
  const out: Song[] = []
  for (let line of text.split(/\r?\n/)) {
    line = line.replace(/^\s*\d+[.)-]?\s+/, '').trim() // quita numeración "1. "
    if (!line || line.startsWith('#')) continue
    const m = line.match(/\s[-–—]\s|\t|;|,/)
    let a = line
    let b = ''
    if (m && m.index !== undefined) {
      a = line.slice(0, m.index)
      b = line.slice(m.index + m[0].length)
    }
    const s = artistFirst && b ? makeSong(b, a) : makeSong(a, b)
    if (s) out.push(s)
  }
  return out
}

const TITLE_COLS = ['track name', 'title', 'titulo', 'título', 'cancion', 'canción', 'song', 'name', 'nombre', 'track']
const ARTIST_COLS = ['artist name(s)', 'artist name', 'artist', 'artists', 'artista', 'artistas', 'autor', 'interprete', 'intérprete']
const ID_COLS = ['track uri', 'spotify uri', 'uri', 'spotify id', 'track id']

/** CSV con cabecera (por ejemplo exportado de Exportify, Excel o Google Sheets).
 *  Si no reconoce la cabecera, usa la 1ª columna como título y la 2ª como artista. */
export function parseCsv(text: string): Song[] {
  const res = Papa.parse<string[]>(text.trim(), { skipEmptyLines: true })
  const rows = res.data
  if (!rows.length) return []
  const header = rows[0].map((h) => h.trim().toLowerCase())
  const find = (names: string[]) => header.findIndex((h) => names.includes(h))
  let ti = find(TITLE_COLS)
  let ai = find(ARTIST_COLS)
  const ii = find(ID_COLS)
  let body = rows.slice(1)
  if (ti < 0) {
    // sin cabecera reconocible
    ti = 0
    ai = rows[0].length > 1 ? 1 : -1
    body = rows
  }
  const out: Song[] = []
  for (const r of body) {
    const rawId = ii >= 0 ? (r[ii] ?? '') : ''
    const spotifyId = rawId.startsWith('spotify:track:') ? rawId.split(':')[2] : rawId || undefined
    // Exportify separa varios artistas con ";" o ","
    const artist = ai >= 0 ? (r[ai] ?? '').split(/;/).join(', ') : ''
    const s = makeSong(r[ti] ?? '', artist, ii >= 0 ? spotifyId : undefined)
    if (s) out.push(s)
  }
  return out
}

export function parseFile(name: string, text: string, artistFirst = false): Song[] {
  return name.toLowerCase().endsWith('.csv') ? parseCsv(text) : parseTxt(text, artistFirst)
}

/** Títulos más cortos para que quepan en el cartón: sin "(feat. …)", "- Remastered 2011", etc. */
export function shortTitle(title: string) {
  const t = title
    .replace(/\s*[([](feat\.?|ft\.?|with|con)\s[^)\]]*[)\]]/gi, '')
    .replace(/\s+-\s+.*(remaster|version|versión|edit|mix|live|directo|acústic|acoustic|mono|stereo).*$/i, '')
    .trim()
  return t || title
}

export function spotifySong(title: string, artists: string, id: string): Song | null {
  // como mucho 2 artistas, para que se lea bien en la casilla
  const a = artists.split(/,\s*/).filter(Boolean)
  const artist = a.length > 2 ? `${a.slice(0, 2).join(', ')}…` : a.join(', ')
  return makeSong(shortTitle(title), artist, id)
}
