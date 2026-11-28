/**
 * Cloudflare Worker: lee la lista de canciones de una playlist (o álbum) pública de Spotify
 * a partir de su página de "insertar" (open.spotify.com/embed/...), sin cuenta ni Premium.
 * Límite: Spotify solo incluye las 100 primeras canciones en esa página.
 *
 *   GET /?id=4lKOBXoYWsEBLyZkzNmnfP            (playlist)
 *   GET /?id=XXXXXXXXXXXXXXXXXXXXXX&type=album (álbum)
 *   → { name, type, tracks: [{ id, title, artist }] }
 *
 * Solo responde a la web del bingo (ALLOWED_ORIGINS) para que no se use como proxy abierto.
 */

const ALLOWED_ORIGINS = [
  'https://bingoparty.pages.dev',
  'https://oscarkidswins.github.io',
  'http://127.0.0.1:5173',
  'http://localhost:5173',
]

function corsHeaders(origin) {
  return {
    'Access-Control-Allow-Origin': ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    Vary: 'Origin',
  }
}

function json(body, status, cors) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...cors },
  })
}

export default {
  async fetch(request) {
    const origin = request.headers.get('Origin') ?? ''
    const cors = corsHeaders(origin)
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors })
    if (request.method !== 'GET') return json({ error: 'Método no permitido' }, 405, cors)
    if (origin && !ALLOWED_ORIGINS.includes(origin)) return json({ error: 'Origen no permitido' }, 403, cors)

    const url = new URL(request.url)
    const id = url.searchParams.get('id') ?? ''
    const type = url.searchParams.get('type') === 'album' ? 'album' : 'playlist'
    if (!/^[A-Za-z0-9]{10,40}$/.test(id)) return json({ error: 'Enlace de Spotify no válido' }, 400, cors)

    const res = await fetch(`https://open.spotify.com/embed/${type}/${id}`, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36',
        'Accept-Language': 'es-ES,es;q=0.9',
      },
      cf: { cacheTtl: 600, cacheEverything: true },
    })
    if (res.status === 404) return json({ error: 'Esa lista no existe o es privada' }, 404, cors)
    if (!res.ok) return json({ error: `Spotify ha respondido ${res.status}` }, 502, cors)

    const html = await res.text()
    const m = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)
    if (!m) return json({ error: 'No se ha podido leer la lista (Spotify ha cambiado su página)' }, 502, cors)

    let entity
    try {
      entity = JSON.parse(m[1])?.props?.pageProps?.state?.data?.entity
    } catch {
      entity = null
    }
    if (!entity?.trackList) return json({ error: 'La lista está vacía o no se ha podido leer' }, 502, cors)

    const tracks = entity.trackList
      .filter((t) => t?.title && (t.entityType ?? 'track') === 'track')
      .map((t) => ({
        id: String(t.uri ?? '').split(':').pop(),
        title: t.title,
        artist: t.subtitle ?? '',
      }))

    return json({ name: entity.name ?? entity.title ?? '', type, tracks }, 200, {
      ...cors,
      'Cache-Control': 'public, max-age=600',
    })
  },
}
