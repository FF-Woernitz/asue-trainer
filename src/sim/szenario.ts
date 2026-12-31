import type { RufId } from '../radio/bausteine'
import type { Geraeusch, Schleife } from '../radio/geraeusche'

export type Ort = 'eg' | 'og' | 'ug' | 'tg' | 'dg' | 'ha'
export type Phase = 'wartet' | 'angemeldet' | 'tausch' | 'anmarsch' | 'arbeit' | 'notfall' | 'rueckweg' | 'draussen'

/** Alle Zeiten in Sekunden. zeit: Übungszeit. trupp+phase(+nach): so lange nach Beginn der Phase. */
export interface Bedingung { zeit?: number; trupp?: RufId; phase?: Phase; nach?: number; druckUnter?: number }

export interface SzenarioTrupp {
  id: RufId
  fahrzeug: string
  sicherheit?: boolean
  /** Wird erst gebraucht, wenn der Gruppenführer einen neuen Sicherheitstrupp stellt. */
  reserve?: boolean
  ort: Ort
  auftrag: string
  taetigkeit: 'brand' | 'suche'
  abloesung?: boolean
  mitglieder: { name: string; startdruck: number; verbrauch: number }[]
  anmeldung: number
  start?: Bedingung
  anmarsch: { dauer: number; last: number }
  arbeit: { last: number; dauer?: number }
}

export type Ueberraschung =
  | 'flasche_schwach' | 'ziel_vergessen' | 'nur_ein_druck' | 'ablesefehler'
  | 'will_bleiben' | 'gf_rueckfrage' | 'namen_aehnlich' | 'trupp_trennt_sich'

export interface SzenarioEreignis {
  wenn: Bedingung
  typ: 'funkstoerung' | 'mayday' | 'stumm' | 'meldung' | 'gf_frage' | 'trennen'
  trupp?: RufId
  stufe?: 1 | 2
  dauer?: number
  text?: string
  /** Bei einer Meldung: Der Trupp arbeitet ab jetzt hier weiter. */
  ort?: Ort
}

/** Echter Unfall, dem das Szenario nachgebaut ist. Steht erst in der Auswertung, damit nichts verraten wird. Ohne Namen von Betroffenen. */
export interface Vorbild { wo: string; geschehen: string; ueberwachung: string; lehre: string; quelle: string; adresse: string }

export interface Szenario {
  id: string
  nr: number
  titel: string
  stichwort: string
  lage: string
  lernziel: string
  beginn: string
  geschoss: Ort
  regelprofil: string
  seed: number
  /** Geräusche: Dauerkulisse und Einzelgeräusche bei dir draußen, drin = hinter der Stimme im Funk */
  klang: { draussen: Schleife[]; einzeln: Geraeusch[]; drin: ('feuer' | 'wasser' | 'schreie')[] }
  trupps: SzenarioTrupp[]
  ereignisse: SzenarioEreignis[]
  /** Fest eingebaute Einlagen, unabhängig von der Schwierigkeit. */
  einlagen?: Ueberraschung[]
  /** So viel fremder Funk läuft mindestens, auch wenn weniger eingestellt ist. */
  fremdfunk?: 0 | 1 | 2
  vorbild?: Vorbild
}

const dateien = import.meta.glob<Szenario>('../../content/szenarien/*.json', { eager: true, import: 'default' })
export const SZENARIEN: Szenario[] = Object.values(dateien).sort((a, b) => a.nr - b.nr)
export const szenario = (id: string): Szenario => {
  const s = SZENARIEN.find((x) => x.id === id)
  if (!s) throw new Error(`Szenario ${id} fehlt`)
  return s
}
