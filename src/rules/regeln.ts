import profilJson from './fwdv7-standard.json'
import schwierigkeitJson from './schwierigkeit.json'
import bewertungJson from './bewertung.json'
import funkJson from './funk.json'

export type Geraetetyp = 'einfach' | 'doppelt' | 'regeneration'
export type Timerart = 'fest' | 'nach_eingabe'

export interface Regelprofil {
  id: string
  titel: string
  erwarteteEinsatzzeitMin: number
  druckhinweiseMin: number[]
  folgeabstandMin: number
  /** fest: 10 und 20 min nach dem Anschließen. nach_eingabe: Timer startet nach jeder Druckeingabe neu. */
  abfragetimer: Timerart
  abfrageToleranzSek: number
  mindestStartdruck: number
  nennfuelldruck: number
  rueckzugUntergrenze: number
  rueckwegFaktor: number
  umkehrAnteilVorZiel: number
  warnungVorZielAb: number
  angenommenerVerbrauch: number
  restdruckwarner: number
  flaschenvolumen: Record<Geraetetyp, number | null>
}

export const FWDV7 = profilJson as Regelprofil
/** Beschriftung der Funktaste. Tafel, Hinweis und Auswertung nennen sie genauso, damit klar ist, was zu drücken ist. */
export const TASTE_TAUSCHEN = 'Startdruck zu niedrig: Flaschen tauschen'
export const SCHWIERIGKEIT = schwierigkeitJson
export const BEWERTUNG = bewertungJson
/** rueckruf: so lange wartet ein Trupp auf Antwort, bevor er wieder ruft. antwortWarten: so lange bleibt der Kanal nach deinem Ruf für die Antwort frei. */
export const FUNKREGELN = funkJson

/** Rückzugsdruck = max(Untergrenze, 2 × Verbrauch auf dem Hinweg) */
export function rueckzugsdruck(anfang: number, ziel: number, p: Regelprofil = FWDV7): number {
  return Math.max(p.rueckzugUntergrenze, p.rueckwegFaktor * (anfang - ziel))
}

/** Minuten bis zum Rückzug bei angenommenem Verbrauch. null, wenn es für den Gerätetyp keine Rechenregel gibt. */
export function minutenBisRueckzug(
  anfang: number, ziel: number, volumen: number | null,
  verbrauch: number = FWDV7.angenommenerVerbrauch, p: Regelprofil = FWDV7,
): number | null {
  if (volumen === null) return null
  return Math.max(0, ((ziel - rueckzugsdruck(anfang, ziel, p)) * volumen) / verbrauch)
}

/** Vor Erreichen des Ziels muss der Trupp spätestens bei diesem Druck umkehren (2/3 des Anfangsdrucks). */
export function umkehrdruckVorZiel(anfang: number, p: Regelprofil = FWDV7): number {
  return Math.round(anfang * p.umkehrAnteilVorZiel)
}

export const REGLER = ['funktext', 'lautstaerke', 'stoerungen', 'umgebung', 'fremdfunk', 'ueberraschungen', 'hinweise'] as const
export type Regler = (typeof REGLER)[number]
export type Stellung = 0 | 1 | 2
export type Schwierigkeit = Record<Regler, Stellung>
export type Stufe = 'Einsteiger' | 'Geübt' | 'Einsatznah'
export const STUFEN: Stufe[] = ['Einsteiger', 'Geübt', 'Einsatznah']

export function schwierigkeitFuer(stufe: Stufe): Schwierigkeit {
  const w = SCHWIERIGKEIT.stufen[stufe].werte
  return Object.fromEntries(REGLER.map((r, i) => [r, w[i]])) as Schwierigkeit
}

export function stufenName(s: Schwierigkeit): Stufe | 'Eigene' {
  return STUFEN.find((n) => REGLER.every((r, i) => SCHWIERIGKEIT.stufen[n].werte[i] === s[r])) ?? 'Eigene'
}
