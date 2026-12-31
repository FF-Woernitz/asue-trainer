import { describe, expect, test } from 'vitest'
import index from '../content/audio-index.json'
import { alsText, b, BAUSTEINE, zahlwort, ziffern } from '../src/radio/bausteine'
import { bausteineFuer, STIMMEN, type Clipstimme } from '../src/radio/stimmen'
import { schwierigkeitFuer } from '../src/rules/regeln'
import { befehl, neueSimulation, tick } from '../src/sim/kern'
import { SZENARIEN } from '../src/sim/szenario'
import type { SimEreignis, SimState } from '../src/sim/typen'
import { optionen } from './spieler'

const lauf = (s: SimState, sek: number) => { const r = tick(s, sek); return { s: r.state, e: r.events.map((x) => x.e) } }
const funk = (e: SimEreignis[]) => e.flatMap((x) => (x.typ === 'funk' ? [x.spruch] : []))

test('Zahlen klingen wie im Funk', () => {
  expect(zahlwort(280)).toBe('zwohundertachtzig'); expect(zahlwort(110)).toBe('einhundertzehn'); expect(zahlwort(50)).toBe('fünfzig'); expect(zahlwort(0)).toBe('null')
  expect(alsText([b('name_Kern'), ...ziffern(160), b('kommen')])).toBe('Kern eins-sechs-null. Kommen.')
})
test('Zu jedem Satzbaustein gibt es einen Clip, auch die Namen aller Szenarien', () => {
  for (const c of Object.keys(index) as Clipstimme[]) expect(bausteineFuer(c).filter((k) => !(k in index[c]))).toEqual([])
  for (const s of Object.values(STIMMEN)) expect(index).toHaveProperty(s.clip)
  for (const s of SZENARIEN) for (const t of s.trupps) for (const m of t.mitglieder) expect(BAUSTEINE).toHaveProperty(`name_${m.name}`)
})
describe('Kanal', () => {
  const start = () => lauf(neueSimulation(optionen('zwei-trupps-versetzt')), 11)
  test('Sprechen bei belegtem Kanal gibt Sperrton und sendet nichts', () => {
    const { s } = start(); expect(s.sendet).not.toBeNull()
    const r = befehl(s, { typ: 'taste_an' }); expect(r.events.map((x) => x.e.typ)).toEqual(['sperrton'])
    expect(befehl(r.state, { typ: 'taste_los', nachricht: { an: 'at', art: 'lage' } }).events).toEqual([])
  })
  test('Zu kurz gedrückt geht nicht raus, danach antwortet der Trupp', () => {
    let s = lauf(start().s, 15).s
    s = befehl(s, { typ: 'taste_an' }).state; s = lauf(s, 0.25).s
    let r = befehl(s, { typ: 'taste_los', nachricht: { an: 'at', art: 'druckabfrage' } }); expect(r.events[0]!.e.typ).toBe('zu_kurz')
    s = lauf(r.state, 2).s; s = befehl(s, { typ: 'taste_an' }).state; s = lauf(s, 1).s
    r = befehl(s, { typ: 'taste_los', nachricht: { an: 'at', art: 'druckabfrage' } }); expect(r.events[0]!.e.typ).toBe('funk')
    const f = funk(lauf(r.state, 8).e); expect(f[0]).toMatchObject({ von: 'at', art: 'druck' }); expect(f[0]!.text).toMatch(/Berger 300, Kern 290 bar\. Kommen\./)
  })
  test('Nie sprechen zwei gleichzeitig', () => {
    const r = tick(neueSimulation(optionen('menschenrettung', { schwierigkeit: { ...schwierigkeitFuer('Einsatznah') } })), 1500)
    let frei = 0
    for (const x of r.events) if (x.e.typ === 'funk') { expect(x.t).toBeGreaterThanOrEqual(frei - 0.3); frei = x.t + x.e.spruch.dauer }
  })
  test('Verstümmelte Meldung ist auf Nachfrage klar', () => {
    let gefunden = 0
    for (let seed = 1; seed < 40 && gefunden < 5; seed++) {
      let s = lauf(neueSimulation(optionen('zwei-trupps-versetzt', { seed, schwierigkeit: { ...schwierigkeitFuer('Einsteiger'), stoerungen: 2 } })), 118).s
      const r = lauf(s, 14); const f = funk(r.e).find((x) => x.unklar && x.von === 'at')
      if (!f) continue
      gefunden++; expect(f.text).toContain('…')
      s = lauf(r.s, 14).s; s = befehl(s, { typ: 'taste_an' }).state; s = lauf(s, 1).s
      const w = funk(lauf(befehl(s, { typ: 'taste_los', nachricht: { an: 'at', art: 'wiederholen' } }).state, 12).e).find((x) => x.art === 'wiederholung')!
      expect(w.text).not.toContain('…'); expect(w.werte).toEqual(f.werte)
    }
    expect(gefunden).toBe(5)
  })
})
test('tick und befehl verändern den alten Zustand nicht', () => {
  const s = tick(neueSimulation(optionen('mayday')), 700).state, vorher = JSON.stringify(s)
  tick(s, 300); const an = befehl(s, { typ: 'taste_an' }).state; tick(an, 1); befehl(an, { typ: 'taste_los', nachricht: { an: 'at', art: 'rueckzug' } })
  expect(JSON.stringify(s)).toBe(vorher)
})
