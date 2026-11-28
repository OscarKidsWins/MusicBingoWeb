import { useEffect, useState } from 'react'
import { dedupe, parseFile, parseTxt } from '../lib/importers'
import {
  importFromLink,
  likedSongs,
  linkImportEnabled,
  myPlaylists,
  playlistName,
  playlistSongs,
  spotifyEnabled,
  spotifyLinkFrom,
  spotifyLoggedIn,
  spotifyLogin,
  spotifyLogout,
  type PlaylistInfo,
} from '../lib/spotify'
import type { Song, SongSource } from '../lib/types'
import { uid } from '../lib/bingo'

type Tab = 'file' | 'spotify' | 'text'

interface Props {
  songs: Song[]
  sources: SongSource[]
  onChange: (songs: Song[], sources: SongSource[]) => void
}

export default function SongImporter({ songs, sources = [], onChange: setAll }: Props) {
  // cambiar solo las canciones; las listas que se quedan sin canciones desaparecen
  const onChange = (next: Song[]) => {
    const used = new Set(next.map((s) => s.source))
    setAll(next, sources.filter((src) => used.has(src.id)))
  }
  const [tab, setTab] = useState<Tab>(linkImportEnabled() ? 'spotify' : 'file')
  const [artistFirst, setArtistFirst] = useState(false)
  const [text, setText] = useState('')
  const [msg, setMsg] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [link, setLink] = useState('')
  const [lists, setLists] = useState<PlaylistInfo[] | null>(null)
  const [filter, setFilter] = useState('')

  /** Añade canciones recordando de qué lista vienen */
  const add = (incoming: Song[], src: Omit<SongSource, 'id'>, base = { songs, sources }) => {
    const source: SongSource = { ...src, id: uid() }
    const merged = dedupe([...base.songs, ...incoming.map((s) => ({ ...s, source: source.id }))])
    const added = merged.length - base.songs.length
    const nextSources = added > 0 ? [...base.sources, source] : base.sources
    setAll(merged, nextSources)
    setMsg(`${src.name}: ${added} canciones añadidas (total ${merged.length}).`)
    return { songs: merged, sources: nextSources }
  }

  const onFiles = async (files: FileList | null) => {
    if (!files) return
    let acc = { songs, sources }
    for (const f of Array.from(files))
      acc = add(parseFile(f.name, await f.text(), artistFirst), { name: f.name.replace(/\.(csv|txt)$/i, ''), kind: 'file' }, acc)
  }

  const removeSource = (id: string) => {
    const src = sources.find((s) => s.id === id)
    const n = songs.filter((s) => s.source === id).length
    if (!confirm(`¿Quitar "${src?.name}" y sus ${n} canciones?`)) return
    setAll(songs.filter((s) => s.source !== id), sources.filter((s) => s.id !== id))
    setMsg(null)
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
              add(parseTxt(text, artistFirst), {
                name: `Escritas a mano${sources.some((s) => s.kind === 'text') ? ` (${sources.filter((s) => s.kind === 'text').length + 1})` : ''}`,
                kind: 'text',
              })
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
                  const l = spotifyLinkFrom(link)!
                  const url = `https://open.spotify.com/${l.type}/${l.id}`
                  if (sources.some((s) => s.url === url)) {
                    setMsg('Esa lista ya está importada.')
                    return
                  }
                  // con sesión iniciada se usa la API oficial (sin límite de 100);
                  // si Spotify no deja leer esa lista con la API, se usa el enlace público
                  let viaApi = false
                  if (spotifyLoggedIn() && l.type === 'playlist') {
                    try {
                      const [name, list] = await Promise.all([playlistName(l.id), playlistSongs(l.id)])
                      add(list, { name: name || 'Playlist de Spotify', kind: 'spotify', url })
                      viaApi = true
                    } catch (e) {
                      console.warn('API de Spotify no disponible para esta lista, uso el enlace público', e)
                    }
                  }
                  if (!viaApi) {
                    const r = await importFromLink(link)
                    add(r.songs, { name: r.name || (l.type === 'album' ? 'Álbum de Spotify' : 'Playlist de Spotify'), kind: 'spotify', url })
                    // Spotify solo deja ver las 100 primeras: si llegan 100, probablemente la lista tiene más
                    if (r.songs.length >= 100)
                      setMsg(
                        `${r.name}: se han cargado las 100 primeras canciones (es el máximo que deja Spotify por enlace). ` +
                          'Si la lista tiene más, pásalas a otra playlist y pega también su enlace, o usa un CSV de exportify.net.',
                      )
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
            <button type="button" className="btn ghost" disabled={busy} onClick={() => run(async () => void add(await likedSongs(), { name: 'Mis Me gusta', kind: 'spotify' }))}>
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
                    onClick={() => run(async () => void add(await playlistSongs(p.id), { name: p.name, kind: 'spotify', url: `https://open.spotify.com/playlist/${p.id}` }))}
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

      <SourceList sources={sources} songs={songs} onRemove={removeSource} />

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

const SOURCE_ICON: Record<SongSource['kind'], string> = { spotify: '🟢', file: '📄', text: '✍️' }

/** Listas importadas, con cuántas canciones aporta cada una y enlace para abrirlas en Spotify */
export function SourceList({
  sources,
  songs,
  onRemove,
}: {
  sources: SongSource[]
  songs: Song[]
  onRemove?: (id: string) => void
}) {
  if (!sources.length) return null
  const count = (id: string) => songs.filter((s) => s.source === id).length
  // canciones de antes de guardar las listas (partidas antiguas)
  const sinLista = songs.filter((s) => !s.source || !sources.some((x) => x.id === s.source)).length
  return (
    <div className="sources">
      <h3>Listas importadas</h3>
      {sources.map((src) => (
        <div key={src.id} className="source">
          <span className="src-icon">{SOURCE_ICON[src.kind]}</span>
          <div className="src-name">
            <b>{src.name}</b>
            <span className="muted small">{count(src.id)} canciones</span>
          </div>
          {src.url && (
            <a className="btn spotify small-btn" href={src.url} target="_blank" rel="noreferrer">
              Abrir en Spotify
            </a>
          )}
          {onRemove && (
            <button type="button" className="x" aria-label={`Quitar ${src.name}`} onClick={() => onRemove(src.id)}>
              ✕
            </button>
          )}
        </div>
      ))}
      {sinLista > 0 && <span className="muted small">+ {sinLista} canciones sueltas</span>}
    </div>
  )
}
