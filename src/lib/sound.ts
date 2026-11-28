/** Sonidos generados con Web Audio (sin archivos) y voz del navegador para cantar los números. */
import { fraseBolaModo, type ModoFrases } from './phrases-spicy'

let ctx: AudioContext | null = null
const MUTE_KEY = 'mb:muted'
const VOICE_KEY = 'mb:voice'

export const isMuted = () => localStorage.getItem(MUTE_KEY) === '1'
export const setMuted = (m: boolean) => localStorage.setItem(MUTE_KEY, m ? '1' : '0')
export const voiceOn = () => localStorage.getItem(VOICE_KEY) !== '0'
export const setVoiceOn = (v: boolean) => localStorage.setItem(VOICE_KEY, v ? '1' : '0')

/** Los móviles solo dejan sonar audio después de que el usuario toque la pantalla */
export function unlockAudio() {
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume()
    // "despierta" la voz en iOS
    if ('speechSynthesis' in window) speechSynthesis.speak(new SpeechSynthesisUtterance(''))
  } catch {
    /* sin audio */
  }
}

export const audioReady = () => ctx?.state === 'running'

function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.2) {
  if (!ctx) return
  const o = ctx.createOscillator()
  const g = ctx.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, ctx.currentTime + start)
  g.gain.setValueAtTime(0, ctx.currentTime + start)
  g.gain.linearRampToValueAtTime(vol, ctx.currentTime + start + 0.01)
  g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + start + dur)
  o.connect(g).connect(ctx.destination)
  o.start(ctx.currentTime + start)
  o.stop(ctx.currentTime + start + dur + 0.05)
}

/** Bolas rodando en el bombo + "ding" al salir */
export function playBallSound() {
  if (isMuted() || !ctx) return
  for (let i = 0; i < 10; i++) tone(180 + Math.random() * 220, i * 0.07, 0.06, 'triangle', 0.08)
  tone(880, 0.8, 0.5, 'sine', 0.25)
  tone(1320, 0.85, 0.6, 'sine', 0.15)
}

export function playMarkSound() {
  if (isMuted() || !ctx) return
  tone(660, 0, 0.08, 'square', 0.05)
}

/** "Ding-dong" cuando entra un jugador */
export function playJoinSound() {
  if (isMuted() || !ctx) return
  tone(988, 0, 0.18, 'sine', 0.15)
  tone(1319, 0.12, 0.3, 'sine', 0.15)
}

export function playWinSound() {
  if (isMuted() || !ctx) return
  ;[523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.12, 0.35, 'triangle', 0.2))
}

export function playClaimSound() {
  if (isMuted() || !ctx) return
  tone(440, 0, 0.15, 'sawtooth', 0.12)
  tone(440, 0.2, 0.15, 'sawtooth', 0.12)
}

/** Frases graciosas al cantar los números (activadas por defecto) */
const FUNNY_KEY = 'mb:frases'
/** 'graciosas' por defecto; 'atrevidas' = picantes (para adultos); 'off' = solo el número */
export const frasesModo = (): ModoFrases => {
  const v = localStorage.getItem(FUNNY_KEY)
  return v === 'off' || v === 'atrevidas' ? v : 'graciosas'
}
export const setFrasesModo = (m: ModoFrases) => localStorage.setItem(FUNNY_KEY, m)

/** "El 15, uno, cinco. ¡La niña bonita!", como en el bingo de toda la vida */
export function speakNumber(n: number) {
  if (isMuted() || !voiceOn() || !('speechSynthesis' in window)) return
  const u = new SpeechSynthesisUtterance(fraseBolaModo(n, frasesModo()))
  u.lang = 'es-ES'
  u.rate = 0.95
  const v = speechSynthesis.getVoices().find((x) => x.lang.startsWith('es'))
  if (v) u.voice = v
  speechSynthesis.cancel()
  speechSynthesis.speak(u)
}
