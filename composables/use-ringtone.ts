type Pattern = 'incoming' | 'outgoing' | 'notify' | 'message'

/** Selectable chat message tones, synthesised with WebAudio (no audio assets to ship or cache). */
export const MESSAGE_TONES: Record<string, { label: string, notes: [number[], number, number][] }> = {
  chime: { label: 'Chime', notes: [[[1046], 0, 0.09], [[1568], 0.1, 0.12]] },
  pop: { label: 'Pop', notes: [[[660], 0, 0.06]] },
  bell: { label: 'Bell', notes: [[[1318, 1976], 0, 0.35]] },
  marimba: { label: 'Marimba', notes: [[[523], 0, 0.08], [[659], 0.09, 0.08], [[784], 0.18, 0.12]] },
  ping: { label: 'Ping', notes: [[[1760], 0, 0.15]] },
  soft: { label: 'Soft', notes: [[[392, 494], 0, 0.22]] },
  ripple: { label: 'Ripple', notes: [[[880], 0, 0.05], [[988], 0.06, 0.05], [[1175], 0.12, 0.05], [[1318], 0.18, 0.1]] },
  none: { label: 'Silent', notes: [] }
}

/** Selectable incoming-call ringtones. `system` uses the phone's ringtone in the closed Android app (Classic on web). */
export const CALL_TONES: Record<string, { label: string, notes: [number[], number, number][] }> = {
  system: { label: 'Phone ringtone', notes: [[[880, 1320], 0, 0.35], [[880, 1320], 0.45, 0.35]] },
  classic: { label: 'Classic', notes: [[[880, 1320], 0, 0.35], [[880, 1320], 0.45, 0.35]] },
  digital: { label: 'Digital', notes: [[[1200], 0, 0.1], [[1200], 0.15, 0.1], [[1200], 0.3, 0.1], [[1200], 0.45, 0.1]] },
  marimba: { label: 'Marimba', notes: [[[523], 0, 0.12], [[659], 0.14, 0.12], [[784], 0.28, 0.12], [[1046], 0.42, 0.2]] },
  soft: { label: 'Soft', notes: [[[392, 494], 0, 0.5], [[440, 554], 0.6, 0.5]] },
  pulse: { label: 'Pulse', notes: [[[660, 990], 0, 0.2], [[660, 990], 0.3, 0.2], [[660, 990], 0.6, 0.2]] }
}

let ctx: AudioContext | null = null
let loop: ReturnType<typeof setInterval> | null = null

const audio = (): AudioContext | null => {
  if (typeof window === 'undefined') return null
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  ctx ??= new Ctor()
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

// Browsers only allow audio after a user gesture; resume the shared context on
// the first one so later rings and pings are audible.
if (typeof window !== 'undefined') {
  const unlock = () => {
    audio()
    window.removeEventListener('pointerdown', unlock)
    window.removeEventListener('keydown', unlock)
  }
  window.addEventListener('pointerdown', unlock)
  window.addEventListener('keydown', unlock)
}

const tone = (freqs: number[], start: number, length: number, gain = 0.18) => {
  const c = audio()
  if (!c) return
  const at = c.currentTime + start
  const g = c.createGain()
  g.gain.setValueAtTime(0, at)
  g.gain.linearRampToValueAtTime(gain, at + 0.02)
  g.gain.setValueAtTime(gain, at + length - 0.05)
  g.gain.linearRampToValueAtTime(0, at + length)
  g.connect(c.destination)
  for (const f of freqs) {
    const o = c.createOscillator()
    o.frequency.value = f
    o.connect(g)
    o.start(at)
    o.stop(at + length)
  }
}

const play = (pattern: Pattern, tone_?: string) => {
  if (pattern === 'incoming') {
    const t = CALL_TONES[tone_ ?? ''] ?? CALL_TONES.system!
    for (const [freqs, start, length] of t.notes) tone(freqs, start, length)
    navigator.vibrate?.([400, 150, 400])
  } else if (pattern === 'outgoing') {
    tone([440, 480], 0, 1.6, 0.12)
  } else if (pattern === 'message') {
    const t = MESSAGE_TONES[tone_ ?? ''] ?? MESSAGE_TONES.chime!
    for (const [freqs, start, length] of t.notes) tone(freqs, start, length, 0.14)
  } else {
    tone([784], 0, 0.12, 0.15)
    tone([1175], 0.14, 0.18, 0.15)
    navigator.vibrate?.(120)
  }
}

export const useRingtone = () => {
  const stop = () => {
    if (loop) clearInterval(loop)
    loop = null
    navigator.vibrate?.(0)
  }

  const ring = (pattern: 'incoming' | 'outgoing', callTone?: string) => {
    stop()
    play(pattern, callTone)
    loop = setInterval(() => play(pattern, callTone), pattern === 'incoming' ? 2000 : 4000)
  }

  return { ring, stop, ping: (kind: 'notify' | 'message' = 'notify', messageTone?: string) => play(kind, messageTone), preview: (callTone: string) => play('incoming', callTone) }
}
