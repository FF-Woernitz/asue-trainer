import type { Baustein, RufId } from '../radio/bausteine'
import type { SprecherId } from '../radio/stimmen'
import type { Regelprofil, Schwierigkeit } from '../rules/regeln'
import type { Phase, SzenarioEreignis, SzenarioTrupp } from './szenario'

export type Rolle = 'asue' | 'gf'

export interface Messwert { name: string; druck: number }

export interface Funkspruch {
  nr: number
  von: SprecherId
  an: SprecherId
  art: string
  teile: Baustein[]
  text: string
  /** Sekunden, die der Kanal belegt ist */
  dauer: number
  /** 0 gut, 1 schlecht, 2 stark gestört */
  stufe: 0 | 1 | 2
  /** Lautstärkeabweichung in dB */
  db: number
  /** Startwert für die Störeffekte, damit das Nachhören gleich klingt */
  klang: number
  /** Gemeldete Drücke, so wie der Trupp sie gesagt hat */
  werte?: Messwert[]
  /** Meldung war verstümmelt, unvollständig oder unplausibel */
  unklar?: boolean
  bezug?: RufId
  /** Dieselbe Meldung noch einmal, weil keine Antwort kam: Nummer des Rufs davor */
  erneut?: number
  notsignal?: boolean
  warner?: boolean
  /** Der Trupp ist im Gebäude: Welche Arbeit hört man hinter der Stimme? */
  hinter?: 'brand' | 'suche'
}

export interface SimTrupp {
  id: RufId
  vorgabe: SzenarioTrupp
  sicherheit: boolean
  mitglieder: { name: string; druck: number; startdruck: number; verbrauch: number }[]
  volumen: number
  phase: Phase
  phaseSeit: number
  /** Übungszeit, zu der sich der Trupp anmeldet */
  anmeldung: number
  gestartet: number | null
  anmarschDauer: number
  /** Dauer des Rückwegs, steht mit Beginn des Rückzugs fest */
  rueckweg: number
  startGemeldet: number | null
  zielGemeldet: number | null
  letzterDruck: number
  zielUngemeldet: boolean
  letzte: Funkspruch | null
  ueberhoert: boolean
  stumm: boolean
  rufeOhneAntwort: number
  bleibt: number
  nurEinDruck: boolean
  ablesefehler: boolean
  zielVergessen: boolean
  /** Nur für die Tour: Die nächste Druckmeldung ist sicher verstümmelt. */
  sicherUnklar: boolean
  getrennt: boolean
  rettet: RufId | null
  versorgt: boolean
  warnerGemeldet: boolean
  grenzeGemeldet: boolean
  letzterMayday: number
  maydays: number
  maydayBestaetigt: boolean
  gemeldet: boolean
}

export interface Funkauftrag { von: RufId | 'gf' | 'fremd'; art: string; faellig: number; prio: number; bezug?: RufId; satz?: string }

export interface SimState {
  szenarioId: string
  seed: number
  rolle: Rolle
  schwierigkeit: Schwierigkeit
  profil: Regelprofil
  rng: number
  fremd: { rng: number; naechster: number; stufe: 0 | 1 | 2 }
  /** Übungszeit in Sekunden */
  t: number
  /** Funkzeit. Läuft auch weiter, wenn die Übungsuhr in der Tour steht. */
  takt: number
  steht: boolean
  trupps: SimTrupp[]
  ereignisse: SzenarioEreignis[]
  stoerung: { stufe: 0 | 1 | 2; bis: number }
  schlange: Funkauftrag[]
  sendet: { nr: number; von: SprecherId; bis: number; art: string } | null
  freiAb: number
  /** Meldungen mit „Kommen“, die noch niemand beantwortet hat. Die letzte ist das laufende Gespräch, alle anderen Stationen warten. */
  offen: { f: Funkspruch; ab: number }[]
  /** Die ASÜ hat gerufen: So lange gehört der Kanal der gerufenen Station */
  wartetAuf: { von: RufId | 'gf'; bis: number } | null
  /** Kurze Pause zwischen zwei Gesprächen, damit die ASÜ selbst drankommt */
  ruheBis: number
  nutzerSeit: number | null
  nr: number
  letzterGf: Funkspruch | null
  frage: { bezug: RufId; nr: number } | null
  ersatzAngefordert: boolean
  endeGeplant: boolean
  ende: boolean
}

export type NachrichtArt =
  | 'druckabfrage' | 'verstanden' | 'wiederholen' | 'lage' | 'rueckzug' | 'mayday_bestaetigt'
  | 'tauschen' | 'zusammenbleiben' | 'rettung' | 'neuer_sitr'
  | 'gf_stand' | 'gf_rueckzug' | 'gf_keine_antwort' | 'gf_mayday' | 'gf_sitr_fehlt'

export interface Nachricht { an: RufId | 'gf'; art: NachrichtArt; bezug?: RufId; druck?: number | null }

export type Befehl =
  | { typ: 'taste_an' }
  | { typ: 'taste_los'; nachricht: Nachricht }

export type SimEreignis =
  | { typ: 'funk'; spruch: Funkspruch; nachricht?: Nachricht }
  | { typ: 'sperrton' }
  | { typ: 'zu_kurz' }
  | { typ: 'phase'; trupp: RufId; phase: Phase; druck: number }
  | { typ: 'wahr'; trupp: RufId; druck: number }
  | { typ: 'grenze'; trupp: RufId; art: 'rueckzug' | 'umkehr'; druck: number }
  | { typ: 'luft_leer'; trupp: RufId }
  | { typ: 'mayday'; trupp: RufId; nr: number; ende: number }
  | { typ: 'mayday_bestaetigt'; trupp: RufId }
  | { typ: 'mayday_gemeldet'; trupp: RufId; selbst: boolean }
  | { typ: 'stumm'; trupp: RufId }
  | { typ: 'stumm_gemeldet'; trupp: RufId; selbst: boolean }
  | { typ: 'kein_sitr' }
  | { typ: 'sitr_wieder_da'; trupp: RufId }
  | { typ: 'ersatz_gemeldet' }
  | { typ: 'frage'; nr: number; bezug: RufId }
  | { typ: 'frage_beantwortet'; nr: number }
  | { typ: 'getrennt'; trupp: RufId; nr: number }
  | { typ: 'zusammen'; trupp: RufId }
  | { typ: 'einsatzende' }
