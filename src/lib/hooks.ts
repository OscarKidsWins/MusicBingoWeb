import { useEffect, useState } from 'react'
import { backend, getUid } from './backend'
import type { Game, Player } from './types'

export function useUid() {
  const [uid, setUid] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    getUid().then(setUid, (e) => setError(String(e?.message ?? e)))
  }, [])
  return { uid, error }
}

/** undefined = cargando, null = no existe */
// Guardamos el código junto al dato para no mostrar datos de otra partida al cambiar de código
export function useGame(code: string) {
  const [state, setState] = useState<{ code: string; game: Game | null } | null>(null)
  useEffect(() => backend.subscribeGame(code, (game) => setState({ code, game })), [code])
  return state?.code === code ? state.game : undefined
}

export function usePlayers(code: string) {
  const [state, setState] = useState<{ code: string; players: Player[] } | null>(null)
  useEffect(() => backend.subscribePlayers(code, (players) => setState({ code, players })), [code])
  return state?.code === code ? state.players : []
}

/** Marcas del jugador guardadas en el móvil */
export function useMarks(code: string) {
  const key = `mb:marks:${code}`
  const [marks, setMarks] = useState<number[]>(() => JSON.parse(localStorage.getItem(key) ?? '[]'))
  useEffect(() => localStorage.setItem(key, JSON.stringify(marks)), [key, marks])
  const toggle = (i: number) =>
    setMarks((m) => (m.includes(i) ? m.filter((x) => x !== i) : [...m, i]))
  return { marks, setMarks, toggle }
}

const HOSTED_KEY = 'mb:hosted'
export interface HostedRef {
  code: string
  title: string
  mode: Game['mode']
  at: number
}
export const hostedGames = (): HostedRef[] => JSON.parse(localStorage.getItem(HOSTED_KEY) ?? '[]')
export const rememberHosted = (h: HostedRef) =>
  localStorage.setItem(
    HOSTED_KEY,
    JSON.stringify([h, ...hostedGames().filter((x) => x.code !== h.code)].slice(0, 10)),
  )
