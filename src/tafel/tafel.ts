import { FWDV7, minutenBisRueckzug, rueckzugsdruck, TASTE_TAUSCHEN, umkehrdruckVorZiel, type Geraetetyp, type Regelprofil } from '../rules/regeln'

export type TafelStatus = 'bereit' | 'einsatz' | 'ziel' | 'rueckzug' | 'fertig'
export type Abfrageart = 'abfrage' | 'ziel' | 'rueckzug'
export type Eintragsart = 'start' | Abfrageart | 'meldung' | 'notfall' | 'notfall_ende' | 'ende'
export type Alarmart = 'abfrage' | 'rueckzug'

export interface Eintrag { t: number; art: Eintragsart; druck?: number; text?: string }

export interface TafelTrupp {
  id: number
  sicherheit: boolean
  geraet: Geraetetyp
  fahrzeug: string
  rufname: string
  ueberwacher: string
  /** Erster Eintrag ist der Truppführer. Mindestens zwei, höchstens fünf Personen. */
  personen: string[]
  anfangsdruck: number | null
  ort: string
  auftrag: string
  status: TafelStatus
  startUm: number | null
  eintraege: Eintrag[]
  naechsteAbfrage: number | null
  rueckzugsdruck: number | null
  rueckzugUm: number | null
  alarm: { art: Alarmart; seit: number; bestaetigt: boolean } | null
  notfall: { seit: number; standort: string; lage: string; druck: string } | null
}

export interface Tafel { naechsteId: number; trupps: TafelTrupp[]; profil: Regelprofil }
export type Stammdaten = Pick<TafelTrupp, 'sicherheit' | 'geraet' | 'fahrzeug' | 'rufname' | 'ueberwacher' | 'personen' | 'anfangsdruck' | 'ort' | 'auftrag'>

export const MAX_PERSONEN = 5
export const DRUCKTASTEN = Array.from({ length: 30 }, (_, i) => 290 - i * 10)
export const neueTafel = (profil: Regelprofil = FWDV7): Tafel => ({ naechsteId: 1, trupps: [], profil })

export type TafelAktion =
  | { typ: 'anlegen'; daten?: Partial<Stammdaten> }
  | { typ: 'aendern'; id: number; daten: Partial<Stammdaten> }
  | { typ: 'loeschen'; id: number }
  | { typ: 'starten'; id: number }
  | { typ: 'eintragen'; id: number; art: Abfrageart; druck: number }
  | { typ: 'meldung'; id: number; text: string }
  | { typ: 'alarm_bestaetigen'; id: number }
  | { typ: 'notfall'; id: number }
  | { typ: 'notfall_aendern'; id: number; feld: 'standort' | 'lage' | 'druck'; wert: string }
  | { typ: 'notfall_ende'; id: number }
  | { typ: 'beenden'; id: number; druck: number }

const norm = (s: string) => s.trim().toLowerCase()
export const imEinsatz = (t: TafelTrupp) => t.status === 'einsatz' || t.status === 'ziel' || t.status === 'rueckzug'

/** Alles, was dem Start noch im Weg steht, in Klartext. Leer heißt: startklar. */
export function startHindernisse(tafel: Tafel, t: TafelTrupp): string[] {
  const p = tafel.profil, h: string[] = []
  if (!t.personen[0]?.trim()) h.push('Der Truppführer fehlt.')
  if (t.personen.length < 2 || t.personen.slice(1).some((n) => !n.trim())) h.push('Ein Truppmann fehlt.')
  const andere = tafel.trupps.filter((x) => x.id !== t.id && x.status !== 'fertig').flatMap((x) => x.personen.map(norm)).filter(Boolean)
  const eigene = t.personen.map(norm).filter(Boolean)
  const doppelt = t.personen.find((n, i) => n.trim() && (andere.includes(norm(n)) || eigene.indexOf(norm(n)) !== eigene.lastIndexOf(norm(n)) || (i > 0 && norm(t.personen[0]!) === norm(n))))
  if (doppelt) h.push(`${doppelt.trim()} ist doppelt eingetragen.`)
  if (t.anfangsdruck === null) h.push('Der Anfangsdruck fehlt.')
  else if (t.anfangsdruck < p.mindestStartdruck) h.push(`${t.anfangsdruck} bar sind zu wenig, mindestens ${p.mindestStartdruck} bar sind nötig. Sende „${TASTE_TAUSCHEN}“.`)
  return h
}

export const letzterDruck = (t: TafelTrupp): number | null => {
  for (let i = t.eintraege.length - 1; i >= 0; i--) if (t.eintraege[i]!.druck !== undefined) return t.eintraege[i]!.druck!
  return t.anfangsdruck
}
export const niedrigsterDruck = (t: TafelTrupp): number | null => {
  const w = t.eintraege.flatMap((e) => (e.druck === undefined ? [] : [e.druck]))
  return w.length ? Math.min(...w) : t.anfangsdruck
}
/**
 * Verbrauch aus den eigenen Einträgen in bar je Sekunde. Die Werte sind auf 10 bar gerundet, deshalb
 * müssen zwischen den beiden Einträgen mindestens zwei Minuten liegen.
 */
export function verbrauchAusEintraegen(t: TafelTrupp): { rate: number; letzter: { t: number; druck: number } } | null {
  const w = t.eintraege.flatMap((e) => (e.druck === undefined ? [] : [{ t: e.t, druck: e.druck }]))
  const letzter = w.at(-1), vor = letzter && w.filter((e) => letzter.t - e.t >= 120).at(-1)
  return letzter && vor && vor.druck > letzter.druck ? { rate: (vor.druck - letzter.druck) / (letzter.t - vor.t), letzter } : null
}
/** Rückfrage nötig, wenn der Wert nicht niedriger ist als der bisher niedrigste. */
export const brauchtRueckfrage = (t: TafelTrupp, druck: number) => druck >= (niedrigsterDruck(t) ?? Infinity)

/** Warnung vor Erreichen des Ziels: null, 'achtung' ab 210 bar, 'umkehren' ab 2/3 des Anfangsdrucks. */
export function warnungVorZiel(tafel: Tafel, t: TafelTrupp): null | 'achtung' | 'umkehren' {
  if (t.status !== 'einsatz' || t.anfangsdruck === null) return null
  const d = niedrigsterDruck(t)!
  if (d <= umkehrdruckVorZiel(t.anfangsdruck, tafel.profil)) return 'umkehren'
  return d <= tafel.profil.warnungVorZielAb ? 'achtung' : null
}

function naechsteFaelligkeit(p: Regelprofil, start: number, t: number): number {
  if (p.abfragetimer === 'nach_eingabe') return t + p.folgeabstandMin * 60
  // Eine Eingabe kurz vor dem Termin zählt für diesen Termin
  const ab = t - start + p.abfrageToleranzSek
  for (const m of p.druckhinweiseMin) if (m * 60 > ab) return start + m * 60
  let m = p.druckhinweiseMin.at(-1)!
  while (m * 60 <= ab) m += p.folgeabstandMin
  return start + m * 60
}

export function leererTrupp(id: number): TafelTrupp {
  return {
    id, sicherheit: false, geraet: 'einfach', fahrzeug: '', rufname: '', ueberwacher: '', personen: ['', ''], anfangsdruck: null, ort: '', auftrag: '',
    status: 'bereit', startUm: null, eintraege: [], naechsteAbfrage: null, rueckzugsdruck: null, rueckzugUm: null, alarm: null, notfall: null,
  }
}

/** Wendet eine Aktion an. Bei einer unzulässigen Aktion bleibt die Tafel unverändert und fehler nennt den Grund. */
export function wende(tafel: Tafel, a: TafelAktion, t: number): { tafel: Tafel; fehler?: string } {
  if (a.typ === 'anlegen') return { tafel: { ...tafel, naechsteId: tafel.naechsteId + 1, trupps: [...tafel.trupps, { ...leererTrupp(tafel.naechsteId), ...a.daten }] } }
  const alt = tafel.trupps.find((x) => x.id === a.id)
  if (!alt) return { tafel, fehler: 'Diesen Trupp gibt es nicht.' }
  const p = tafel.profil
  const setze = (neu: Partial<TafelTrupp>, eintrag?: Eintrag) => ({
    tafel: { ...tafel, trupps: tafel.trupps.map((x) => (x.id === a.id ? { ...x, ...neu, eintraege: eintrag ? [...x.eintraege, eintrag] : x.eintraege } : x)) },
  })
  const nein = (fehler: string) => ({ tafel, fehler })
  const laeuft = imEinsatz(alt)
  switch (a.typ) {
    case 'aendern': {
      if (alt.status === 'fertig') return nein('Der Trupp ist abgeschlossen.')
      if (laeuft) { const { ort, auftrag } = a.daten; return setze({ ...(ort !== undefined ? { ort } : {}), ...(auftrag !== undefined ? { auftrag } : {}) }) }
      return setze({ ...a.daten, ...(a.daten.personen ? { personen: a.daten.personen.slice(0, MAX_PERSONEN) } : {}) })
    }
    case 'loeschen': return alt.status === 'bereit' ? { tafel: { ...tafel, trupps: tafel.trupps.filter((x) => x.id !== a.id) } } : nein('Nur ein Trupp in Bereitstellung lässt sich entfernen.')
    case 'starten': {
      if (alt.status !== 'bereit') return nein('Der Trupp ist schon gestartet.')
      const h = startHindernisse(tafel, alt)
      if (h.length) return nein(h.join(' '))
      return setze({ status: 'einsatz', startUm: t, naechsteAbfrage: naechsteFaelligkeit({ ...p }, t, t) }, { t, art: 'start', druck: alt.anfangsdruck! })
    }
    case 'eintragen': {
      if (!laeuft) return nein('Der Trupp ist nicht im Einsatz.')
      if (!Number.isFinite(a.druck) || a.druck < 0 || a.druck > 330) return nein('Der Druck muss zwischen 0 und 330 bar liegen.')
      if (a.art === 'ziel' && alt.eintraege.some((e) => e.art === 'ziel')) return nein('Das Einsatzziel ist schon eingetragen.')
      if (a.art === 'ziel' && alt.status === 'rueckzug') return nein('Der Trupp ist schon im Rückzug.')
      if (a.art === 'rueckzug' && alt.eintraege.some((e) => e.art === 'rueckzug')) return nein('Der Rückzug ist schon eingetragen.')
      const neu: Partial<TafelTrupp> = {}
      if (a.art === 'ziel') {
        neu.status = 'ziel'
        neu.rueckzugsdruck = rueckzugsdruck(alt.anfangsdruck!, a.druck, p)
        const min = minutenBisRueckzug(alt.anfangsdruck!, a.druck, p.flaschenvolumen[alt.geraet], p.angenommenerVerbrauch, p)
        neu.rueckzugUm = min === null ? null : t + min * 60
      }
      if (a.art === 'rueckzug') { neu.status = 'rueckzug'; neu.rueckzugUm = null }
      neu.naechsteAbfrage = naechsteFaelligkeit(p, alt.startUm!, t)
      neu.alarm = null
      const grenze = neu.rueckzugsdruck ?? alt.rueckzugsdruck
      const zurueck = a.art !== 'rueckzug' && alt.status !== 'rueckzug'
      if (zurueck && ((grenze !== null && a.druck <= grenze) || (grenze === null && a.druck <= umkehrdruckVorZiel(alt.anfangsdruck!, p))))
        neu.alarm = { art: 'rueckzug', seit: t, bestaetigt: false }
      return setze(neu, { t, art: a.art, druck: a.druck })
    }
    case 'meldung': return a.text.trim() ? setze({}, { t, art: 'meldung', text: a.text.trim() }) : nein('Die Meldung ist leer.')
    case 'alarm_bestaetigen': return alt.alarm ? setze({ alarm: { ...alt.alarm, bestaetigt: true } }) : { tafel }
    case 'notfall': return laeuft && !alt.notfall ? setze({ notfall: { seit: t, standort: '', lage: '', druck: '' }, alarm: null }, { t, art: 'notfall' }) : nein('Notfall nur bei einem Trupp im Einsatz.')
    case 'notfall_aendern': return alt.notfall ? setze({ notfall: { ...alt.notfall, [a.feld]: a.wert } }) : { tafel }
    case 'notfall_ende': {
      if (!alt.notfall) return { tafel }
      const n = alt.notfall, text = [n.standort, n.lage, n.druck && `${n.druck} bar`].filter(Boolean).join(', ')
      return setze({ notfall: null }, { t, art: 'notfall_ende', ...(text ? { text } : {}) })
    }
    case 'beenden':
      if (!laeuft) return nein('Der Trupp ist nicht im Einsatz.')
      return setze({ status: 'fertig', naechsteAbfrage: null, rueckzugUm: null, alarm: null, notfall: null }, { t, art: 'ende', druck: a.druck })
  }
}

/** Prüft fällige Alarme. Ein bestätigter Alarm meldet sich erst wieder, wenn eine andere Grenze erreicht ist. */
export function pruefeAlarme(tafel: Tafel, t: number): { tafel: Tafel; neu: { id: number; art: Alarmart }[] } {
  const neu: { id: number; art: Alarmart }[] = []
  const trupps = tafel.trupps.map((x) => {
    if (!imEinsatz(x) || x.notfall) return x
    let art: Alarmart | null = null
    if (x.status !== 'rueckzug' && x.rueckzugUm !== null && t >= x.rueckzugUm) art = 'rueckzug'
    else if (x.naechsteAbfrage !== null && t >= x.naechsteAbfrage) art = 'abfrage'
    if (!art || x.alarm?.art === art || x.alarm?.art === 'rueckzug') return x
    neu.push({ id: x.id, art })
    return { ...x, alarm: { art, seit: t, bestaetigt: false } }
  })
  return neu.length ? { tafel: { ...tafel, trupps }, neu } : { tafel, neu }
}
