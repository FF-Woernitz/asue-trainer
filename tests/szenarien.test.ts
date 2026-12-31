import { describe, expect, test } from 'vitest'
import { werteAus } from '../src/scoring/auswertung'
import { SZENARIEN } from '../src/sim/szenario'
import { optionen, spiele } from './spieler'

test('Szenario 1 läuft mit gleichem Seed zweimal identisch', () => {
  const a = spiele(optionen('zimmerbrand-ruhig')), c = spiele(optionen('zimmerbrand-ruhig'))
  expect(JSON.stringify(a.protokoll)).toBe(JSON.stringify(c.protokoll))
  expect(JSON.stringify(spiele(optionen('zimmerbrand-ruhig', { seed: 99 })).protokoll)).not.toBe(JSON.stringify(a.protokoll))
})

describe.each(SZENARIEN.map((s) => [s.nr, s.titel, s.id] as const))('Szenario %i %s', (_nr, _titel, id) => {
  test('fehlerfrei gespielt: bestanden', () => {
    const s = spiele(optionen(id)), r = werteAus(s.protokoll)
    expect(s.sim.ende).toBe(true); expect(r.fehler).toEqual([]); expect(r.punkte).toBe(100); expect(r.bestanden).toBe(true)
  })
  test('schlampig: Punktabzug mit passenden Fehlern', () => {
    const r = werteAus(spiele(optionen(id), 'schlampig').protokoll)
    expect(r.punkte).toBeLessThan(70); expect(r.bestanden).toBe(false)
    expect(r.fehler.some((f) => f.titel.startsWith('Falscher Druck'))).toBe(true); expect(r.tipps.length).toBeLessThanOrEqual(3)
  })
  test('gefährlich: kritischer Fehler', () => {
    const r = werteAus(spiele(optionen(id), 'gefaehrlich').protokoll)
    expect(r.kritisch).toBe(true); expect(r.bestanden).toBe(false)
  })
})

// Regel des Auftraggebers: Abfragen, Rückzugsdruck oder weniger hören, Rückzug anordnen. Das ist richtig, egal wie tief der wahre Druck schon ist.
test.each(SZENARIEN.map((s) => [s.nr, s.id] as const))('Szenario %i: Rückzug erst auf die Meldung hin ist kein Fehler', (_nr, id) => {
  for (const seed of [1, 2, 3, 4]) {
    const r = werteAus(spiele(optionen(id, { seed }), 'gut', 5400, true, { puffer: 0, verzug: 0 }).protokoll)
    expect(r.fehler.filter((f) => f.kritisch).map((f) => f.titel)).toEqual([]); expect(r.bestanden).toBe(true)
  }
})
test('Rückzugsdruck gehört, aber lange nichts angeordnet: kritisch', () => {
  const r = werteAus(spiele(optionen('zimmerbrand-ruhig'), 'gut', 5400, true, { puffer: 0, verzug: 100 }).protokoll)
  expect(r.fehler.filter((f) => f.kritisch).map((f) => f.titel)).toEqual(['Rückzug beim Angriffstrupp zu spät angeordnet']); expect(r.bestanden).toBe(false)
})
test('Texte der Auswertung verlangen kein Hochrechnen', () => {
  const texte = SZENARIEN.flatMap((s) => (['schlampig', 'gefaehrlich'] as const).flatMap((a) => werteAus(spiele(optionen(s.id), a).protokoll).fehler.map((f) => f.richtig)))
  expect(texte.filter((x) => /Countdown|Rechne/.test(x))).toEqual([])
})

test('Mayday ignoriert: beide Fristen kritisch', () => {
  const r = werteAus(spiele(optionen('mayday'), 'gefaehrlich').protokoll)
  expect(r.fehler.filter((f) => f.kritisch).map((f) => f.titel)).toEqual(expect.arrayContaining(['Mayday nicht bestätigt', 'Mayday nicht weitergemeldet', 'Trupps waren ohne Sicherheitstrupp im Gebäude']))
})
test('Rolle Gruppenführer: Rettung und neuer Sicherheitstrupp selbst veranlasst', () => {
  const r = werteAus(spiele(optionen('mayday', { rolle: 'gf' })).protokoll)
  expect(r.fehler).toEqual([]); expect(r.bestanden).toBe(true)
})
test('Trupp geht mit weniger als 270 bar vor: kritischer Fehler', () => {
  const r = werteAus(spiele(optionen('scheune'), 'gut', 5400, false).protokoll)
  expect(r.fehler.filter((f) => f.kritisch).map((f) => f.titel)).toContainEqual(expect.stringContaining('ging mit zu wenig Luft vor'))
  expect(r.bestanden).toBe(false)
})

describe('Szenarien nach echten Unfällen', () => {
  const lauf = (id: string) => { const s = spiele(optionen(id)); return { s, sim: s.protokoll.eintraege.flatMap((x) => (x.quelle === 'sim' ? [{ t: x.t, e: x.e }] : [])) } }
  test('Hintergrund ist vollständig, und die Namen passen zur Einlage „ähnliche Namen“', () => {
    const v = SZENARIEN.filter((s) => s.vorbild)
    expect(v.map((s) => s.nr)).toEqual([16, 17, 18, 19])
    for (const s of v) expect(Object.values(s.vorbild!).every((x) => x.length > 5)).toBe(true)
    for (const s of SZENARIEN) { const n = s.trupps.flatMap((t) => t.mitglieder.map((m) => m.name)); expect(new Set(n).size).toBe(n.length); expect(n).not.toContain('Meinhard') }
  })
  test('16: Die Rückzugsgrenze kommt vor der ersten festen Abfrage', () => {
    const { sim } = lauf('luft-geht-schneller'), start = sim.find((x) => x.e.typ === 'phase' && x.e.trupp === 'at' && x.e.phase === 'anmarsch')!.t
    const befehl = sim.find((x) => x.e.typ === 'funk' && x.e.spruch.von === 'du' && x.e.spruch.art === 'rueckzug' && x.e.spruch.an === 'at')!.t
    expect(befehl - start).toBeLessThan(600)
  })
  test('17 und 18: Auf dem Kanal ist auch für Einsteiger viel los', () => {
    for (const id of ['nachloescharbeiten', 'keller-restdruck']) expect(lauf(id).sim.filter((x) => x.e.typ === 'funk' && x.e.spruch.von === 'fremd').length).toBeGreaterThan(5)
    expect(lauf('nachloescharbeiten').sim.some((x) => x.e.typ === 'mayday' && x.e.trupp === 'wo_at')).toBe(true)
  })
  test('19: Der Trupp meldet den Ortswechsel, der Mayday kommt von dort', () => {
    const texte = lauf('trupp-geht-weiter').sim.flatMap((x) => (x.e.typ === 'funk' && x.e.spruch.von === 'at' ? [x.e.spruch.text] : []))
    const weiter = texte.findIndex((x) => x.includes('in den Dachstuhl')), mayday = texte.findIndex((x) => x.includes('Mayday'))
    expect(weiter).toBeGreaterThan(0); expect(mayday).toBeGreaterThan(weiter); expect(texte[mayday]).toContain('Dachgeschoss')
  })
})
