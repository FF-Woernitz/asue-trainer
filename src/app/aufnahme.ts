import { bereinige } from './abschrift'

export interface Aufnahme {
  url: string
  /** 16 kHz, mono, 16 Bit. So braucht es die Spracherkennung. */
  wav: Blob
  sek: number
  /** ohne: kein Transkriptionsprogramm da. leer: nichts gesprochen. unklar: gesprochen, aber nichts verstanden. */
  status: 'ohne' | 'laeuft' | 'fertig' | 'unklar' | 'leer' | 'fehler'
  text: string
}

const RATE = 16000
/** Kurz weiter aufnehmen, damit das letzte Wort nicht fehlt */
const NACHLAUF = 250

/** Nimmt nur auf, solange die Sprechtaste gedrückt ist. Nichts davon verlässt das Gerät. */
export class Mikrofon {
  private strom: MediaStream | null = null
  private rekorder: MediaRecorder | null = null
  private teile: Blob[] = []
  get offen() { return !!this.strom }

  /** Fragt nach dem Mikrofon. Liefert einen Fehlertext oder null. */
  async oeffne(): Promise<string | null> {
    if (this.strom) return null
    try {
      if (!navigator.mediaDevices) throw new Error('kein Zugriff')
      this.strom = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
      return null
    } catch (e) {
      return e instanceof DOMException && e.name === 'NotFoundError'
        ? 'Es ist kein Mikrofon angeschlossen. Du kannst trotzdem üben, nur ohne Aufnahme.'
        : 'Das Mikrofon ist nicht freigegeben. Erlaube es im Browser und starte neu, oder übe ohne Aufnahme.'
    }
  }
  schliesse() { this.strom?.getTracks().forEach((t) => t.stop()); this.strom = null; this.rekorder = null }

  beginne() {
    if (!this.strom || this.rekorder?.state === 'recording') return
    const teile: Blob[] = []; this.teile = teile
    this.rekorder = new MediaRecorder(this.strom)
    this.rekorder.ondataavailable = (e) => { if (e.data.size) teile.push(e.data) }
    this.rekorder.start()
  }

  async beende(): Promise<Aufnahme | null> {
    const r = this.rekorder, teile = this.teile
    if (!r || r.state !== 'recording') return null
    this.rekorder = null
    await new Promise((f) => setTimeout(f, NACHLAUF))
    if (r.state === 'recording') await new Promise<void>((f) => { r.onstop = () => f(); r.stop() })
    if (!teile.length) return null
    try {
      const p = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await new Blob(teile, { type: r.mimeType }).arrayBuffer())
      const x = p.getChannelData(0), wav = alsWav(x)
      return { wav, url: URL.createObjectURL(wav), sek: p.duration, status: istStill(x) ? 'leer' : mitProgramm ? 'laeuft' : 'ohne', text: '' }
    } catch { return null }
  }
}

/** Lauteste Zehntelsekunde unter etwa -46 dB: Da hat niemand gesprochen. */
function istStill(x: Float32Array): boolean {
  const n = RATE / 10
  for (let i = 0; i + n <= x.length; i += n) { let s = 0; for (let k = 0; k < n; k++) s += x[i + k]! ** 2; if (Math.sqrt(s / n) > 0.005) return false }
  return true
}

function alsWav(x: Float32Array): Blob {
  const v = new DataView(new ArrayBuffer(44 + x.length * 2)), schreib = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)) }
  schreib(0, 'RIFF'); v.setUint32(4, 36 + x.length * 2, true); schreib(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true)
  v.setUint32(24, RATE, true); v.setUint32(28, RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); schreib(36, 'data'); v.setUint32(40, x.length * 2, true)
  x.forEach((w, i) => v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, w)) * 32767, true))
  return new Blob([v.buffer], { type: 'audio/wav' })
}

/** start-mit-transkription.bat öffnet den Trainer über das Programm auf diesem Rechner und hängt ?transkription an. */
export const mitProgramm = /^(127\.0\.0\.1|localhost)$/.test(location.hostname) && new URLSearchParams(location.search).has('transkription')

/** 16-Bit-WAV als Kommazahlen: auf gleiche Lautstärke gebracht, mit etwas Stille davor und danach */
async function fuerErkennung(wav: Blob): Promise<Float32Array<ArrayBuffer>> {
  const x = new Int16Array(await wav.slice(44).arrayBuffer()), rand = RATE * 0.3, y = new Float32Array(x.length + 2 * rand)
  let spitze = 1
  for (const w of x) spitze = Math.max(spitze, Math.abs(w))
  x.forEach((w, i) => { y[rand + i] = (w / spitze) * 0.7 })
  return y
}

let schlange: Promise<unknown> = Promise.resolve()
/** Schickt die Aufnahme an tools/transkription.ps1 auf diesem Rechner, eine nach der anderen. */
export function transkribiere(a: Aufnahme): Promise<Aufnahme> {
  if (a.status !== 'laeuft') return Promise.resolve(a)
  const auftrag = schlange.then(async (): Promise<Aufnahme> => {
    try {
      const r = await fetch('./erkennen', { method: 'POST', body: await fuerErkennung(a.wav) })
      if (!r.ok) throw new Error(String(r.status))
      const text = bereinige(((await r.json()) as { text?: string }).text ?? '')
      return { ...a, status: text ? 'fertig' : 'unklar', text }
    } catch { return { ...a, status: 'fehler' } }
  })
  schlange = auftrag
  return auftrag
}
