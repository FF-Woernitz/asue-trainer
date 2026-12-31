import { AUDIO_INDEX, clipDauer, PAUSE_ZWISCHEN, STIMMEN, TASTTON, type Clipstimme } from './stimmen'
import { GERAEUSCHE, SCHLEIFENRAND, type Geraeusch, type Schleife } from './geraeusche'
import type { Szenario } from '../sim/szenario'
import type { Funkspruch } from '../sim/typen'
import type { Stellung } from '../rules/regeln'

declare global { interface Window { ASUE_AUDIO?: Record<string, string> } }

/** Kleiner wiederholbarer Zufall, damit das Nachhören genauso klingt wie im Einsatz. */
const folge = (z: number) => () => { z = (z * 1664525 + 1013904223) >>> 0; return z / 4294967296 }
const db = (x: number) => 10 ** (x / 20)
type Klang = Szenario['klang']
/** Je Stellung leise, normal, laut. Immer deutlich unter der Sprache, damit auch der leiseste Spruch lösbar bleibt. */
const UMGEBUNG = [0.1, 0.19, 0.3], EINZELN = [0.3, 0.5, 0.75], ABSTAND = [75, 42, 22]
/** Geräusche hinter der Stimme im Funk, bezogen auf die Sprache */
const HINTER = [0.12, 0.16, 0.2]
/** Mischung der Dauerkulisse und Platz im Stereobild */
const PLATZ: Record<Schleife, [number, number]> = { motor: [0.8, -0.35], pumpe: [0.55, -0.55], wasser: [0.3, 0.3], luefter: [0.55, 0.45], menge: [0.75, 0.55], feuer: [0.3, 0.1] }

/**
 * Funk und Umgebung mit Web Audio. Kette: Clip und Geräusche hinter dem Trupp → Maske (dumpf) → Bandpass 300–3400 Hz → Kompressor
 * → leichte Verzerrung → Lautstärke → Begrenzer. Digitalfunk rauscht nicht, er verschluckt Silben.
 */
export class Audio {
  private ctx: AudioContext | null = null
  private ausgang!: GainNode
  private umgebungsRegler!: GainNode
  private rohdaten: Partial<Record<Clipstimme | 'geraeusche', Uint8Array>> = {}
  private clips = new Map<string, Promise<AudioBuffer | null>>()
  private laufend: AudioScheduledSourceNode[] = []
  private umgebung: AudioScheduledSourceNode[] = []
  private szene: { klang: Klang; stellung: Stellung } | null = null
  private laeuft = false
  private naechstes = 0
  private gespielt = new Map<Geraeusch, number>()
  private alarm: { stopp: () => void } | null = null
  private spruchKennung = 0
  lautstaerke = 0.8
  bereit = false
  fehler: string | null = null

  /** Muss aus einem Klick heraus aufgerufen werden, sonst sperrt der Browser den Ton. */
  async starte(): Promise<void> {
    if (!this.ctx) {
      this.ctx = new AudioContext()
      const c = this.ctx
      this.ausgang = c.createGain(); this.ausgang.gain.value = this.lautstaerke
      // Fester Begrenzer am Ende: Egal was passiert, es wird nie erschreckend laut
      const grenze = c.createDynamicsCompressor()
      grenze.threshold.value = -10; grenze.ratio.value = 20; grenze.attack.value = 0.002; grenze.release.value = 0.12; grenze.knee.value = 4
      const deckel = c.createWaveShaper(); deckel.curve = kurve((x) => Math.max(-0.7, Math.min(0.7, x)))
      this.ausgang.connect(grenze).connect(deckel).connect(c.destination)
      this.umgebungsRegler = c.createGain(); this.umgebungsRegler.gain.value = 1; this.umgebungsRegler.connect(this.ausgang)
    }
    if (this.ctx.state === 'suspended') await this.ctx.resume()
    if (!this.bereit) {
      try { await Promise.all(([...Object.keys(AUDIO_INDEX), 'geraeusche'] as (Clipstimme | 'geraeusche')[]).map((s) => this.lade(s))); this.bereit = true; this.fehler = null }
      catch (e) { this.fehler = `Die Stimmen konnten nicht geladen werden (${e instanceof Error ? e.message : e}). Schalte den Funktext ein.` }
    }
  }

  private async lade(s: Clipstimme | 'geraeusche') {
    const b64 = window.ASUE_AUDIO?.[s]
    if (b64) { const t = atob(b64), u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); this.rohdaten[s] = u; return }
    const r = await fetch(`./audio/${s}.bin`)
    if (!r.ok) throw new Error(`${s}: ${r.status}`)
    this.rohdaten[s] = new Uint8Array(await r.arrayBuffer())
  }

  private geraeusch(g: Geraeusch): Promise<AudioBuffer | null> { return this.hole(`g/${g}`, GERAEUSCHE[g], this.rohdaten.geraeusche) }
  private clip(s: Clipstimme, k: string) { return this.hole(`${s}/${k}`, AUDIO_INDEX[s][k], this.rohdaten[s]) }

  private hole(id: string, e: readonly number[] | undefined, roh: Uint8Array | undefined): Promise<AudioBuffer | null> {
    let p = this.clips.get(id)
    if (!p) {
      p = e && roh ? this.ctx!.decodeAudioData(roh.slice(e[0], e[0]! + e[1]!).buffer).catch(() => null) : Promise.resolve(null)
      this.clips.set(id, p)
    }
    return p
  }

  setzeLautstaerke(v: number) { this.lautstaerke = v; if (this.ctx) this.ausgang.gain.setTargetAtTime(v, this.ctx.currentTime, 0.03) }
  pausiere(an: boolean) { if (this.ctx) void (an ? this.ctx.suspend() : this.ctx.resume()) }

  /** Spielt einen Funkspruch. Liefert die Dauer in Sekunden. */
  async spiele(f: Funkspruch): Promise<number> {
    this.stoppeSpruch()
    if (!this.ctx || f.von === 'du') return 0
    const c = this.ctx, von = f.von, kennung = this.spruchKennung, { clip, tempo } = STIMMEN[von]
    const puffer = await Promise.all(f.teile.map((t) => this.clip(clip, t.k)))
    const { feuer, wasser, rufe } = this.hintergrund(f)
    const [bFeuer, bWasser, bRuf] = await Promise.all([feuer ? this.geraeusch('feuer') : null, wasser ? this.geraeusch('wasser') : null, rufe ? this.geraeusch(rufe) : null])
    if (kennung !== this.spruchKennung) return 0
    const z = folge(f.klang || 1), t0 = c.currentTime + 0.03
    const drin = !['gf', 'fremd'].includes(von) && f.art !== 'anmelden'

    const ein = c.createGain(), hoch = c.createBiquadFilter(), tief = c.createBiquadFilter(), komp = c.createDynamicsCompressor(), zerr = c.createWaveShaper(), laut = c.createGain()
    hoch.type = 'highpass'; hoch.frequency.value = 300; hoch.Q.value = 0.8
    tief.type = 'lowpass'; tief.frequency.value = 3400; tief.Q.value = 0.9
    komp.threshold.value = -26; komp.ratio.value = 6; komp.attack.value = 0.004; komp.release.value = 0.09
    zerr.curve = kurve((x) => Math.tanh(1.7 * x) / Math.tanh(1.7)); laut.gain.value = 0.36 * db(Math.max(-12, Math.min(12, f.db)))
    if (drin) {
      // Hinter der Maske klingt die Stimme dumpfer und etwas hohl
      const maske = c.createBiquadFilter(), hohl = c.createBiquadFilter()
      maske.type = 'highshelf'; maske.frequency.value = 1900; maske.gain.value = -4
      hohl.type = 'peaking'; hohl.frequency.value = 650; hohl.Q.value = 1.4; hohl.gain.value = 4
      ein.connect(maske).connect(hohl).connect(hoch)
    } else ein.connect(hoch)
    hoch.connect(tief).connect(komp).connect(zerr).connect(laut).connect(this.ausgang)

    const ton = (hz: number, ab: number, dauer: number, pegel: number, ziel: AudioNode = this.ausgang, form: OscillatorType = 'sine') => {
      const o = c.createOscillator(), g = c.createGain(); o.type = form; o.frequency.value = hz
      g.gain.setValueAtTime(0, ab); g.gain.linearRampToValueAtTime(pegel, ab + 0.008); g.gain.setValueAtTime(pegel, ab + dauer - 0.012); g.gain.linearRampToValueAtTime(0, ab + dauer)
      o.connect(g).connect(ziel); o.start(ab); o.stop(ab + dauer); this.laufend.push(o); return o
    }
    ton(1150, t0, 0.07, 0.14)
    let t = t0 + TASTTON
    f.teile.forEach((teil, i) => {
      const p = puffer[i], d = clipDauer(von, teil.k)
      if (p) {
        const q = c.createBufferSource(); q.buffer = teil.maskiert || f.stufe ? gestoert(c, p, f.stufe, !!teil.maskiert, z, /^(zahl|ziffer|name)_/.test(teil.k)) : p
        q.playbackRate.value = tempo; q.connect(ein); q.start(t); this.laufend.push(q)
      }
      t += d + PAUSE_ZWISCHEN
    })
    const ende = t0 + f.dauer
    if (drin) {
      // Lungenautomat: Einatmen zwischen den Sätzen
      const atem = c.createBufferSource(), af = c.createBiquadFilter(), ag = c.createGain()
      atem.buffer = rauschen(c, 2); atem.loop = true; af.type = 'bandpass'; af.frequency.value = 1400; af.Q.value = 0.7; ag.gain.value = 0
      for (let a = t0 + 0.05 + z() * 0.6; a < ende - 0.5; a += 3 + z()) { ag.gain.setValueAtTime(0, a); ag.gain.linearRampToValueAtTime(0.05, a + 0.18); ag.gain.linearRampToValueAtTime(0, a + 0.75) }
      atem.connect(af).connect(ag).connect(ein); atem.start(t0); atem.stop(ende); this.laufend.push(atem)
    }
    // Was hinter der Stimme passiert, geht durch dieselbe Maske und denselben Funkkanal
    const staerke = HINTER[this.szene?.stellung ?? 0]! * (f.art === 'angeschlossen' ? 0.4 : 1)
    const dahinter = (p: AudioBuffer | null, pegel: number, schleife: Schleife | null, ab = t0) => {
      if (!p) return
      const q = c.createBufferSource(), g = c.createGain(); q.buffer = p; g.gain.value = pegel * staerke
      if (schleife) { const l = GERAEUSCHE[schleife][3] / 1000; q.loop = true; q.loopStart = SCHLEIFENRAND; q.loopEnd = SCHLEIFENRAND + l; q.start(ab, SCHLEIFENRAND + z() * l) } else q.start(ab)
      q.stop(ende); q.connect(g).connect(ein); this.laufend.push(q)
    }
    dahinter(bFeuer ?? null, 1, 'feuer'); dahinter(bWasser ?? null, 0.7, 'wasser')
    if (bRuf) dahinter(bRuf, 1.1, null, t0 + z() * Math.max(0.1, f.dauer * 0.5))
    if (f.warner) { const o = ton(2750, t0 + 0.1, f.dauer - 0.2, 0.05, ein); const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 13; lg.gain.value = 70; l.connect(lg).connect(o.frequency); l.start(t0); l.stop(ende); this.laufend.push(l) }
    if (f.notsignal) for (let a = t0 + 0.2, k = 0; a < ende - 0.3; a += 0.28, k++) ton(k % 2 ? 2350 : 2900, a, 0.22, 0.035, ein, 'triangle')
    ton(880, ende - 0.09, 0.06, 0.1)
    return f.dauer
  }

  stoppeSpruch() { this.spruchKennung++; for (const q of this.laufend) { try { q.stop() } catch { /* war schon zu Ende */ } } this.laufend = [] }

  private piep(hz: number, dauer: number, pegel: number, ab = 0, form: OscillatorType = 'sine') {
    if (!this.ctx) return
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(), t = c.currentTime + ab
    o.type = form; o.frequency.value = hz; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(pegel, t + 0.01); g.gain.setValueAtTime(pegel, t + dauer - 0.02); g.gain.linearRampToValueAtTime(0, t + dauer)
    o.connect(g).connect(this.ausgang); o.start(t); o.stop(t + dauer)
  }
  tasteAn() { this.piep(1000, 0.08, 0.14) }
  tasteLos() { this.piep(780, 0.06, 0.1) }
  sperrton() { for (let i = 0; i < 3; i++) this.piep(420, 0.12, 0.2, i * 0.17, 'square') }

  /** Dauerton, bis er bestätigt wird. */
  alarmton(an: boolean) {
    if (!this.ctx || an === !!this.alarm) return
    if (!an) { this.alarm!.stopp(); this.alarm = null; return }
    const c = this.ctx, o = c.createOscillator(), l = c.createOscillator(), lg = c.createGain(), g = c.createGain()
    o.type = 'triangle'; o.frequency.value = 760; l.type = 'square'; l.frequency.value = 2; lg.gain.value = 110
    g.gain.setValueAtTime(0, c.currentTime); g.gain.linearRampToValueAtTime(0.13, c.currentTime + 0.4)
    l.connect(lg).connect(o.frequency); o.connect(g).connect(this.ausgang); o.start(); l.start()
    this.alarm = { stopp: () => { g.gain.cancelScheduledValues(c.currentTime); g.gain.setTargetAtTime(0, c.currentTime, 0.03); o.stop(c.currentTime + 0.2); l.stop(c.currentTime + 0.2) } }
  }

  /** Wer im Gebäude ist, bringt Feuer, Wasser oder Rufe mit in den Funk. Gleicher Spruch, gleiche Geräusche. */
  private hintergrund(f: Funkspruch): { feuer: boolean; wasser: boolean; rufe: Geraeusch | null } {
    const drin = f.hinter ? this.szene?.klang.drin ?? [] : []
    const rufe: Geraeusch[] = ['schrei1', 'schrei3', 'hilfe1', 'hilfe3', 'schrei2', 'hilfe4']
    return { feuer: drin.includes('feuer'), wasser: drin.includes('wasser') && f.hinter === 'brand', rufe: drin.includes('schreie') && f.klang % 5 < 3 ? rufe[f.klang % rufe.length]! : null }
  }

  /** Legt fest, wie es an der Einsatzstelle klingt. Gilt auch beim Nachhören in der Auswertung. */
  setzeSzene(klang: Klang, stellung: Stellung) { this.szene = { klang, stellung }; this.gespielt.clear() }

  /** Startet oder stoppt die Dauerkulisse bei dir draußen: Motor, Pumpe, Wasser, Menschen. */
  setzeUmgebung(an: boolean) {
    for (const q of this.umgebung) { try { q.stop() } catch { /* war schon zu Ende */ } }
    this.umgebung = []; this.laeuft = an && !!this.ctx && !!this.szene
    if (!this.laeuft) return
    const c = this.ctx!, { klang, stellung } = this.szene!
    this.naechstes = c.currentTime + 6 + Math.random() * 8
    for (const s of klang.draussen) void this.geraeusch(s).then((p) => {
      if (!p || !this.laeuft) return
      const q = c.createBufferSource(), g = c.createGain(), ort = c.createStereoPanner(), [pegel, seite] = PLATZ[s], l = GERAEUSCHE[s][3] / 1000
      q.buffer = p; q.loop = true; q.loopStart = SCHLEIFENRAND; q.loopEnd = SCHLEIFENRAND + l; ort.pan.value = seite
      g.gain.setValueAtTime(0, c.currentTime); g.gain.linearRampToValueAtTime(pegel * UMGEBUNG[stellung]!, c.currentTime + 2.5)
      q.connect(ort).connect(g).connect(this.umgebungsRegler); q.start(0, SCHLEIFENRAND + Math.random() * l); this.umgebung.push(q)
    })
  }

  /** Regelmäßig aufrufen: streut Martinshorn, Rufe, Säge, Glas und Ähnliches ein. */
  belebe() {
    if (!this.laeuft || !this.ctx || !this.szene || this.ctx.currentTime < this.naechstes) return
    const c = this.ctx, { klang, stellung } = this.szene
    this.naechstes = c.currentTime + ABSTAND[stellung]! * (0.6 + Math.random() * 0.8)
    // Das Martinshorn kommt höchstens dreimal, danach sind alle da
    const wahl = klang.einzeln.filter((g) => g !== 'horn' || (this.gespielt.get('horn') ?? 0) < 3)
    const am = Math.min(...wahl.map((g) => this.gespielt.get(g) ?? 0)), topf = wahl.filter((g) => (this.gespielt.get(g) ?? 0) <= am + 1)
    const g = topf[Math.floor(Math.random() * topf.length)]; if (!g) return
    this.gespielt.set(g, (this.gespielt.get(g) ?? 0) + 1)
    void this.geraeusch(g).then((p) => {
      if (!p || !this.laeuft) return
      const q = c.createBufferSource(), pegel = c.createGain(), fern = c.createBiquadFilter(), ort = c.createStereoPanner()
      q.buffer = p; q.playbackRate.value = g === 'horn' ? 1 : 0.94 + Math.random() * 0.12
      fern.type = 'lowpass'; fern.frequency.value = 2200 + Math.random() * 3200; ort.pan.value = Math.random() * 1.6 - 0.8
      pegel.gain.value = EINZELN[stellung]! * (0.6 + Math.random() * 0.4)
      q.connect(fern).connect(ort).connect(pegel).connect(this.umgebungsRegler); q.start(); this.umgebung.push(q)
      q.onended = () => { this.umgebung = this.umgebung.filter((x) => x !== q) }
    })
  }

  /** Spricht jemand, tritt die Umgebung zurück. Sprichst du selbst, noch mehr, damit deine Aufnahme klar wird. */
  duckeUmgebung(wer: 'niemand' | 'trupp' | 'du') { if (this.ctx) this.umgebungsRegler.gain.setTargetAtTime({ niemand: 1, trupp: 0.5, du: 0.2 }[wer], this.ctx.currentTime, 0.15) }
  stoppeAlles() { this.stoppeSpruch(); this.alarmton(false); this.setzeUmgebung(false) }
}

function kurve(f: (x: number) => number) { const k = new Float32Array(1025); for (let i = 0; i < 1025; i++) k[i] = f((i - 512) / 512); return k }
const rauschCache = new Map<number, AudioBuffer>()
function rauschen(c: BaseAudioContext, sek: number): AudioBuffer {
  const da = rauschCache.get(sek); if (da) return da
  const p = c.createBuffer(1, c.sampleRate * sek, c.sampleRate), d = p.getChannelData(0), z = folge(4242 + sek)
  for (let i = 0; i < d.length; i++) d[i] = z() * 2 - 1
  rauschCache.set(sek, p); return p
}

/**
 * Digitale Störung: Rahmen von 60 ms fallen aus oder wiederholen sich (metallisch). Kein Rauschen.
 * Wichtige Bausteine (Zahlen, Namen) bleiben unversehrt, außer sie sind maskiert. Was der Text als
 * verständlich zeigt, muss auch verständlich sein.
 */
export function gestoert(c: BaseAudioContext, p: AudioBuffer, stufe: number, maskiert: boolean, z: () => number, wichtig: boolean): AudioBuffer {
  if (!maskiert && wichtig) return p
  const neu = c.createBuffer(1, p.length, p.sampleRate), a = p.getChannelData(0), n = neu.getChannelData(0)
  const r = Math.floor(p.sampleRate * 0.06), rahmen = Math.ceil(p.length / r)
  for (let i = 0; i < rahmen; i++) {
    const w = z()
    let quelle = i, pegel = 1
    if (maskiert) { if (i < rahmen * 0.72) { pegel = i > 0 && i < rahmen * 0.3 && w < 0.4 ? 0.7 : 0; quelle = 1 } }
    else if (w < 0.07 * stufe) pegel = 0
    else if (w < 0.13 * stufe && i > 0) quelle = i - 1
    for (let k = 0; k < r && i * r + k < n.length; k++) {
      const rand = Math.min(1, k / 40, (r - k) / 40) // kurze Blende gegen Knacken
      const eben = quelle === i && pegel === 1
      n[i * r + k] = (a[quelle * r + k] ?? 0) * pegel * (eben ? 1 : rand)
    }
  }
  return neu
}
