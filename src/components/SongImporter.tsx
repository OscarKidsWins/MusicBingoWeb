import { useEffect, useState } from 'react'
import { dedupe, parseFile, parseTxt } from '../lib/importers'
import {
  importFromLink,
  likedSongs,
  linkImportEnabled,
  myPlaylists,
  playlistSongs,
  spotifyEnabled,
  spotifyLinkFrom,
  spotifyLoggedIn,
  spotifyLogin,
  spotifyLogout,
  type PlaylistInfo,
} from '../lib/spotify'
import type { Song } from '../lib/types'

type Tab = 'file' | 'spotify' | 'text'

interface Props {
  songs: Song[]
  onChange: (songs: Song[]) => void
}

export default function SongImporter({ songs, onChange }: Props) {
  const [tab, setTab] = useState<Tab>(linkImportEnabled() ? 'spotify' : 'file')
  const [artistFirst, setArtistFirst] = useState(false)
  const [text, setText] = useState('')
  const [msg, setMsg] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [link, setLink] = useState('')
  const [lists, setLists] = useState<PlaylistInfo[] | null>(null)
  const [filter, setFilter] = useState('')

  const add = (incoming: Song[], source: string) => {
    const merged = dedupe([...songs, ...incoming])
    onChange(merged)
    setMsg(`${source}: ${merged.length - songs.length} canciones añadidas (total ${merged.length}).`)
  }

  const onFiles = async (files: FileList | null) => {
    if (!files) return
    const all: Song[] = []
    for (const f of Array.from(files)) all.push(...parseFile(f.name, await f.text(), artistFirst))
    add(all, files.length === 1 ? files[0].name : `${files.length} archivos`)
  }

  const run = async (fn: () => Promise<void>) => {
    setBusy(true)
    setMsg(null)
    try {
      await fn()
    } catch (e: any) {
      setMsg('⚠️ ' + (e?.message ?? e))
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    if (tab === 'spotify' && spotifyLoggedIn() && lists === null)
      void run(async () => setLists(await myPlaylists()))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab])

  const shown = songs.filter((s) =>
    (s.title + ' ' + s.artist).toLowerCase().includes(filter.toLowerCase()),
  )

  return (
    <div className="stack">
      <div className="tabs">
        <button type="button" className={tab === 'file' ? 'on' : ''} onClick={() => setTab('file')}>
          📄 CSV / TXT
        </button>
        <button type="button" className={tab === 'spotify' ? 'on' : ''} onClick={() => setTab('spotify')}>
          🟢 Spotify
        </button>
        <button type="button" className={tab === 'text' ? 'on' : ''} onClick={() => setTab('text')}>
          ✍️ Escribir
        </button>
      </div>

      {tab === 'file' && (
        <div className="stack">
          <label className="drop">
            <input type="file" accept=".csv,.txt,text/plain,text/csv" multiple onChange={(e) => onFiles(e.target.files)} />
            <strong>Toca para elegir archivos</strong>
            <span className="muted small">
              CSV con columnas de título y artista (vale el de Exportify, Excel o Google Sheets) o TXT con una
              canción por línea: <code>Título - Artista</code> o <code>Título, Artista</code>
            </span>
          </label>
          <label className="check">
            <input type="checkbox" checked={artistFirst} onChange={(e) => setArtistFirst(e.target.checked)} />
            En el TXT el artista va primero (<code>Artista - Título</code>)
          </label>
        </div>
      )}

      {tab === 'text' && (
        <div className="stack">
          <textarea
            rows={6}
            placeholder={'Bohemian Rhapsody - Queen\nDespacito - Luis Fonsi\n...'}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <button
            type="button"
            className="btn secondary"
            disabled={!text.trim()}
            onClick={() => {
              add(parseTxt(text, artistFirst), 'Texto')
              setText('')
            }}
          >
            Añadir canciones
          </button>
        </div>
      )}

      {tab === 'spotify' && (
        <div className="stack">
          {linkImportEnabled() || spotifyLoggedIn() ? (
            <form
              className="stack small-gap"
              onSubmit={(e) => {
                e.preventDefault()
                if (!spotifyLinkFrom(link)) return
                void run(async () => {
                  // con sesión iniciada se usa la API oficial (sin límite); si no, el enlace público
                  if (spotifyLoggedIn() && spotifyLinkFrom(link)!.type === 'playlist') {
                    add(await playlistSongs(spotifyLinkFrom(link)!.id), 'Playlist')
                  } else {
                    const r = await importFromLink(link)
                    add(r.songs, r.name || 'Playlist')
                  }
                  setLink('')
                })
              }}
            >
              <span className="muted small">
                En Spotify: <b>⋯ → Compartir → Copiar enlace</b> de la playlist o del álbum, y pégalo aquí.
              </span>
              <div className="row">
                <input
                  placeholder="https://open.spotify.com/playlist/…"
                  value={link}
                  onChange={(e) => setLink(e.target.value)}
                  inputMode="url"
                />
                <button className="btn spotify" disabled={busy || !spotifyLinkFrom(link)}>
                  Importar
                </button>
              </div>
              {!spotifyLoggedIn() && (
                <span className="muted small">
                  Se cargan como máximo las 100 primeras canciones de cada lista. Puedes pegar varias.
                </span>
              )}
            </form>
          ) : (
            <p className="muted">La importación desde Spotify no está configurada.</p>
          )}
        </div>
      )}

      {tab === 'spotify' &&
        spotifyEnabled() &&
        (!spotifyLoggedIn() ? (
          <button type="button" className="btn link" onClick={() => void spotifyLogin()}>
            Conectar mi cuenta de Spotify (ver mis playlists)
          </button>
        ) : (
          <div className="stack">
            <button type="button" className="btn ghost" disabled={busy} onClick={() => run(async () => add(await likedSongs(), 'Me gusta'))}>
              💚 Importar mis "Me gusta"
            </button>
            {lists && (
              <div className="playlist-grid">
                {lists.map((p) => (
                  <button
                    type="button"
                    key={p.id}
                    className="playlist"
                    disabled={busy}
                    onClick={() => run(async () => add(await playlistSongs(p.id), p.name))}
                  >
                    {p.image ? <img src={p.image} alt="" /> : <div className="ph">🎵</div>}
                    <span>{p.name}</span>
                    <small className="muted">{p.total} canciones</small>
                  </button>
                ))}
              </div>
            )}
            <button
              type="button"
              className="btn link"
              onClick={() => {
                spotifyLogout()
                setLists(null)
                setTab('file')
              }}
            >
              Desconectar Spotify
            </button>
          </div>
        ))}

      {busy && <p className="muted">Cargando…</p>}
      {msg && <p className="note">{msg}</p>}

      <div className="song-list-head">
        <strong>{songs.length} canciones</strong>
        {songs.length > 0 && (
          <button type="button" className="btn link" onClick={() => confirm('¿Vaciar la lista?') && onChange([])}>
            Vaciar
          </button>
        )}
      </div>
      {songs.length > 8 && <input placeholder="Buscar en la lista…" value={filter} onChange={(e) => setFilter(e.target.value)} />}
      <ul className="song-list">
        {shown.map((s) => (
          <li key={s.id}>
            <div>
              <div className="title">{s.title}</div>
              <div className="muted small">{s.artist}</div>
            </div>
            <button type="button" className="x" aria-label="Quitar" onClick={() => onChange(songs.filter((x) => x.id !== s.id))}>
              ✕
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
