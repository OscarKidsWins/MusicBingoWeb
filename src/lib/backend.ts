/**
 * Capa de datos. Dos implementaciones con la misma interfaz:
 *  - Firebase (Firestore + Auth anónima): la de verdad, funciona entre móviles.
 *  - Local (localStorage): si no hay configuración de Firebase. Solo comparte la
 *    partida entre pestañas del mismo navegador; cada pestaña es un jugador distinto.
 */
import { initializeApp } from 'firebase/app'
import { getAuth, onAuthStateChanged, signInAnonymously } from 'firebase/auth'
import {
  collection,
  doc,
  getDoc,
  getFirestore,
  onSnapshot,
  setDoc,
  updateDoc,
  type Firestore,
} from 'firebase/firestore'
import type { Game, Player } from './types'

type Unsub = () => void

export interface Backend {
  readonly kind: 'firebase' | 'local'
  init(): Promise<string>
  getGame(code: string): Promise<Game | null>
  createGame(game: Game): Promise<void>
  updateGame(code: string, data: Partial<Game>): Promise<void>
  subscribeGame(code: string, cb: (g: Game | null) => void): Unsub
  getPlayer(code: string, id: string): Promise<Player | null>
  setPlayer(code: string, player: Player): Promise<void>
  updatePlayer(code: string, id: string, data: Partial<Player>): Promise<void>
  subscribePlayers(code: string, cb: (p: Player[]) => void): Unsub
}

/** Firestore no admite valores undefined: los quitamos antes de guardar */
function clean<T extends object>(o: T): T {
  return JSON.parse(JSON.stringify(o))
}

// ---------------------------------------------------------------- Firebase
class FirebaseBackend implements Backend {
  readonly kind = 'firebase' as const
  private db: Firestore
  private auth
  constructor(cfg: Record<string, string>) {
    const app = initializeApp(cfg)
    this.db = getFirestore(app)
    this.auth = getAuth(app)
  }
  private uid?: Promise<string>
  /** Inicia sesión anónima una sola vez. Todo lo demás espera a esto: sin sesión, las reglas lo rechazan. */
  init(): Promise<string> {
    this.uid ??= new Promise<string>((resolve, reject) => {
      const off = onAuthStateChanged(this.auth, (user) => {
        if (user) {
          off()
          resolve(user.uid)
        }
      })
      signInAnonymously(this.auth).catch((e) => {
        this.uid = undefined // se podrá reintentar
        reject(e)
      })
    })
    return this.uid
  }
  async getGame(code: string) {
    await this.init()
    const s = await getDoc(doc(this.db, 'games', code))
    return s.exists() ? (s.data() as Game) : null
  }
  async createGame(game: Game) {
    await this.init()
    await setDoc(doc(this.db, 'games', game.code), clean(game))
  }
  async updateGame(code: string, data: Partial<Game>) {
    await this.init()
    await updateDoc(doc(this.db, 'games', code), clean(data))
  }
  /** Escucha cambios en tiempo real cuando ya hay sesión; si falla (red, permisos), lo reintenta solo */
  private listen(start: (onError: (e: unknown) => void) => () => void): () => void {
    let unsub: (() => void) | null = null
    let stopped = false
    let retry: ReturnType<typeof setTimeout> | undefined
    const again = () => {
      if (!stopped) retry = setTimeout(go, 3000)
    }
    const onError = (e: unknown) => {
      console.warn('Conexión con la partida perdida, reintentando…', e)
      unsub?.()
      unsub = null
      again()
    }
    const go = () => {
      this.init().then(() => {
        if (!stopped) unsub = start(onError)
      }, again)
    }
    go()
    return () => {
      stopped = true
      clearTimeout(retry)
      unsub?.()
    }
  }
  subscribeGame(code: string, cb: (g: Game | null) => void) {
    return this.listen((onError) =>
      onSnapshot(
        doc(this.db, 'games', code),
        (s) => cb(s.exists() ? (s.data() as Game) : null),
        onError,
      ),
    )
  }
  async getPlayer(code: string, id: string) {
    await this.init()
    const s = await getDoc(doc(this.db, 'games', code, 'players', id))
    return s.exists() ? (s.data() as Player) : null
  }
  async setPlayer(code: string, player: Player) {
    await this.init()
    await setDoc(doc(this.db, 'games', code, 'players', player.id), clean(player))
  }
  async updatePlayer(code: string, id: string, data: Partial<Player>) {
    await this.init()
    await updateDoc(doc(this.db, 'games', code, 'players', id), clean(data))
  }
  subscribePlayers(code: string, cb: (p: Player[]) => void) {
    return this.listen((onError) =>
      onSnapshot(
        collection(this.db, 'games', code, 'players'),
        (s) => cb(s.docs.map((d) => d.data() as Player).sort((a, b) => a.joinedAt - b.joinedAt)),
        onError,
      ),
    )
  }
}

// ---------------------------------------------------------------- Local
class LocalBackend implements Backend {
  readonly kind = 'local' as const
  private channel = new BroadcastChannel('musicbingo')
  private listeners = new Set<() => void>()
  constructor() {
    const fire = () => this.listeners.forEach((l) => l())
    this.channel.onmessage = fire
    window.addEventListener('storage', fire)
  }
  private read<T>(key: string): T | null {
    const v = localStorage.getItem(key)
    return v ? (JSON.parse(v) as T) : null
  }
  private write(key: string, value: unknown) {
    localStorage.setItem(key, JSON.stringify(value))
    this.channel.postMessage(key)
    this.listeners.forEach((l) => l())
  }
  private watch(fn: () => void): Unsub {
    const l = () => fn()
    this.listeners.add(l)
    queueMicrotask(l)
    return () => this.listeners.delete(l)
  }
  private players(code: string) {
    return this.read<Record<string, Player>>(`mb:players:${code}`) ?? {}
  }
  async init() {
    // sessionStorage: cada pestaña es un usuario distinto
    let id = sessionStorage.getItem('mb:uid')
    if (!id) {
      id = 'local-' + Math.random().toString(36).slice(2, 10)
      sessionStorage.setItem('mb:uid', id)
    }
    return id
  }
  async getGame(code: string) {
    return this.read<Game>(`mb:game:${code}`)
  }
  async createGame(game: Game) {
    this.write(`mb:game:${game.code}`, clean(game))
  }
  async updateGame(code: string, data: Partial<Game>) {
    const g = await this.getGame(code)
    if (!g) throw new Error('La partida no existe')
    this.write(`mb:game:${code}`, clean({ ...g, ...data }))
  }
  subscribeGame(code: string, cb: (g: Game | null) => void) {
    let last = ''
    return this.watch(() => {
      const raw = localStorage.getItem(`mb:game:${code}`) ?? ''
      if (raw !== last) {
        last = raw
        cb(raw ? JSON.parse(raw) : null)
      }
    })
  }
  async getPlayer(code: string, id: string) {
    return this.players(code)[id] ?? null
  }
  async setPlayer(code: string, player: Player) {
    this.write(`mb:players:${code}`, { ...this.players(code), [player.id]: clean(player) })
  }
  async updatePlayer(code: string, id: string, data: Partial<Player>) {
    const all = this.players(code)
    if (!all[id]) throw new Error('El jugador no existe')
    this.write(`mb:players:${code}`, { ...all, [id]: clean({ ...all[id], ...data }) })
  }
  subscribePlayers(code: string, cb: (p: Player[]) => void) {
    let last = ''
    return this.watch(() => {
      const raw = localStorage.getItem(`mb:players:${code}`) ?? ''
      if (raw !== last) {
        last = raw
        cb(Object.values(this.players(code)).sort((a, b) => a.joinedAt - b.joinedAt))
      }
    })
  }
}

const env = import.meta.env
const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  appId: env.VITE_FIREBASE_APP_ID,
}

export const backend: Backend = firebaseConfig.apiKey
  ? new FirebaseBackend(firebaseConfig)
  : new LocalBackend()

let uidPromise: Promise<string> | null = null
/** id del usuario actual (se inicia sesión anónima la primera vez) */
export function getUid() {
  uidPromise ??= backend.init()
  return uidPromise
}
