import { expect, test } from 'vitest'
import { schwierigkeitFuer } from '../src/rules/regeln'
import { werteAus } from '../src/scoring/auswertung'
import { SZENARIEN } from '../src/sim/szenario'
import { optionen, spiele } from './spieler'

// Störungen und Einlagen dürfen die Aufgabe erschweren, aber nie unlösbar machen (PLAN.md 4.5)
export const pruefeAblaeufe = (nummern: number[]) => test.each(SZENARIEN.filter((s) => nummern.includes(s.nr)).map((s) => [s.nr, s.id] as const))('Szenario %i bleibt auf „Einsatznah“ mit vielen Abläufen lösbar', (_n, id) => {
  const probleme: string[] = []
  for (let seed = 1; seed <= 12; seed++) {
    const s = spiele(optionen(id, { seed, schwierigkeit: schwierigkeitFuer('Einsatznah') })), r = werteAus(s.protokoll)
    if (!s.sim.ende || !r.bestanden) probleme.push(`Seed ${seed}: Ende ${s.sim.ende}, ${r.punkte} Punkte, ${r.fehler.map((f) => (f.kritisch ? '!' : '') + f.titel).join(' | ')}`)
  }
  expect(probleme).toEqual([])
}, 60000)
