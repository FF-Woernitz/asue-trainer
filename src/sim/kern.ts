import { alsText, b, RUFNAMEN, ziffern, type Baustein, type RufId } from '../radio/bausteine'
import { spruchDauer, type SprecherId } from '../radio/stimmen'
import { FUNKREGELN, rueckzugsdruck, SCHWIERIGKEIT, umkehrdruckVorZiel, type Regelprofil, type Schwierigkeit } from '../rules/regeln'
import { abgelesen, druckNach } from './luft'
import type { Bedingung, Phase, Szenario, SzenarioTrupp, Ueberraschung } from './szenario'
import type { Befehl, Funkauftrag, Funkspruch, Messwert, Nachricht, Rolle, SimEreignis, SimState, SimTrupp } from './typen'
import { waehle, wuerfle, zwischen } from './zufall'

const SCHRITT = 0.25
const MIN_TASTE = 0.5
const TAUSCHZEIT = 75
const W = SCHWIERIGKEIT.wirkung
/** Ab hier ist ein Funkauftrag die Antwort auf einen Ruf der ASÜ, */
const ANTWORT = 5
/** und ab hier darf er in ein laufendes Gespräch hinein: Mayday und der Eingriff des Gruppenführers dazu. */
const VORRANG = 8

/** Liest sich im Dialog als Meldung mit Drücken. Nur solche Meldungen können verstümmelt werden. */
const MIT_DRUCK = new Set(['anmelden', 'angeschlossen', 'getauscht', 'ziel', 'druck', 'rueckzug_ja', 'rueckzug_selbst', 'auftrag_fertig', 'draussen', 'restdruck', 'beim_trupp', 'funk_defekt'])
const DRIN: Phase[] = ['anmarsch', 'arbeit', 'notfall', 'rueckweg']
export const istDrin = (p: Phase) => DRIN.includes(p)

type Aus = SimEreignis[]
const finde = (s: SimState, id: RufId) => s.trupps.find((t) => t.id === id)
export const minDruck = (t: SimTrupp) => Math.min(...t.mitglieder.map((m) => m.druck))

function neuerTrupp(v: SzenarioTrupp, z: { rng: number }): SimTrupp {
  return {
    id: v.id, vorgabe: v, sicherheit: !!v.sicherheit, volumen: 6,
    mitglieder: v.mitglieder.map((m) => {
      const druck = m.startdruck + Math.floor(zwischen(z, 3, 7))
      return { name: m.name, druck, startdruck: druck, verbrauch: m.verbrauch * zwischen(z, 0.98, 1.03) }
    }),
    phase: 'wartet', phaseSeit: 0, anmeldung: v.reserve ? Infinity : v.anmeldung, gestartet: null,
    anmarschDauer: v.anmarsch.dauer, rueckweg: 0, startGemeldet: null, zielGemeldet: null, letzterDruck: 300,
    zielUngemeldet: false, letzte: null, ueberhoert: false, stumm: false, rufeOhneAntwort: 0,
    bleibt: 0, nurEinDruck: false, ablesefehler: false, zielVergessen: false, sicherUnklar: false, getrennt: false,
    rettet: null, versorgt: false, warnerGemeldet: false, grenzeGemeldet: false,
    letzterMayday: -Infinity, maydays: 0, maydayBestaetigt: false, gemeldet: false,
  }
}

export interface SimOptionen { szenario: Szenario; schwierigkeit: Schwierigkeit; profil: Regelprofil; rolle: Rolle; seed?: number }

export function neueSimulation(o: SimOptionen): SimState {
  const seed = o.seed ?? o.szenario.seed
  const z = { rng: seed }
  const fremdstufe = Math.max(o.schwierigkeit.fremdfunk, o.szenario.fremdfunk ?? 0) as 0 | 1 | 2
  const s: SimState = {
    szenarioId: o.szenario.id, seed, rolle: o.rolle, schwierigkeit: o.schwierigkeit, profil: o.profil,
    rng: 0, fremd: { rng: seed ^ 0x5f3759df, naechster: Infinity, stufe: fremdstufe },
    t: 0, takt: 0, steht: false,
    trupps: o.szenario.trupps.map((v) => neuerTrupp(v, z)),
    ereignisse: o.szenario.ereignisse.map((e) => ({ ...e })),
    stoerung: { stufe: 0, bis: 0 }, schlange: [], sendet: null, freiAb: 0, offen: [], wartetAuf: null, ruheBis: 0, nutzerSeit: null, nr: 0,
    letzterGf: null, frage: null, ersatzAngefordert: false, endeGeplant: false, ende: false,
  }
  const abstand = W.fremdfunkAbstandSek[fremdstufe]
  if (abstand) s.fremd.naechster = 40 + abstand * wuerfle(s.fremd)

  const einlagen: Ueberraschung[] = [...(o.szenario.einlagen ?? [])]
  const topf: Ueberraschung[] = ['flasche_schwach', 'ziel_vergessen', 'nur_ein_druck', 'ablesefehler', 'will_bleiben', 'gf_rueckfrage', 'namen_aehnlich', 'trupp_trennt_sich']
  if (o.rolle === 'gf') topf.splice(topf.indexOf('gf_rueckfrage'), 1)
  for (let i = 0; i < W.anzahlUeberraschungen[o.schwierigkeit.ueberraschungen]!; i++)
    einlagen.push(topf.splice(Math.floor(wuerfle(z) * topf.length), 1)[0]!)
  einlagen.forEach((e) => bereiteEinlageVor(s, e, z))
  s.rng = z.rng
  return s
}

function bereiteEinlageVor(s: SimState, e: Ueberraschung, z: { rng: number }) {
  const angriff = s.trupps.filter((t) => !t.sicherheit && !t.vorgabe.reserve)
  const t = waehle(z, angriff)
  switch (e) {
    case 'flasche_schwach': { const m = waehle(z, t.mitglieder); m.druck = m.startdruck = waehle(z, [242, 252, 261]); break }
    case 'ziel_vergessen': t.zielVergessen = true; break
    case 'nur_ein_druck': t.nurEinDruck = true; break
    case 'ablesefehler': t.ablesefehler = true; break
    case 'will_bleiben': t.bleibt = 1; break
    case 'gf_rueckfrage': s.ereignisse.push({ wenn: { zeit: Math.round(zwischen(z, 480, 1000)) }, typ: 'gf_frage', trupp: angriff[0]!.id }); break
    case 'namen_aehnlich': {
      const [a, c] = [angriff[0]!, angriff[1] ?? s.trupps.find((x) => x.sicherheit)!]
      a.mitglieder[1]!.name = 'Meinert'; c.mitglieder[1]!.name = 'Meinhard'; break
    }
    case 'trupp_trennt_sich': s.ereignisse.push({ wenn: { trupp: t.id, phase: 'arbeit', nach: 200 }, typ: 'trennen', trupp: t.id }); break
  }
}

// ---------------------------------------------------------------- Zeit

/** Kopiert nur, was sich ändern kann. Vorgaben, Profil und fertige Funksprüche bleiben geteilt. */
const kopiere = (s: SimState): SimState => ({
  ...s, fremd: { ...s.fremd }, stoerung: { ...s.stoerung }, schlange: [...s.schlange], offen: [...s.offen], ereignisse: [...s.ereignisse],
  trupps: s.trupps.map((t) => ({ ...t, mitglieder: t.mitglieder.map((m) => ({ ...m })) })),
})

/** Rechnet die Simulation um dt Sekunden weiter. Reine Funktion ohne Uhr und ohne Oberfläche. */
export function tick(alt: SimState, dt: number): { state: SimState; events: { t: number; e: SimEreignis }[] } {
  const s = kopiere(alt)
  const events: { t: number; e: SimEreignis }[] = []
  for (let rest = dt; rest > 1e-9; rest -= SCHRITT) {
    const aus: Aus = []
    schritt(s, Math.min(SCHRITT, rest), aus)
    for (const e of aus) events.push({ t: s.t, e })
  }
  return { state: s, events }
}

function schritt(s: SimState, dt: number, aus: Aus) {
  s.takt += dt
  if (!s.steht && !s.ende) {
    const vorher = Math.floor(s.t / 10)
    s.t += dt
    for (const t of s.trupps) { verbrauche(s, t, dt, aus); verhalten(s, t, aus) }
    if (Math.floor(s.t / 10) !== vorher)
      for (const t of s.trupps) if (istDrin(t.phase)) aus.push({ typ: 'wahr', trupp: t.id, druck: minDruck(t) })
    ereignisse(s, aus)
    fremdfunk(s)
    pruefeEnde(s)
  }
  kanal(s, aus)
}

const seit = (s: SimState, t: SimTrupp) => s.t - t.phaseSeit

function wechsle(s: SimState, t: SimTrupp, phase: Phase, aus: Aus) {
  const war = sitrBereit(s)
  t.phase = phase; t.phaseSeit = s.t
  aus.push({ typ: 'phase', trupp: t.id, phase, druck: minDruck(t) })
  const ist = sitrBereit(s)
  const jemandDrin = s.trupps.some((x) => istDrin(x.phase))
  if (war && !ist && jemandDrin) aus.push({ typ: 'kein_sitr' })
  if (!war && ist && s.ersatzAngefordert) aus.push({ typ: 'sitr_wieder_da', trupp: t.id })
}
const sitrBereit = (s: SimState) => s.trupps.some((t) => t.sicherheit && t.phase === 'angemeldet')

function verbrauche(s: SimState, t: SimTrupp, dt: number, aus: Aus) {
  if (!istDrin(t.phase) || t.versorgt) return
  const last = t.phase === 'anmarsch' ? t.vorgabe.anmarsch.last : t.phase === 'arbeit' ? t.vorgabe.arbeit.last : t.phase === 'notfall' ? 0.7 : 0.95
  for (const m of t.mitglieder) {
    const vor = m.druck
    m.druck = druckNach(m.druck, m.verbrauch, last, t.volumen, dt)
    if (vor > 0 && m.druck === 0) aus.push({ typ: 'luft_leer', trupp: t.id })
  }
  // Grenze aus den gemeldeten Drücken. Nur die Auswertung liest dieses Ereignis.
  if (!t.grenzeGemeldet && t.startGemeldet !== null && (t.phase === 'anmarsch' || t.phase === 'arbeit')) {
    const g = grenzdruck(s, t)
    if (minDruck(t) < g.druck) { t.grenzeGemeldet = true; aus.push({ typ: 'grenze', trupp: t.id, art: g.art, druck: g.druck }) }
  }
}

function grenzdruck(s: SimState, t: SimTrupp): { druck: number; art: 'rueckzug' | 'umkehr' } {
  return t.zielGemeldet !== null
    ? { druck: rueckzugsdruck(t.startGemeldet!, t.zielGemeldet, s.profil), art: 'rueckzug' }
    : { druck: umkehrdruckVorZiel(t.startGemeldet!, s.profil), art: 'umkehr' }
}

function erfuellt(s: SimState, w: Bedingung): boolean {
  if (w.zeit !== undefined && s.t < w.zeit) return false
  if (w.trupp) {
    const t = finde(s, w.trupp)
    if (!t) return false
    if (w.phase) {
      const folge: Phase[] = ['wartet', 'angemeldet', 'anmarsch', 'arbeit', 'rueckweg', 'draussen']
      // „nach“ beim Anmarsch zählt ab dem Anschließen, auch wenn der Trupp schon weiter ist
      if (w.phase === 'anmarsch') { if (t.gestartet === null || s.t - t.gestartet < (w.nach ?? 0)) return false }
      else if (folge.indexOf(t.phase) < folge.indexOf(w.phase) || (t.phase === w.phase && seit(s, t) < (w.nach ?? 0))) return false
    }
    if (w.druckUnter !== undefined && minDruck(t) >= w.druckUnter) return false
  }
  return true
}

function verhalten(s: SimState, t: SimTrupp, aus: Aus) {
  const v = t.vorgabe
  switch (t.phase) {
    case 'wartet':
      if (s.t >= t.anmeldung) { wechsle(s, t, 'angemeldet', aus); sage(s, t.id, 'anmelden', 0, 1) }
      break
    case 'tausch':
      if (seit(s, t) >= TAUSCHZEIT) {
        for (const m of t.mitglieder) m.druck = m.startdruck = 300
        t.startGemeldet = null; t.grenzeGemeldet = false; t.gestartet = null
        wechsle(s, t, 'angemeldet', aus); sage(s, t.id, 'getauscht', 1, 2)
      }
      break
    case 'angemeldet': {
      if (t.sicherheit || !v.start) break
      const frisch = t.letzte?.art === 'getauscht' ? seit(s, t) > 30 : true
      // Erst anmelden, dann anschließen: Der Trupp wartet, bis seine Anmeldung durch ist
      if (t.letzte && frisch && erfuellt(s, v.start)) losgehen(s, t, aus)
      break
    }
    case 'anmarsch': {
      if (seit(s, t) >= t.anmarschDauer) {
        wechsle(s, t, 'arbeit', aus)
        t.zielGemeldet = Math.min(...t.mitglieder.map((m) => abgelesen(m.druck)))
        if (t.rettet) sage(s, t.id, 'beim_trupp', 0, 3)
        else if (t.zielVergessen) t.zielUngemeldet = true
        else sage(s, t.id, 'ziel', 1, 3)
      } else if (t.startGemeldet !== null && !t.rettet && minDruck(t) < umkehrdruckVorZiel(t.startGemeldet, s.profil) - 15) raus(s, t, 'rueckzug_selbst', aus)
      break
    }
    case 'arbeit': {
      if (t.rettet) { rette(s, t, aus); break }
      const d = minDruck(t)
      const rz = rueckzugsdruck(t.startGemeldet ?? 300, t.zielGemeldet ?? 300, s.profil)
      if (d <= s.profil.restdruckwarner) { t.warnerGemeldet = true; raus(s, t, 'restdruck', aus) }
      // Der Trupp merkt selbst, dass es Zeit ist, aber deutlich zu spät. Rechtzeitig holt ihn nur die ASÜ.
      else if (d < rz - 20) raus(s, t, 'rueckzug_selbst', aus)
      else if (v.arbeit.dauer && seit(s, t) >= v.arbeit.dauer) raus(s, t, 'auftrag_fertig', aus)
      break
    }
    case 'notfall':
      // Er ruft, bis ihn jemand bestätigt oder der Sicherheitstrupp bei ihm ist
      if (!t.maydayBestaetigt && !t.versorgt && s.t - t.letzterMayday > 28 && !s.schlange.some((a) => a.von === t.id && a.art === 'mayday')) {
        t.letzterMayday = s.t; t.maydays++; sage(s, t.id, 'mayday', 0, 9)
      }
      if (!t.gemeldet && seit(s, t) > 120 && s.rolle === 'asue') {
        t.gemeldet = true; aus.push({ typ: 'mayday_gemeldet', trupp: t.id, selbst: true })
        sage(s, 'gf', 'gf_mayday_selbst', 0, 8); schickeRettung(s, t)
      }
      break
    case 'rueckweg':
      if (minDruck(t) <= s.profil.restdruckwarner) t.warnerGemeldet = true
      if (seit(s, t) >= t.rueckweg) { wechsle(s, t, 'draussen', aus); t.stumm = false; t.getrennt = false; sage(s, t.id, 'draussen', 2, 2) }
      break
    case 'draussen': break
  }
  if (t.stumm && !t.gemeldet && s.t - t.letzterMayday > 420 && istDrin(t.phase) && s.rolle === 'asue') {
    t.gemeldet = true; aus.push({ typ: 'stumm_gemeldet', trupp: t.id, selbst: true })
    sage(s, 'gf', 'gf_keine_antwort_ok', 0, 5); schickeRettung(s, t)
  }
}

function losgehen(s: SimState, t: SimTrupp, aus: Aus) {
  t.gestartet = s.t
  t.startGemeldet = Math.min(...t.mitglieder.map((m) => abgelesen(m.druck)))
  wechsle(s, t, 'anmarsch', aus)
  sage(s, t.id, 'angeschlossen', 0, t.rettet ? 6 : 3)
}

function raus(s: SimState, t: SimTrupp, meldung: string | null, aus: Aus) {
  const hin = t.phase === 'anmarsch' ? seit(s, t) : t.anmarschDauer
  t.rueckweg = Math.max(20, hin * 0.92)
  s.offen = s.offen.filter((o) => o.f.von !== t.id || o.f.art !== 'mayday')
  wechsle(s, t, 'rueckweg', aus)
  if (meldung) sage(s, t.id, meldung, 0, 4)
}

function schickeRettung(s: SimState, opfer: SimTrupp) {
  const si = s.trupps.find((t) => t.sicherheit && t.phase === 'angemeldet')
  if (!si) return
  si.rettet = opfer.id
  si.anmarschDauer = Math.max(60, opfer.anmarschDauer * 0.7)
  s.schlange.push({ von: si.id, art: '_los', faellig: s.takt + 14, prio: 7 })
}

function rette(s: SimState, t: SimTrupp, aus: Aus) {
  const o = finde(s, t.rettet!)!
  if (o.phase === 'draussen') { if (seit(s, t) > 5) raus(s, t, 'rueckzug_selbst', aus); return }
  if (o.phase === 'notfall') {
    o.versorgt = true // Rettungsset des Sicherheitstrupps
    if (seit(s, t) > 110) { raus(s, o, null, aus); raus(s, t, 'rueckzug_selbst', aus) }
  } else if (o.stumm) {
    if (seit(s, t) > 30) { o.stumm = false; if (o.phase !== 'rueckweg') raus(s, o, null, aus); sage(s, o.id, 'funk_defekt', 0, 5); raus(s, t, 'rueckzug_selbst', aus) }
  } else if (seit(s, t) > 30) raus(s, t, 'rueckzug_selbst', aus)
}

function ereignisse(s: SimState, aus: Aus) {
  s.ereignisse = s.ereignisse.filter((e) => {
    if (!erfuellt(s, e.wenn)) return true
    const t = e.trupp ? finde(s, e.trupp) : undefined
    switch (e.typ) {
      case 'funkstoerung': s.stoerung = { stufe: e.stufe ?? 1, bis: s.t + (e.dauer ?? 60) }; break
      case 'meldung': if (t && t.phase === 'arbeit' && !t.stumm) { if (e.ort) t.vorgabe = { ...t.vorgabe, ort: e.ort }; sage(s, t.id, 'meldung', 0, 3, { satz: e.text }) } break
      case 'gf_frage': if (s.rolle === 'asue' && t && istDrin(t.phase) && !s.frage) sage(s, 'gf', 'gf_frage', 0, 2, { bezug: t.id }); break
      case 'trennen': if (t && t.phase === 'arbeit') { t.getrennt = true; sage(s, t.id, 'getrennt', 0, 4) } break
      case 'stumm':
        // Nur wenn der Trupp noch arbeitet, sonst ist die Lage schon vorbei
        if (t && t.phase === 'arbeit') { t.stumm = true; t.letzterMayday = s.t; s.schlange = s.schlange.filter((a) => a.von !== t.id); aus.push({ typ: 'stumm', trupp: t.id }) }
        break
      case 'mayday':
        if (t && (t.phase === 'arbeit' || t.phase === 'anmarsch')) { wechsle(s, t, 'notfall', aus); s.schlange = s.schlange.filter((a) => a.von !== t.id && a.von !== 'fremd'); s.offen = s.offen.filter((o) => o.f.von !== t.id) }
        break
    }
    return false
  })
}

const FREMDSAETZE = ['f_wasser', 'f_strom', 'f_druck', 'f_hydrant', 'f_rettung', 'f_nachbar', 'f_luefter']
function fremdfunk(s: SimState) {
  if (s.t < s.fremd.naechster) return
  const abstand = W.fremdfunkAbstandSek[s.fremd.stufe]
  if (!abstand) return
  s.fremd.naechster = s.t + zwischen(s.fremd, abstand * 0.6, abstand * 1.4)
  if (s.trupps.some((t) => t.phase === 'notfall') || s.schlange.some((a) => a.von === 'fremd')) return // Funkruhe, oder der letzte wartet noch
  sage(s, 'fremd', 'fremd', 0, 0, { satz: waehle(s.fremd, FREMDSAETZE) })
}

function pruefeEnde(s: SimState) {
  if (s.endeGeplant || s.schlange.length || s.sendet || s.offen.length || s.wartetAuf) return
  const war = s.trupps.some((t) => t.phase === 'draussen')
  const fertig = s.trupps.every((t) => t.phase === 'draussen' || (t.phase === 'angemeldet' && t.sicherheit) || (t.vorgabe.reserve && t.phase === 'wartet'))
  if (war && fertig) { s.endeGeplant = true; sage(s, 'gf', 'gf_ende', 6, 1) }
}

// ---------------------------------------------------------------- Funk

function sage(s: SimState, von: Funkauftrag['von'], art: string, verzug: number, prio: number, mehr: Partial<Funkauftrag> = {}) {
  s.schlange.push({ von, art, faellig: s.takt + verzug, prio, ...mehr })
}

/** Zu lange gewartet: Was inzwischen überholt ist, sagt der Trupp nicht mehr. */
function ueberholt(s: SimState, a: Funkauftrag): boolean {
  const p = finde(s, a.von as RufId)?.phase
  if (['ziel', 'meldung', 'getrennt'].includes(a.art)) return p !== 'arbeit'
  return ['rueckzug_selbst', 'auftrag_fertig', 'restdruck'].includes(a.art) && p === 'draussen'
}

/**
 * Es läuft immer nur ein Gespräch. Wer eine Antwort will („Kommen“), behält den Kanal, bis die ASÜ geantwortet hat.
 * Ruft die ASÜ jemanden, gehört der Kanal dem Gerufenen. Nur ein Mayday darf dazwischen.
 */
function naechster(s: SimState): Funkauftrag | null {
  s.schlange = s.schlange.filter((a) => !ueberholt(s, a))
  const offen = s.offen.at(-1), gespraech = s.wartetAuf?.von ?? offen?.f.von ?? null
  const faellig = s.schlange.filter((a) => a.faellig <= s.takt)
  const eigene = (a: Funkauftrag) => faellig.filter((x) => x.von === a.von && x.prio < ANTWORT)
  const darf = (a: Funkauftrag) => {
    if (a.art === '_los' || a.prio >= VORRANG) return true
    if (a.prio < ANTWORT && eigene(a)[0] !== a) return false // eigene Meldungen der Reihe nach
    if (gespraech === null) return s.takt >= s.ruheBis
    // Eine neue Meldung derselben Station kommt erst, wenn sie ohnehin wieder rufen würde
    return a.von === gespraech && (a.prio >= ANTWORT || (!s.wartetAuf && s.takt >= offen!.ab))
  }
  const rang = (a: Funkauftrag) => (a.prio < ANTWORT ? Math.max(...eigene(a).map((x) => x.prio)) : a.prio)
  let bester: Funkauftrag | null = null
  for (const a of faellig) if (darf(a) && (!bester || rang(a) > rang(bester) || (rang(a) === rang(bester) && a.faellig < bester.faellig))) bester = a
  if (bester) s.schlange = s.schlange.filter((a) => a !== bester)
  return bester
}

function sende(s: SimState, f: Funkspruch, aus: Aus) {
  const bis = s.takt + f.dauer
  s.sendet = { nr: f.nr, von: f.von, bis, art: f.art }
  aus.push({ typ: 'funk', spruch: f })
  if (s.wartetAuf?.von === f.von) s.wartetAuf = null
  s.offen = s.offen.filter((o) => o.f.von !== f.von)
  // „Kommen“ verlangt eine Antwort. Der Mayday wiederholt sich nach eigener Regel.
  if (f.teile.at(-1)?.k === 'kommen') s.offen.push({ f, ab: f.art === 'mayday' ? Infinity : bis + FUNKREGELN.rueckrufSek })
  else s.ruheBis = bis + FUNKREGELN.gespraechspauseSek
}

/** Keine Antwort bekommen: Die Station ruft noch einmal, mit denselben Werten. */
function rufeErneut(s: SimState, aus: Aus) {
  const o = s.offen.at(-1)
  if (!o || s.wartetAuf || s.steht || s.takt < o.ab) return
  const t = finde(s, o.f.von as RufId)
  if (t?.stumm) { s.offen = s.offen.filter((x) => x !== o); return }
  const f: Funkspruch = { ...o.f, nr: ++s.nr, erneut: o.f.nr }
  if (t) t.letzte = f
  else s.letzterGf = f
  sende(s, f, aus)
}

function kanal(s: SimState, aus: Aus) {
  if (s.sendet && s.takt >= s.sendet.bis) {
    if (s.sendet.art === 'gf_ende') { s.ende = true; aus.push({ typ: 'einsatzende' }) }
    s.sendet = null; s.freiAb = s.takt + 0.8
  }
  if (s.sendet || s.nutzerSeit !== null || s.takt < s.freiAb) return
  if (s.wartetAuf && s.takt > s.wartetAuf.bis) s.wartetAuf = null
  const a = naechster(s)
  if (!a) return rufeErneut(s, aus)
  if (a.art === '_los') { const t = finde(s, a.von as RufId); if (t?.phase === 'angemeldet') losgehen(s, t, aus); return }
  const f = baue(s, a)
  if (!f) return
  sende(s, f, aus)
  if (a.art === 'mayday') aus.push({ typ: 'mayday', trupp: a.von as RufId, nr: f.nr, ende: s.t + f.dauer })
  if (a.art === 'getrennt') aus.push({ typ: 'getrennt', trupp: a.von as RufId, nr: f.nr })
  if (a.art === 'gf_frage') { s.frage = { bezug: a.bezug!, nr: f.nr }; aus.push({ typ: 'frage', nr: f.nr, bezug: a.bezug! }) }
}

function messe(t: SimTrupp): Messwert[] { return t.mitglieder.map((m) => ({ name: m.name, druck: abgelesen(m.druck) })) }
const nenne = (w: Messwert[]) => w.flatMap((x) => [b(`name_${x.name}`), b(`zahl_${x.druck}`)])

/** Der ganze Funkspruch noch einmal, nichts verschluckt. Die Drücke kommen zur Sicherheit Ziffer für Ziffer. */
function mitZiffern(teile: Baustein[], werte: Messwert[]): Baustein[] {
  const druckteil = (x: Baustein) => /^(name|zahl|ziffer)_/.test(x.k)
  const von = teile.findIndex((x) => x.k.startsWith('name_')), klar = teile.map((x) => ({ k: x.k }))
  if (von < 0) return klar // Der Mayday nennt keine Namen
  return [...klar.slice(0, von), ...werte.flatMap((w) => [b(`name_${w.name}`), ...ziffern(w.druck)]), ...klar.slice(teile.findLastIndex(druckteil) + 1)]
}

function baue(s: SimState, a: Funkauftrag): Funkspruch | null {
  if (a.von === 'fremd') return spruch(s, 'fremd', 'gf', 'fremd', [b(a.satz!)])
  if (a.von === 'gf') return baueGf(s, a)
  const t = finde(s, a.von)!
  if (t.stumm) return null
  let werte: Messwert[] | undefined, unklar = false
  const kopf = b(`ruf_${t.id}`), hier = b(`hier_${t.id}`), schluss = [b('bar'), b('kommen')]
  let teile: Baustein[]

  if (MIT_DRUCK.has(a.art)) {
    werte = a.art === 'angeschlossen' ? t.mitglieder.map((m) => ({ name: m.name, druck: abgelesen(m.startdruck) })) : messe(t)
    if (a.art === 'ziel' || (a.art === 'druck' && t.zielUngemeldet)) t.zielGemeldet = Math.min(...werte.map((w) => w.druck))
    if (a.art === 'druck' && t.nurEinDruck) { t.nurEinDruck = false; werte = [werte.reduce((x, y) => (x.druck > y.druck ? x : y))]; unklar = true }
    else if (a.art === 'druck' && t.ablesefehler && Math.min(...werte.map((w) => w.druck)) < 250) {
      t.ablesefehler = false; unklar = true
      werte = werte.map((w) => ({ ...w, druck: Math.min(290, Math.max(w.druck, t.letzterDruck + 20)) }))
    }
  }
  const p = werte ? nenne(werte) : []
  switch (a.art) {
    case 'anmelden': case 'getauscht': case 'restdruck': case 'rueckzug_selbst': case 'auftrag_fertig': case 'draussen': case 'funk_defekt': case 'beim_trupp':
      teile = [kopf, b(a.art), ...p, ...schluss]; break
    case 'angeschlossen':
      teile = [kopf, b('angeschlossen'), ...p, b('bar'), b(t.rettet ? 'weiter_rettung' : t.vorgabe.abloesung ? (t.vorgabe.ort === 'tg' ? 'abloesung' : 'abloesung_vor') : `weiter_${t.vorgabe.ort}`), b('kommen')]; break
    case 'ziel': teile = [kopf, b('ziel'), ...p, ...schluss]; break
    case 'druck':
      teile = [hier, ...(t.zielUngemeldet ? [b('ziel')] : []), ...p, ...schluss]
      break
    case 'rueckzug_ja': teile = [hier, b('rueckzug_ja'), ...p, ...schluss]; break
    case 'wiederholung': {
      const l = t.letzte
      if (!l) teile = [hier, b(lagesatz(t)), b('kommen')]
      else if (l.werte) {
        // Bei Ablesefehler oder fehlendem Wert schaut der Trupp noch einmal richtig nach
        werte = l.unklar ? (l.art === 'druck' ? messe(t) : l.werte) : l.werte
        teile = mitZiffern(l.teile, werte)
      } else teile = l.teile.map((x) => ({ k: x.k }))
      break
    }
    case 'mayday':
      werte = messe(t)
      teile = [b('mayday3'), hier, b(`not_ort_${t.vorgabe.ort}`), b('not_lage'), b('noch'), b(`zahl_${Math.min(...werte.map((w) => w.druck))}`), b('bar'), b('mayday'), b('kommen')]; break
    case 'lage': teile = [hier, ...(t.zielUngemeldet ? [b('ziel')] : []), b(lagesatz(t)), b(t.phase === 'notfall' ? 'ende' : 'kommen')]; break
    case 'meldung': teile = [kopf, b(a.satz!), b('kommen')]; break
    case 'getrennt': teile = [kopf, b(a.art), b('kommen')]; break
    case 'verstanden': teile = [hier, b('verstanden'), b('ende')]; break
    case 'bleiben': case 'zusammen': case 'tauschen': teile = [hier, b(a.art), b(a.art === 'bleiben' ? 'kommen' : 'ende')]; break
    default: throw new Error(`Unbekannte Meldung ${a.art}`)
  }

  const stufe = a.art === 'mayday' ? 0 : aktuelleStoerung(s, t)
  if (werte && MIT_DRUCK.has(a.art) && !unklar && (t.sicherUnklar || wuerfle(s) < W.unklarWahrscheinlichkeit[stufe]!)) {
    const zahlen = teile.map((x, i) => (x.k.startsWith('zahl_') ? i : -1)).filter((i) => i >= 0)
    teile[t.sicherUnklar ? zahlen.at(-1)! : waehle(s, zahlen)]!.maskiert = true
    t.sicherUnklar = false
    unklar = true
  }
  if (a.art === 'ziel' || (t.zielUngemeldet && (a.art === 'druck' || a.art === 'lage'))) t.zielUngemeldet = false
  if (werte) t.letzterDruck = Math.min(...werte.map((w) => w.druck))
  const f = spruch(s, t.id, 'du', a.art, teile, a.art === 'wiederholung' ? 0 : stufe)
  if (werte) f.werte = werte
  if (unklar) f.unklar = true
  if (t.phase === 'notfall') f.notsignal = true
  if (istDrin(t.phase)) f.hinter = t.vorgabe.taetigkeit
  if (t.warnerGemeldet && istDrin(t.phase)) f.warner = true
  t.letzte = f
  return f
}

function lagesatz(t: SimTrupp): string {
  if (t.phase === 'notfall') return 'lage_not'
  if (t.phase === 'rueckweg') return t.rettet ? 'lage_rettung' : 'lage_rueckweg'
  if (t.phase === 'draussen') return 'lage_draussen'
  if (t.phase === 'anmarsch') return 'lage_weg'
  if (t.phase === 'arbeit') return t.rettet ? 'lage_rettung' : t.vorgabe.taetigkeit === 'brand' ? 'lage_brand' : 'lage_suche'
  return 'lage_bereit'
}

function baueGf(s: SimState, a: Funkauftrag): Funkspruch {
  let teile: Baustein[]
  if (a.art === 'gf_frage') teile = [b('gf_ruf'), b(`gf_dauer_${a.bezug}`), b('kommen')]
  else if (a.art === 'gf_wdh' && s.letzterGf) teile = s.letzterGf.teile.map((x) => ({ k: x.k }))
  else if (a.art === 'gf_wdh') teile = [b('gf_hier'), b('gf_stand'), b('kommen')]
  else if (a.art === 'gf_verstanden') teile = [b('gf_hier'), b('verstanden'), b('ende')]
  else if (a.art === 'gf_stellt') teile = [b('gf_hier'), b('verstanden'), b(`gf_stellt_${a.bezug}`), b('ende')]
  else if (a.art === 'gf_mayday_selbst') teile = [b('gf_ruf'), b(a.art), b('ende')]
  else teile = [b('gf_hier'), b(a.art), b(a.art === 'gf_silbe' ? 'kommen' : 'ende')]
  const f = spruch(s, 'gf', 'du', a.art, teile)
  if (a.bezug) f.bezug = a.bezug
  s.letzterGf = f
  return f
}

function aktuelleStoerung(s: SimState, t: SimTrupp): 0 | 1 | 2 {
  const grund = s.schwierigkeit.stoerungen
  // Vor dem Gebäude ist der Funk immer gut
  if (!istDrin(t.phase)) return 0
  return Math.max(grund, s.t < s.stoerung.bis ? s.stoerung.stufe : 0) as 0 | 1 | 2
}

function spruch(s: SimState, von: Exclude<SprecherId, 'du'>, an: SprecherId, art: string, teile: Baustein[], stufe: 0 | 1 | 2 = 0): Funkspruch {
  const spanne = W.lautstaerkeDb[s.schwierigkeit.lautstaerke]!
  return {
    nr: ++s.nr, von, an, art, teile, text: alsText(teile), dauer: spruchDauer(von, teile), stufe,
    db: art === 'mayday' ? 0 : Math.round(zwischen(s, -spanne, spanne)), klang: Math.floor(wuerfle(s) * 1e9),
  }
}

// ---------------------------------------------------------------- Befehle des Übenden

export function befehl(alt: SimState, x: Befehl): { state: SimState; events: { t: number; e: SimEreignis }[] } {
  const s = kopiere(alt)
  const aus: Aus = []
  if (x.typ === 'taste_an') {
    if (s.sendet || s.takt < s.freiAb - 0.5) aus.push({ typ: 'sperrton' })
    else s.nutzerSeit = s.takt
  } else if (s.nutzerSeit !== null) {
    const gehalten = s.takt - s.nutzerSeit
    s.nutzerSeit = null; s.freiAb = s.takt + 0.6
    if (gehalten < MIN_TASTE) aus.push({ typ: 'zu_kurz' })
    else empfange(s, x.nachricht, gehalten, aus)
  }
  return { state: s, events: aus.map((e) => ({ t: s.t, e })) }
}

export function nachrichtText(n: Nachricht): string {
  const ruf = (id: RufId | 'gf') => (id === 'gf' ? 'Gruppenführer' : RUFNAMEN[id].replace(/^z/, 'Z'))
  const bez = n.bezug ? ruf(n.bezug) : ''
  const kopf = `${ruf(n.an)} von Atemschutzüberwachung,`
  switch (n.art) {
    case 'druckabfrage': return `${kopf} Druckabfrage, kommen.`
    case 'verstanden': return n.druck != null ? `Verstanden, niedrigster Druck ${n.druck}, Ende.` : 'Verstanden, Ende.'
    case 'wiederholen': return `${kopf} bitte wiederholen, kommen.`
    case 'lage': return `${kopf} wie ist eure Lage? Kommen.`
    case 'rueckzug': return `${kopf} Rückzug antreten, kommen.`
    case 'mayday_bestaetigt': return `${kopf} Mayday verstanden, Hilfe kommt. Bleibt am Funk, kommen.`
    case 'tauschen': return `${kopf} Druck zu niedrig, Flaschen tauschen, kommen.`
    case 'zusammenbleiben': return `${kopf} Trupp bleibt zusammen, kommen.`
    case 'rettung': return `${kopf} zur Rettung vorgehen, ${bez}, kommen.`
    case 'neuer_sitr': return 'Bereitstellung von Atemschutzüberwachung, neuen Sicherheitstrupp stellen, kommen.'
    case 'gf_stand': return `${kopf} Stand ${bez}${n.druck != null ? `, niedrigster Druck ${n.druck}` : ''}, kommen.`
    case 'gf_rueckzug': return `${kopf} ${bez} tritt den Rückzug an, kommen.`
    case 'gf_keine_antwort': return `${kopf} ${bez} antwortet nicht, kommen.`
    case 'gf_mayday': return `${kopf} Mayday vom ${bez}, kommen.`
    case 'gf_sitr_fehlt': return `${kopf} kein Sicherheitstrupp in Bereitstellung, kommen.`
  }
}

function empfange(s: SimState, n: Nachricht, dauer: number, aus: Aus) {
  const text = nachrichtText(n)
  aus.push({ typ: 'funk', nachricht: n, spruch: { nr: ++s.nr, von: 'du', an: n.an, art: n.art, teile: [], text, dauer, stufe: 0, db: 0, klang: 0, ...(n.bezug ? { bezug: n.bezug } : {}) } })
  s.wartetAuf = n.art === 'verstanden' ? null : { von: n.an, bis: s.takt + FUNKREGELN.antwortWartenSek }
  if (n.art === 'verstanden') s.ruheBis = s.takt + FUNKREGELN.gespraechspauseSek
  // Jede Antwort an die Station beendet ihr Rufen, nur ein Mayday muss ausdrücklich bestätigt sein
  const beantwortet = () => { s.offen = s.offen.filter((o) => o.f.von !== n.an || (o.f.art === 'mayday' && n.art !== 'mayday_bestaetigt')) }
  if (n.an === 'gf') { beantwortet(); return empfangeGf(s, n, aus) }
  const t = finde(s, n.an)
  if (!t || t.phase === 'wartet') return
  if (t.stumm) { if (n.art !== 'verstanden') t.rufeOhneAntwort++; return }
  if (n.art === 'verstanden') return beantwortet()
  const verzug = zwischen(s, 1.5, 4)
  // Mayday, Rückzug und Rettung werden immer gehört, sonst wäre die Aufgabe Glückssache
  const wichtig = ['mayday_bestaetigt', 'rueckzug', 'rettung', 'wiederholen'].includes(n.art)
  if (!wichtig && !t.ueberhoert && istDrin(t.phase) && !s.steht && wuerfle(s) < W.keineAntwortWahrscheinlichkeit[aktuelleStoerung(s, t)]!) { t.ueberhoert = true; return }
  t.ueberhoert = false; beantwortet()
  switch (n.art) {
    case 'druckabfrage': sage(s, t.id, t.phase === 'draussen' ? 'draussen' : 'druck', verzug, 5); break
    case 'wiederholen': sage(s, t.id, 'wiederholung', verzug, 6); break
    case 'lage': sage(s, t.id, 'lage', verzug, 5); break
    case 'rueckzug':
      if (t.phase === 'anmarsch' || t.phase === 'arbeit') {
        if (t.bleibt > 0) { t.bleibt--; sage(s, t.id, 'bleiben', verzug, 5) }
        else { raus(s, t, null, aus); sage(s, t.id, 'rueckzug_ja', verzug, 5) }
      } else sage(s, t.id, t.phase === 'notfall' ? 'lage' : 'verstanden', verzug, 5)
      break
    case 'mayday_bestaetigt':
      if (t.phase === 'notfall' && !t.maydayBestaetigt) { t.maydayBestaetigt = true; aus.push({ typ: 'mayday_bestaetigt', trupp: t.id }) }
      sage(s, t.id, t.phase === 'notfall' ? 'lage' : 'verstanden', verzug, 5); break
    case 'tauschen':
      if (t.phase === 'angemeldet' || t.phase === 'anmarsch') { wechsle(s, t, 'tausch', aus); sage(s, t.id, 'tauschen', verzug, 5) }
      else sage(s, t.id, 'lage', verzug, 5)
      break
    case 'zusammenbleiben':
      if (t.getrennt) { t.getrennt = false; aus.push({ typ: 'zusammen', trupp: t.id }) }
      sage(s, t.id, 'zusammen', verzug, 5); break
    case 'rettung': {
      const o = n.bezug && finde(s, n.bezug)
      if (o && t.sicherheit && t.phase === 'angemeldet' && !t.rettet) {
        o.gemeldet = true
        aus.push(o.phase === 'notfall' ? { typ: 'mayday_gemeldet', trupp: o.id, selbst: false } : { typ: 'stumm_gemeldet', trupp: o.id, selbst: false })
        schickeRettung(s, o)
      }
      sage(s, t.id, 'verstanden', verzug, 7); break
    }
  }
}

function empfangeGf(s: SimState, n: Nachricht, aus: Aus) {
  const o = n.bezug ? finde(s, n.bezug) : undefined
  const antwort = (art: string, mehr: Partial<Funkauftrag> = {}) => sage(s, 'gf', art, zwischen(s, 1.2, 2.8), 7, mehr)
  switch (n.art) {
    case 'gf_stand':
      if (s.frage && s.frage.bezug === n.bezug) { aus.push({ typ: 'frage_beantwortet', nr: s.frage.nr }); s.frage = null }
      return antwort('gf_verstanden')
    case 'gf_rueckzug': return antwort('gf_verstanden')
    case 'wiederholen': return antwort('gf_wdh')
    case 'verstanden': return
    case 'gf_keine_antwort':
      if (o?.stumm && o.rufeOhneAntwort >= 2 && !o.gemeldet) {
        o.gemeldet = true; aus.push({ typ: 'stumm_gemeldet', trupp: o.id, selbst: false })
        antwort('gf_keine_antwort_ok'); return schickeRettung(s, o)
      }
      return antwort(o?.gemeldet ? 'gf_verstanden' : 'gf_nochmal')
    case 'gf_mayday':
      if (o?.phase === 'notfall') {
        if (o.gemeldet) return antwort('gf_verstanden')
        o.gemeldet = true; aus.push({ typ: 'mayday_gemeldet', trupp: o.id, selbst: false })
        antwort('gf_mayday_ok'); return schickeRettung(s, o)
      }
      return antwort('gf_nochmal')
    case 'gf_sitr_fehlt': case 'neuer_sitr': return stelleErsatz(s, aus)
    default: return antwort('gf_silbe')
  }
}

function stelleErsatz(s: SimState, aus: Aus) {
  const antwort = (art: string, bezug?: RufId) => { if (s.rolle === 'asue') sage(s, 'gf', art, zwischen(s, 1.2, 2.8), 7, bezug ? { bezug } : {}) }
  if (sitrBereit(s) && !s.trupps.some((t) => t.rettet)) return antwort('gf_sitr_da')
  if (!s.ersatzAngefordert) { s.ersatzAngefordert = true; aus.push({ typ: 'ersatz_gemeldet' }) }
  const r = s.trupps.find((t) => t.vorgabe.reserve && t.phase === 'wartet' && t.anmeldung === Infinity)
  if (!r) return antwort('gf_kein_ersatz')
  r.sicherheit = true; r.anmeldung = s.t + 50
  antwort('gf_stellt', r.id)
}
