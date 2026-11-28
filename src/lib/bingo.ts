import type { ClaimType, Game, Player } from './types'

// Sin letras/números que se confundan (0/O, 1/I/L)
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'

export function randomCode(len = 5) {
  let s = ''
  for (let i = 0; i < len; i++) s += CODE_CHARS[randInt(CODE_CHARS.length)]
  return s
}

export function randInt(max: number) {
  const a = new Uint32Array(1)
  crypto.getRandomValues(a)
  return a[0] % max
}

export function shuffle<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = randInt(i + 1)
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export function uid() {
  return crypto.randomUUID()
}

// ------------------------------------------------------------ Bingo musical

/** Cartón musical: gridSize² canciones distintas elegidas al azar.
 *  Se prefieren las canciones que menos aparecen en los cartones ya repartidos,
 *  para que todas salgan parecido y los cartones no se repitan. */
export function musicCard(songIds: string[], gridSize: number, others: string[][] = []): string[] {
  const n = gridSize * gridSize
  const uses = new Map<string, number>(songIds.map((id) => [id, 0]))
  for (const c of others) for (const id of c) uses.set(id, (uses.get(id) ?? 0) + 1)
  // mezclamos y ordenamos por uso (el orden aleatorio desempata)
  const pick = shuffle(songIds)
    .sort((a, b) => (uses.get(a) ?? 0) - (uses.get(b) ?? 0))
    .slice(0, n)
  return shuffle(pick)
}

// ------------------------------------------------------------ Bingo clásico (90 bolas)

export const CLASSIC_ROWS = 3
export const CLASSIC_COLS = 9
export const CLASSIC_MAX = 90

function columnRange(c: number): [number, number] {
  if (c === 0) return [1, 9]
  if (c === 8) return [80, 90]
  return [c * 10, c * 10 + 9]
}

/** Cartón español: 3 filas x 9 columnas, 5 números por fila (15 en total),
 *  la columna c lleva las decenas de c, ordenadas de arriba abajo.
 *  Se devuelve plano (27 casillas por filas, 0 = vacía) porque Firestore no admite arrays anidados. */
export function classicCard(): number[] {
  let layout: boolean[][]
  // elegimos 5 columnas por fila hasta que todas las columnas tengan al menos un número
  do {
    layout = Array.from({ length: CLASSIC_ROWS }, () => {
      const cols = new Set(shuffle([...Array(CLASSIC_COLS).keys()]).slice(0, 5))
      return [...Array(CLASSIC_COLS).keys()].map((c) => cols.has(c))
    })
  } while (![...Array(CLASSIC_COLS).keys()].every((c) => layout.some((row) => row[c])))

  const card = new Array<number>(CLASSIC_ROWS * CLASSIC_COLS).fill(0)
  for (let c = 0; c < CLASSIC_COLS; c++) {
    const rows = layout.map((r, i) => (r[c] ? i : -1)).filter((i) => i >= 0)
    const [lo, hi] = columnRange(c)
    const pool = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i)
    const nums = shuffle(pool).slice(0, rows.length).sort((a, b) => a - b)
    rows.forEach((r, k) => (card[r * CLASSIC_COLS + c] = nums[k]))
  }
  return card
}

// ------------------------------------------------------------ Validación

/** Filas del cartón (solo casillas con contenido) */
export function cardRows(game: Game, player: Player): (string | number)[][] {
  if (game.mode === 'music') {
    const n = game.gridSize ?? 4
    const c = player.card as string[]
    return Array.from({ length: n }, (_, r) => c.slice(r * n, r * n + n))
  }
  const c = player.card as number[]
  return Array.from({ length: CLASSIC_ROWS }, (_, r) =>
    c.slice(r * CLASSIC_COLS, r * CLASSIC_COLS + CLASSIC_COLS).filter((x) => x > 0),
  )
}

/** Lo que ya ha salido: canciones sonadas o bolas extraídas */
export function calledSet(game: Game): Set<string | number> {
  return new Set<string | number>(game.mode === 'music' ? (game.played ?? []) : (game.drawn ?? []))
}

/** ¿Es válido lo que canta el jugador según lo que ha salido de verdad? */
export function checkClaim(game: Game, player: Player, type: ClaimType): boolean {
  const called = calledSet(game)
  const rows = cardRows(game, player)
  const full = (row: (string | number)[]) => row.length > 0 && row.every((x) => called.has(x))
  return type === 'linea' ? rows.some(full) : rows.every(full)
}

export const claimLabel = (t: ClaimType) => (t === 'linea' ? 'LÍNEA' : '¡BINGO!')

export interface CellCheck {
  /** texto a mostrar: número o título de la canción ('' = casilla vacía del cartón clásico) */
  label: string
  /** ha salido (bola extraída o canción que ya ha sonado) */
  ok: boolean
  empty: boolean
}

export interface ClaimDetail {
  valid: boolean
  /** casillas del cartón por filas */
  rows: CellCheck[][]
  /** fila que más se acerca a estar completa (para la línea) */
  bestRow: number
  /** lo que falta por salir para que sea correcto */
  missing: string[]
  okCount: number
  total: number
}

/** Comprobación casilla a casilla: qué ha salido y qué no */
export function claimDetail(game: Game, player: Player, type: ClaimType): ClaimDetail {
  const called = calledSet(game)
  const songs = new Map((game.songs ?? []).map((s) => [s.id, s]))
  const cols = game.mode === 'music' ? (game.gridSize ?? 4) : CLASSIC_COLS
  const cells: CellCheck[] = (player.card as (string | number)[]).map((v) => {
    if (game.mode === 'classic' && v === 0) return { label: '', ok: false, empty: true }
    const label = game.mode === 'music' ? (songs.get(v as string)?.title ?? '?') : String(v)
    return { label, ok: called.has(v), empty: false }
  })
  const rows = Array.from({ length: cells.length / cols }, (_, r) => cells.slice(r * cols, r * cols + cols))
  const score = (row: CellCheck[]) => row.filter((c) => !c.empty && c.ok).length
  const size = (row: CellCheck[]) => row.filter((c) => !c.empty).length
  // la fila "mejor": la que tiene menos casillas pendientes
  let bestRow = 0
  rows.forEach((row, i) => {
    if (size(row) - score(row) < size(rows[bestRow]) - score(rows[bestRow])) bestRow = i
  })
  const checked = type === 'linea' ? rows[bestRow] : rows.flat()
  const real = checked.filter((c) => !c.empty)
  const missing = real.filter((c) => !c.ok).map((c) => c.label)
  return {
    valid: missing.length === 0 && real.length > 0,
    rows,
    bestRow,
    missing,
    okCount: real.length - missing.length,
    total: real.length,
  }
}
