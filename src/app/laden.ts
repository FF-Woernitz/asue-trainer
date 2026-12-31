import { create } from 'zustand'
import { Audio } from '../radio/audio'
import type { RufId } from '../radio/bausteine'
import { FWDV7, schwierigkeitFuer, type Schwierigkeit, type Timerart } from '../rules/regeln'
import type { Modus } from '../scoring/protokoll'
import { SZENARIEN, szenario } from '../sim/szenario'
import type { NachrichtArt, Rolle, SimEreignis } from '../sim/typen'
import { letzterDruck, type TafelAktion } from '../tafel/tafel'
import { bediene, funke, neueSitzung, ticke, type Sitzung } from './sitzung'
import { TOUR, tourSitzung } from './tour'
import { RUFNAMEN } from '../radio/bausteine'
import { Mikrofon, transkribiere, type Aufnahme } from './aufnahme'

export const audio = new Audio()
const mikrofon = new Mikrofon()

export interface Wahl { szenarioId: string; schwierigkeit: Schwierigkeit; rolle: Rolle; modus: Modus; seed: number; timer: Timerart; name: string; stimme: boolean }
export type Reiter = 'historie' | 'einsatzdaten' | 'truppdaten'
export type Blatt = { art: 'uebersicht' } | { art: 'trupp'; id: number; reiter: Reiter } | { art: 'fertig' }
/** Offene Druckeingabe auf der Seite eines Trupps */
export type Eingabe = { id: number; art: 'druck' | 'ende' } | null

interface Gesichert { sitzung: Sitzung; pause: boolean; ansicht: Ansicht; blatt: Blatt }
export const TEMPI = [1, 2, 5, 10] as const
export type Tempo = (typeof TEMPI)[number]
/** So lange bleibt die Uhr nach Funk oder Bedienung normal, damit Zeit zum Hören und Eintragen ist. */
const RUHE_MS = 8000
type Ansicht = 'start' | 'lage' | 'einsatz' | 'auswertung'

export interface Laden {
  ansicht: Ansicht
  wahl: Wahl
  thema: 'dunkel' | 'hell'
  lautstaerke: number
  tourGesehen: boolean
  sitzung: Sitzung | null
  pause: boolean
  /** So schnell läuft die Übungsuhr, solange nichts passiert. Nur im Modus Üben. */
  tempo: Tempo
  /** Die Uhr läuft gerade wirklich schneller. */
  schnell: boolean
  blatt: Blatt
  eingabe: Eingabe
  nurEigene: boolean
  funk: { an: RufId | 'gf'; art: NachrichtArt; bezug: RufId | null }
  spricht: boolean
  /** Eigene Funksprüche als Tonaufnahme, Schlüssel ist die Nummer im Protokoll. Bleibt nur im Speicher. */
  aufnahmen: Record<number, Aufnahme>
  mikrofonFehler: string | null
  funktextAn: boolean | null
  /** Kurze Rückmeldung am Funkgerät, z. B. „Kanal belegt“ */
  funkMeldung: string | null
  /** Kurze Notiz unten im Bild */
  notiz: string | null
  tour: number | null
  vorTour: Gesichert | null
  waehle: (w: Partial<Wahl>) => void
  setze: (z: Partial<Pick<Laden, 'ansicht' | 'blatt' | 'eingabe' | 'nurEigene' | 'funktextAn'>>) => void
  sage: (notiz: string) => void
  setzeThema: () => void
  setzeLautstaerke: (v: number) => void
  zurLage: () => void
  beginne: () => void
  pausiere: () => void
  setzeTempo: (t: Tempo) => void
  tafel: (a: TafelAktion) => string | undefined
  waehleFunk: (f: Partial<Laden['funk']>) => void
  taste: (an: boolean) => void
  beende: () => void
  neuStart: () => void
  tourSchritt: (n: number | null) => void
}

const merke = (k: string, v: unknown) => { try { localStorage.setItem(`asue-${k}`, JSON.stringify(v)) } catch { /* privater Modus */ } }
const lies = <T,>(k: string, sonst: T): T => { try { const v = localStorage.getItem(`asue-${k}`); return v ? (JSON.parse(v) as T) : sonst } catch { return sonst } }

const vorgabe: Wahl = { szenarioId: SZENARIEN[0]!.id, schwierigkeit: schwierigkeitFuer('Einsteiger'), rolle: 'asue', modus: 'ueben', seed: SZENARIEN[0]!.seed, timer: FWDV7.abfragetimer, name: '', stimme: false }
const gemerkt = lies<Partial<Wahl>>('wahl', {})
if (gemerkt.szenarioId && !SZENARIEN.some((s) => s.id === gemerkt.szenarioId)) delete gemerkt.szenarioId

/** Nur für die Browsertests: index.html?tempo=20 läuft immer schnell und ohne Ton. */
const testTempo = Math.min(60, Math.max(1, Number(new URLSearchParams(location.search).get('tempo')) || 1))
export const eigenerName = (w: Wahl) => w.name.trim() || 'Ich'

let meldungZeit: ReturnType<typeof setTimeout> | undefined, notizZeit: ReturnType<typeof setTimeout> | undefined

export const useLaden = create<Laden>()((set, get) => {
  const melde = (text: string) => { set({ funkMeldung: text }); clearTimeout(meldungZeit); meldungZeit = setTimeout(() => set({ funkMeldung: null }), 2600) }
  const klinge = (ev: SimEreignis[]) => {
    for (const e of ev) {
      if (e.typ === 'funk' && e.spruch.von !== 'du' && (get().sitzung?.protokoll.durchgang.modus === 'pruefung' || testTempo === 1)) void audio.spiele(e.spruch)
      if (e.typ === 'sperrton') { audio.sperrton(); melde('Kanal belegt. Warte, bis er frei ist.') }
      if (e.typ === 'zu_kurz') melde('Zu kurz gedrückt. Halte die Taste, während du sprichst.')
    }
  }
  const leere = () => { for (const a of Object.values(get().aufnahmen)) URL.revokeObjectURL(a.url); set({ aufnahmen: {}, mikrofonFehler: null }) }
  const nimm = (nr: number, a: Aufnahme) => set({ aufnahmen: { ...get().aufnahmen, [nr]: a } })
  let durchgang = 0
  let zuletzt = performance.now()
  /** Letzter Funk oder letzte Bedienung */
  let aktiv = -Infinity
  const gemerktesTempo = () => { const t = lies<Tempo>('tempo', 1); return TEMPI.includes(t) ? t : 1 }
  const vor = () => {
    const jetzt = performance.now(), dt = (jetzt - zuletzt) / 1000
    zuletzt = jetzt
    const { sitzung, pause, ansicht } = get()
    if (!sitzung || pause || ansicht !== 'einsatz') return
    const { sim } = sitzung, ueben = sitzung.protokoll.durchgang.modus === 'ueben' && !sim.steht
    if (sim.sendet || sim.nutzerSeit !== null) aktiv = jetzt
    // Vorgespult wird nur, was still ist. Entschieden wird allein nach dem, was der Übende hört und sieht, sonst verriete die Uhr etwas.
    const b = get().blatt, legtAn = b.art === 'trupp' && b.reiter === 'truppdaten' && sitzung.tafel.trupps.some((t) => t.id === b.id && t.status === 'bereit')
    const still = !sim.ende && !sim.offen.length && jetzt - aktiv > RUHE_MS && !get().eingabe && !legtAn && !sitzung.tafel.trupps.some((t) => t.alarm && !t.alarm.bestaetigt)
    const vorspulen = ueben && testTempo === 1 && get().tour === null && get().tempo > 1 && still
    const r = vorspulen ? spule(sitzung, dt * get().tempo) : { ...ticke(sitzung, dt * (ueben ? testTempo : 1)), ruhig: false }
    // Ein Mayday muss in 10 Sekunden bestätigt sein: Ab jetzt wieder normal, bis der Übende selbst umstellt
    set({ sitzung: r.sitzung, schnell: r.ruhig, ...(r.events.some((e) => e.typ === 'mayday') ? { tempo: 1 as Tempo } : {}) })
    // Nach einer Pause im Hintergrund nur den Spruch abspielen, der gerade noch läuft
    const nr = r.sitzung.sim.sendet?.nr
    klinge(r.events.filter((e) => e.typ !== 'funk' || e.spruch.nr === nr))
    audio.duckeUmgebung(get().spricht ? 'du' : r.sitzung.sim.sendet ? 'trupp' : 'niemand'); audio.belebe()
    audio.alarmton(r.sitzung.tafel.trupps.some((t) => t.alarm && !t.alarm.bestaetigt))
  }
  /** Rechnet in kleinen Schritten und hält beim ersten Funkspruch oder Alarm an, damit nichts davon übersprungen wird. */
  const spule = (von: Sitzung, sek: number) => {
    let sitzung = von
    for (let rest = sek; rest > 0; rest -= 0.25) {
      const r = ticke(sitzung, Math.min(0.25, rest)); sitzung = r.sitzung
      if (r.alarme || r.events.some((e) => e.typ === 'funk')) return { sitzung, events: r.events, ruhig: false }
    }
    return { sitzung, events: [] as SimEreignis[], ruhig: true }
  }
  const z0 = () => get().tour === null && mikrofon.offen
  setInterval(vor, 100)

  return {
    ansicht: 'start', wahl: { ...vorgabe, ...gemerkt }, thema: lies('thema', 'dunkel'), lautstaerke: lies('laut', 0.8), tourGesehen: lies('tour', false),
    sitzung: null, pause: false, tempo: gemerktesTempo(), schnell: false, blatt: { art: 'uebersicht' }, eingabe: null, nurEigene: false,
    funk: { an: 'at', art: 'druckabfrage', bezug: null }, spricht: false, funktextAn: null, funkMeldung: null, notiz: null, tour: null, vorTour: null, aufnahmen: {}, mikrofonFehler: null,

    waehle: (w) => { const wahl = { ...get().wahl, ...w }; if (w.szenarioId) wahl.seed = szenario(w.szenarioId).seed; set({ wahl }); merke('wahl', wahl) },
    setze: (z) => { aktiv = performance.now(); set(z) },
    sage: (notiz) => { set({ notiz }); clearTimeout(notizZeit); notizZeit = setTimeout(() => set({ notiz: null }), 2600) },
    setzeThema: () => { const thema = get().thema === 'dunkel' ? 'hell' : 'dunkel'; set({ thema }); merke('thema', thema) },
    setzeLautstaerke: (v) => { set({ lautstaerke: v }); audio.setzeLautstaerke(v); merke('laut', v) },
    zurLage: () => {
      const w = get().wahl
      const sitzung = neueSitzung({ szenario: szenario(w.szenarioId), schwierigkeit: w.schwierigkeit, profil: { ...FWDV7, abfragetimer: w.timer }, rolle: w.rolle, modus: w.modus, seed: w.seed })
      set({ sitzung, ansicht: 'lage', blatt: { art: 'uebersicht' }, eingabe: null, pause: false, tempo: gemerktesTempo(), schnell: false, nurEigene: false, funktextAn: null, funk: { an: 'at', art: 'druckabfrage', bezug: null }, spricht: false })
      audio.setzeLautstaerke(get().lautstaerke); audio.setzeSzene(szenario(w.szenarioId).klang, w.schwierigkeit.umgebung)
      void audio.starte()
      leere(); durchgang++
      if (w.stimme) void mikrofon.oeffne().then((fehler) => { if (fehler) set({ mikrofonFehler: fehler }); else if (!['lage', 'einsatz'].includes(get().ansicht)) mikrofon.schliesse() })
      else mikrofon.schliesse()
    },
    beginne: () => {
      const s = get().sitzung; if (!s) return
      zuletzt = aktiv = performance.now(); set({ ansicht: 'einsatz' })
      void audio.starte().then(() => { if (get().ansicht === 'einsatz') audio.setzeUmgebung(true) })
    },
    pausiere: () => {
      const s = get().sitzung; if (!s || s.protokoll.durchgang.modus === 'pruefung') return
      vor(); const pause = !get().pause
      set({ pause, spricht: false }); audio.pausiere(pause); zuletzt = performance.now()
    },
    setzeTempo: (tempo) => { vor(); aktiv = -Infinity; set({ tempo, schnell: false }); merke('tempo', tempo) },
    tafel: (a) => {
      const s = get().sitzung; if (!s) return
      aktiv = performance.now()
      const r = bediene(s, a); set({ sitzung: r.sitzung })
      return r.fehler
    },
    waehleFunk: (f) => {
      aktiv = performance.now()
      const alt = get().funk, neu = { ...alt, ...f }
      if (f.an && f.an !== alt.an) {
        const zumGf = (x: string) => x.startsWith('gf_') || x === 'neuer_sitr'
        if (f.an === 'gf' && !zumGf(neu.art)) { neu.art = get().sitzung?.sim.rolle === 'gf' ? 'neuer_sitr' : 'gf_stand'; neu.bezug = alt.an === 'gf' ? alt.bezug : alt.an }
        if (f.an !== 'gf' && zumGf(neu.art)) neu.art = 'druckabfrage'
      }
      set({ funk: neu })
    },
    taste: (an) => {
      vor()
      const { sitzung: s, funk, pause, spricht, ansicht } = get()
      if (!s || pause || ansicht !== 'einsatz' || an === spricht) return
      if (an) {
        const r = funke(s, { typ: 'taste_an' }); set({ sitzung: r.sitzung, spricht: r.sitzung.sim.nutzerSeit !== null }); klinge(r.events)
        if (r.sitzung.sim.nutzerSeit !== null) { audio.tasteAn(); audio.duckeUmgebung('du'); if (z0()) mikrofon.beginne() }
        return
      }
      const bezug = funk.bezug ?? undefined
      const wen = funk.an === 'gf' ? bezug : funk.an
      const tt = s.tafel.trupps.find((t) => wen && t.rufname === RUFNAMEN[wen])
      // „Verstanden“ nennt den Druck nur, wenn er zur letzten Meldung gehört. Sonst läse der Übende einen alten Wert zurück.
      const gemeldet = s.protokoll.eintraege.filter((e) => e.quelle === 'sim' && e.e.typ === 'funk' && e.e.spruch.von === wen).at(-1)
      const passt = gemeldet?.quelle === 'sim' && gemeldet.e.typ === 'funk' && !!gemeldet.e.spruch.werte && !!tt?.eintraege.some((e) => e.druck !== undefined && e.t >= gemeldet.t)
      const druck = (funk.art === 'gf_stand' || (funk.art === 'verstanden' && passt)) && tt && tt.status !== 'bereit' ? letzterDruck(tt) : null
      const r = funke(s, { typ: 'taste_los', nachricht: { an: funk.an, art: funk.art, druck, ...(bezug && (funk.an === 'gf' || funk.art === 'rettung') ? { bezug } : {}) } })
      set({ sitzung: r.sitzung, spricht: false }); klinge(r.events); audio.tasteLos()
      const meiner = r.events.find((e) => e.typ === 'funk' && e.spruch.von === 'du'), lauf = durchgang
      if (!z0()) return
      void mikrofon.beende().then(async (a) => {
        if (!a || !meiner || meiner.typ !== 'funk' || lauf !== durchgang) { if (a) URL.revokeObjectURL(a.url); return }
        const nr = meiner.spruch.nr; nimm(nr, a)
        const fertig = await transkribiere(a)
        if (lauf === durchgang) nimm(nr, fertig)
      })
    },
    beende: () => { audio.stoppeAlles(); mikrofon.schliesse(); audio.pausiere(false); set({ ansicht: 'auswertung', pause: false, spricht: false, eingabe: null }) },
    neuStart: () => { audio.stoppeAlles(); mikrofon.schliesse(); leere(); durchgang++; audio.pausiere(false); set({ ansicht: 'start', sitzung: null, pause: false, tour: null, vorTour: null }) },
    tourSchritt: (n) => {
      const z = get()
      if (n === null) {
        audio.stoppeAlles(); merke('tour', true)
        const v = z.vorTour
        set(v ? { ...v, tour: null, vorTour: null, tourGesehen: true, eingabe: null } : { ansicht: 'start', sitzung: null, tour: null, tourGesehen: true })
        if (v && v.ansicht === 'einsatz') { zuletzt = performance.now(); audio.setzeUmgebung(true); audio.pausiere(v.pause) }
        return
      }
      if (z.tour === null) {
        const vorTour = z.sitzung && z.ansicht === 'einsatz' ? { sitzung: z.sitzung, pause: true, ansicht: z.ansicht, blatt: z.blatt } : null
        audio.stoppeAlles(); audio.pausiere(false); void audio.starte(); zuletzt = performance.now()
        set({ vorTour, sitzung: tourSitzung(), ansicht: 'einsatz', pause: false, blatt: { art: 'uebersicht' }, eingabe: null, funk: { an: 'wt', art: 'druckabfrage', bezug: null }, funktextAn: true, nurEigene: false, spricht: false })
      }
      set({ tour: Math.max(0, Math.min(TOUR.length - 1, n)), blatt: { art: 'uebersicht' }, eingabe: null })
    },
  }
})
