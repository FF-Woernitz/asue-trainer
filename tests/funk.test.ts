import { describe, expect, test } from 'vitest'
import index from '../content/audio-index.json'
import { alsText, b, BAUSTEINE, zahlwort, ziffern, type RufId } from '../src/radio/bausteine'
import { bausteineFuer, STIMMEN, type Clipstimme } from '../src/radio/stimmen'
import { schwierigkeitFuer } from '../src/rules/regeln'
import { befehl, neueSimulation, tick } from '../src/sim/kern'
import { SZENARIEN } from '../src/sim/szenario'
import type { Nachricht, SimEreignis, SimState } from '../src/sim/typen'
import { werteAus } from '../src/scoring/auswertung'
import { optionen, spiele } from './spieler'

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
  test('„Bitte wiederholen“ bringt den ganzen Funkspruch noch einmal, nicht nur die Drücke', () => {
    const wiederhole = (s: SimState) => { const n = sprich(s, { an: 'at', art: 'wiederholen' }); return { s: n, f: stationen(lauf(n, 8).e)[0]! } }
    let s = start().s
    expect(wiederhole(s).f.text).toBe('Atemschutzüberwachung von Angriffstrupp. Wir melden uns an. Berger drei-null-null, Kern zwo-neun-null bar. Kommen.')
    // Auch beim zweiten Nachfragen
    const erste = wiederhole(s); expect(wiederhole(lauf(erste.s, 8).s).f.text).toBe(erste.f.text)
    s = lauf(sprich(s, { an: 'at', art: 'lage' }), 5).s; expect(s.trupps[0]!.letzte!.art).toBe('lage')
    expect(wiederhole(s).f.text).toBe(s.trupps[0]!.letzte!.text)
  })
  test('Der Mayday wird im vollen Wortlaut wiederholt', () => {
    const o = optionen('mayday'), m = spiele(o).protokoll.eintraege.flatMap((x) => (x.quelle === 'sim' && x.e.typ === 'mayday' ? [{ t: x.t, an: x.e.trupp }] : []))[0]!
    const s = spiele(o, 'gut', m.t + 1).sim, text = s.trupps.find((x) => x.id === m.an)!.letzte!.text
    expect(text).toContain('Mayday, mayday, mayday')
    expect(stationen(lauf(sprich(s, { an: m.an, art: 'wiederholen' }), 8).e)[0]!.text).toBe(text)
  })
  test('Verstümmelte Meldung ist auf Nachfrage klar', () => {
    let gefunden = 0
    for (let seed = 1; seed < 40 && gefunden < 5; seed++) {
      let s = lauf(neueSimulation(optionen('zwei-trupps-versetzt', { seed, schwierigkeit: { ...schwierigkeitFuer('Einsteiger'), stoerungen: 2 } })), 118).s
      const r = lauf(s, 14); const f = funk(r.e).find((x) => x.unklar && x.von === 'at')
      if (!f) continue
      gefunden++; expect(f.text).toContain('…')
      s = r.s; while (s.sendet || s.takt < s.freiAb) s = lauf(s, 0.25).s
      s = befehl(s, { typ: 'taste_an' }).state; s = lauf(s, 1).s
      const w = funk(lauf(befehl(s, { typ: 'taste_los', nachricht: { an: 'at', art: 'wiederholen' } }).state, 12).e).find((x) => x.art === 'wiederholung')!
      expect(w.text).not.toContain('…'); expect(w.text.split(' Berger')[0]).toBe(f.text.split(' Berger')[0]); expect(w.werte).toEqual(f.werte)
    }
    expect(gefunden).toBe(5)
  })
})
/** Drückt, sobald der Kanal frei ist, und spricht eine Sekunde. */
const sprich = (s: SimState, nachricht: Nachricht) => {
  while (s.sendet || s.takt < s.freiAb) s = lauf(s, 0.25).s
  return befehl(lauf(befehl(s, { typ: 'taste_an' }).state, 1).s, { typ: 'taste_los', nachricht }).state
}
const stationen = (e: SimEreignis[]) => funk(e).filter((f) => f.von !== 'du')
describe('Immer nur ein Gespräch', () => {
  test('Ohne Antwort ruft der Trupp immer wieder, die anderen sieben warten', () => {
    const f = stationen(lauf(neueSimulation(optionen('acht-trupps')), 400).e)
    expect(new Set(f.map((x) => x.von)).size).toBe(1); expect(f.length).toBeGreaterThan(12)
    const wieder = f.filter((x) => x.erneut !== undefined)
    expect(wieder.length).toBeGreaterThan(10)
    for (const x of wieder) { const davor = f.find((y) => y.nr === x.erneut)!; expect([x.text, x.werte]).toEqual([davor.text, davor.werte]) }
  })
  test('Erst „Verstanden“ an den richtigen Trupp beendet das Rufen, dann ist der nächste dran', () => {
    const r = lauf(neueSimulation(optionen('acht-trupps')), 60), erster = stationen(r.e)[0]!.von as RufId
    const falsch = lauf(sprich(r.s, { an: erster === 'si' ? 'at' : 'si', art: 'verstanden' }), 40)
    expect(stationen(falsch.e).length).toBeGreaterThan(0); expect(stationen(falsch.e).every((x) => x.von === erster)).toBe(true)
    const richtig = stationen(lauf(sprich(falsch.s, { an: erster, art: 'verstanden' }), 12).e)
    expect(richtig[0]!.von).not.toBe(erster); expect(richtig[0]!.erneut).toBeUndefined()
  })
  test('Fragst du einen Trupp ab, antwortet erst er, auch wenn ein anderer noch wartet', () => {
    let s = neueSimulation(optionen('zwei-trupps-versetzt'))
    s = lauf(s, 11).s; s = lauf(sprich(s, { an: 'at', art: 'verstanden' }), 60).s
    const wartet = s.offen.at(-1)!.f.von as RufId; expect(wartet).not.toBe('at')
    const f = stationen(lauf(sprich(s, { an: 'at', art: 'druckabfrage' }), 60).e)
    expect(f[0]).toMatchObject({ von: 'at', art: 'druck' })
    expect(f.slice(1).every((x) => x.von === 'at')).toBe(true) // „Kommen“ gilt jetzt für ihn
    const g = stationen(lauf(sprich(lauf(sprich(s, { an: 'at', art: 'druckabfrage' }), 12).s, { an: 'at', art: 'verstanden' }), 12).e)
    expect(g[0]!.von).toBe(wartet); expect(g[0]!.erneut).toBeDefined()
  })
  test('Nur ein Mayday darf dazwischen, und er wiederholt sich bis zur Bestätigung', () => {
    const o = optionen('mayday'), um = spiele(o).protokoll.eintraege.find((x) => x.quelle === 'sim' && x.e.typ === 'mayday')!
    const not = um.quelle === 'sim' && um.e.typ === 'mayday' ? um.e.trupp : null
    // Kurz davor fragt die ASÜ einen anderen Trupp ab und antwortet ihm dann nicht mehr
    const vorher = spiele(o, 'gut', um.t - 30).sim, anderer = vorher.trupps.find((x) => x.id !== not && x.phase !== 'wartet')!.id
    const f = stationen(lauf(sprich(vorher, { an: anderer, art: 'druckabfrage' }), 110).e)
    const i = f.findIndex((x) => x.art === 'mayday')
    expect(i).toBeGreaterThan(0); expect(f.slice(0, i).every((x) => x.von === anderer)).toBe(true)
    expect(f.slice(i).every((x) => x.art === 'mayday' && x.von === not)).toBe(true); expect(f.length - i).toBeGreaterThan(2)
  })
  test.each(['acht-trupps', 'acht-trupps-mayday', 'werkstatt-funkloch', 'menschenrettung'])('%s: Niemand funkt in ein laufendes Gespräch', (id) => {
    for (const seed of [1, 2, 3]) {
      const s = spiele(optionen(id, { seed, schwierigkeit: schwierigkeitFuer('Einsatznah') }))
      let offen: string | null = null
      const dazwischen: string[] = []
      for (const e of s.protokoll.eintraege) {
        if (e.quelle !== 'sim' || e.e.typ !== 'funk') continue
        const x = e.e.spruch
        if (x.von === 'du') { if (x.an === offen || x.art !== 'verstanden') offen = null; continue }
        if (offen && x.von !== offen && x.art !== 'mayday' && x.art !== 'gf_mayday_selbst') dazwischen.push(`${x.von} in ${offen}: ${x.text}`)
        offen = x.teile.at(-1)?.k === 'kommen' ? x.von : null
      }
      expect(dazwischen).toEqual([])
    }
  })
  test('Wer nicht antwortet, verliert Punkte und erfährt warum', () => {
    const r = werteAus(spiele(optionen('zwei-trupps-versetzt'), 'gut', 2400, true, undefined, false).protokoll)
    expect(r.fehler.map((x) => x.titel)).toContain('Trupps mussten nachrufen')
    expect(r.kriterien.find((k) => k.id === 'funk')!.ergebnis).toContain('Nachrufe')
  })
  test('In der Tour steht die Uhr, da drängelt niemand', () => {
    const s = neueSimulation(optionen('zwei-trupps-versetzt')); const w = lauf(s, 11).s; w.steht = true
    expect(stationen(lauf(w, 120).e)).toEqual([])
  })
})
test('tick und befehl verändern den alten Zustand nicht', () => {
  const s = tick(neueSimulation(optionen('mayday')), 700).state, vorher = JSON.stringify(s)
  tick(s, 300); const an = befehl(s, { typ: 'taste_an' }).state; tick(an, 1); befehl(an, { typ: 'taste_los', nachricht: { an: 'at', art: 'rueckzug' } })
  expect(JSON.stringify(s)).toBe(vorher)
})
