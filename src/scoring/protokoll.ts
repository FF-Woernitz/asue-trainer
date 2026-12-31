import type { RufId } from '../radio/bausteine'
import type { Regelprofil, Schwierigkeit } from '../rules/regeln'
import type { Rolle, SimEreignis } from '../sim/typen'
import type { Alarmart, TafelAktion, TafelTrupp } from '../tafel/tafel'

export type Modus = 'ueben' | 'pruefung'
export interface Durchgang {
  szenarioId: string; titel: string; beginn: string; seed: number; rolle: Rolle; modus: Modus
  schwierigkeit: Schwierigkeit; stufe: string; profil: Regelprofil
  trupps: { id: RufId; rufname: string; fahrzeug: string; personen: string[]; sicherheit: boolean; reserve: boolean }[]
}

/** Alles, was passiert, landet hier. Auswertung und Nachhören lesen nur dieses Protokoll. */
export type ProtokollEintrag = { t: number } & (
  | { quelle: 'sim'; e: SimEreignis }
  | { quelle: 'tafel'; a: TafelAktion; trupp: TafelTrupp | null }
  | { quelle: 'alarm'; id: number; art: Alarmart }
  | { quelle: 'pause'; an: boolean }
)
export interface Protokoll { durchgang: Durchgang; eintraege: ProtokollEintrag[] }
