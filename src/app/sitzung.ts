import { RUFNAMEN } from '../radio/bausteine'
import { stufenName, type Regelprofil, type Schwierigkeit } from '../rules/regeln'
import type { Modus, Protokoll, ProtokollEintrag } from '../scoring/protokoll'
import { befehl, neueSimulation, tick } from '../sim/kern'
import type { Szenario } from '../sim/szenario'
import type { Befehl, Rolle, SimEreignis, SimState } from '../sim/typen'
import { neueTafel, pruefeAlarme, wende, type Tafel, type TafelAktion } from '../tafel/tafel'

/** Ein laufender Durchgang: Simulation (verborgen), Tafel (sichtbar) und Protokoll. */
export interface Sitzung { szenario: Szenario; sim: SimState; tafel: Tafel; protokoll: Protokoll }
export interface SitzungsOptionen { szenario: Szenario; schwierigkeit: Schwierigkeit; profil: Regelprofil; rolle: Rolle; modus: Modus; seed: number }

export function neueSitzung(o: SitzungsOptionen): Sitzung {
  const sim = neueSimulation(o)
  return {
    szenario: o.szenario, sim, tafel: neueTafel(o.profil),
    protokoll: {
      durchgang: {
        szenarioId: o.szenario.id, titel: o.szenario.titel, beginn: o.szenario.beginn, seed: o.seed, rolle: o.rolle, modus: o.modus,
        schwierigkeit: o.schwierigkeit, stufe: stufenName(o.schwierigkeit), profil: o.profil,
        trupps: sim.trupps.map((t) => ({ id: t.id, rufname: RUFNAMEN[t.id], fahrzeug: t.vorgabe.fahrzeug, personen: t.mitglieder.map((m) => m.name), sicherheit: t.sicherheit, reserve: !!t.vorgabe.reserve })),
      },
      eintraege: [],
    },
  }
}

const merke = (p: Protokoll, neu: ProtokollEintrag[]): Protokoll => (neu.length ? { ...p, eintraege: [...p.eintraege, ...neu] } : p)
const ausSim = (ev: { t: number; e: SimEreignis }[]): ProtokollEintrag[] => ev.map((x) => ({ t: x.t, quelle: 'sim', e: x.e }))

export function ticke(s: Sitzung, dt: number): { sitzung: Sitzung; events: SimEreignis[]; alarme: number } {
  const r = tick(s.sim, dt)
  const a = pruefeAlarme(s.tafel, r.state.t)
  const neu = [...ausSim(r.events), ...a.neu.map((x): ProtokollEintrag => ({ t: r.state.t, quelle: 'alarm', ...x }))]
  return { sitzung: { ...s, sim: r.state, tafel: a.tafel, protokoll: merke(s.protokoll, neu) }, events: r.events.map((x) => x.e), alarme: a.neu.length }
}

export function funke(s: Sitzung, x: Befehl): { sitzung: Sitzung; events: SimEreignis[] } {
  const r = befehl(s.sim, x)
  return { sitzung: { ...s, sim: r.state, protokoll: merke(s.protokoll, ausSim(r.events)) }, events: r.events.map((e) => e.e) }
}

export function bediene(s: Sitzung, a: TafelAktion): { sitzung: Sitzung; fehler?: string } {
  const r = wende(s.tafel, a, s.sim.t)
  if (r.fehler) return { sitzung: s, fehler: r.fehler }
  const id = a.typ === 'anlegen' ? r.tafel.naechsteId - 1 : a.id
  const trupp = r.tafel.trupps.find((t) => t.id === id) ?? null
  return { sitzung: { ...s, tafel: r.tafel, protokoll: merke(s.protokoll, [{ t: s.sim.t, quelle: 'tafel', a, trupp }]) } }
}
