import { describe, expect, test } from 'vitest'
import { FWDV7 } from '../src/rules/regeln'
import { brauchtRueckfrage, neueTafel, pruefeAlarme, startHindernisse, warnungVorZiel, wende, type Tafel, type TafelAktion } from '../src/tafel/tafel'

const tu = (t: Tafel, a: TafelAktion, um = 0) => { const r = wende(t, a, um); if (r.fehler) throw new Error(r.fehler); return r.tafel }
const daten = { rufname: 'Angriffstrupp', fahrzeug: '40/1', personen: ['Berger', 'Kern'], anfangsdruck: 300 }
const laeuft = (profil = FWDV7) => tu(tu(neueTafel(profil), { typ: 'anlegen', daten }), { typ: 'starten', id: 1 }, 100)

describe('Bedienablauf PLAN.md 3.1', () => {
  test('1 Anlegen, höchstens fünf Personen', () => {
    let t = tu(neueTafel(), { typ: 'anlegen' })
    t = tu(t, { typ: 'aendern', id: 1, daten: { personen: ['a', 'b', 'c', 'd', 'e', 'f'] } })
    expect(t.trupps[0]!.personen).toHaveLength(5)
  })
  test('2 Start nennt den fehlenden Punkt', () => {
    const start = (d: object, vorher = neueTafel()) => { const t = tu(vorher, { typ: 'anlegen', daten: { ...daten, ...d } }); return startHindernisse(t, t.trupps.at(-1)!).join(' ') }
    expect(start({ personen: ['', 'Kern'] })).toContain('Truppführer')
    expect(start({ personen: ['Berger', ''] })).toContain('Truppmann')
    expect(start({ personen: ['Berger', 'berger'] })).toContain('doppelt')
    expect(start({ personen: ['Adler', 'Kern'] }, tu(neueTafel(), { typ: 'anlegen', daten }))).toContain('Kern ist doppelt')
    expect(start({ anfangsdruck: null })).toContain('Anfangsdruck fehlt')
    expect(start({ anfangsdruck: 260 })).toContain('270 bar')
    expect(start({ anfangsdruck: 270 })).toBe('')
    expect(wende(tu(neueTafel(), { typ: 'anlegen' }), { typ: 'starten', id: 1 }, 0).fehler).toBeTruthy()
  })
  test('3 Ziel und Rückzug nur einmal', () => {
    let t = tu(laeuft(), { typ: 'eintragen', id: 1, art: 'ziel', druck: 260 }, 340)
    expect(wende(t, { typ: 'eintragen', id: 1, art: 'ziel', druck: 250 }, 350).fehler).toBeTruthy()
    t = tu(t, { typ: 'eintragen', id: 1, art: 'rueckzug', druck: 90 }, 900)
    expect(t.trupps[0]!.status).toBe('rueckzug')
    expect(wende(t, { typ: 'eintragen', id: 1, art: 'rueckzug', druck: 80 }, 950).fehler).toBeTruthy()
  })
  test('4 Rückfrage, wenn der Druck nicht niedriger ist', () => {
    const t = tu(laeuft(), { typ: 'eintragen', id: 1, art: 'ziel', druck: 260 }, 340).trupps[0]!
    expect(brauchtRueckfrage(t, 270)).toBe(true); expect(brauchtRueckfrage(t, 260)).toBe(true); expect(brauchtRueckfrage(t, 250)).toBe(false)
  })
  test('4 Abfragetimer fest: 10, 20, dann alle 10 Minuten', () => {
    let t = laeuft()
    expect(t.trupps[0]!.naechsteAbfrage).toBe(700)
    t = tu(t, { typ: 'eintragen', id: 1, art: 'ziel', druck: 260 }, 340); expect(t.trupps[0]!.naechsteAbfrage).toBe(700)
    t = tu(t, { typ: 'eintragen', id: 1, art: 'abfrage', druck: 210 }, 660); expect(t.trupps[0]!.naechsteAbfrage).toBe(1300)
    t = tu(t, { typ: 'eintragen', id: 1, art: 'abfrage', druck: 130 }, 1310); expect(t.trupps[0]!.naechsteAbfrage).toBe(1900)
  })
  test('4 Abfragetimer nach Eingabe startet neu', () => {
    const t = tu(laeuft({ ...FWDV7, abfragetimer: 'nach_eingabe' }), { typ: 'eintragen', id: 1, art: 'ziel', druck: 260 }, 340)
    expect(t.trupps[0]!.naechsteAbfrage).toBe(940)
  })
  test('5 Rückzugsdruck und Restminuten nach „Ziel erreicht“', () => {
    const x = tu(laeuft(), { typ: 'eintragen', id: 1, art: 'ziel', druck: 260 }, 340).trupps[0]!
    expect(x.rueckzugsdruck).toBe(80); expect((x.rueckzugUm! - 340) / 60).toBeCloseTo(21.6, 1)
  })
  test('6 Alarm bei fälliger Abfrage und Rückzugszeit, endet erst mit Bestätigung', () => {
    let t = tu(laeuft(), { typ: 'eintragen', id: 1, art: 'ziel', druck: 260 }, 340)
    expect(pruefeAlarme(t, 699).neu).toHaveLength(0)
    let r = pruefeAlarme(t, 700); expect(r.neu).toEqual([{ id: 1, art: 'abfrage' }])
    expect(pruefeAlarme(r.tafel, 701).neu).toHaveLength(0)
    expect(r.tafel.trupps[0]!.alarm!.bestaetigt).toBe(false)
    t = tu(r.tafel, { typ: 'alarm_bestaetigen', id: 1 }, 705); expect(t.trupps[0]!.alarm!.bestaetigt).toBe(true)
    r = pruefeAlarme(t, 1700); expect(r.neu).toEqual([{ id: 1, art: 'rueckzug' }])
  })
  test('6 Alarm sofort, wenn der gemeldete Druck die Grenze erreicht', () => {
    let t = tu(laeuft(), { typ: 'eintragen', id: 1, art: 'ziel', druck: 260 }, 340)
    t = tu(t, { typ: 'eintragen', id: 1, art: 'abfrage', druck: 80 }, 800)
    expect(t.trupps[0]!.alarm).toMatchObject({ art: 'rueckzug', bestaetigt: false })
  })
  test('Warnung ab 210 bar vor dem Ziel, Umkehr erst bei 2/3', () => {
    let t = tu(laeuft(), { typ: 'eintragen', id: 1, art: 'abfrage', druck: 220 }, 400); expect(warnungVorZiel(t, t.trupps[0]!)).toBeNull()
    t = tu(t, { typ: 'eintragen', id: 1, art: 'abfrage', druck: 210 }, 420); expect(warnungVorZiel(t, t.trupps[0]!)).toBe('achtung')
    t = tu(t, { typ: 'eintragen', id: 1, art: 'abfrage', druck: 200 }, 440); expect(warnungVorZiel(t, t.trupps[0]!)).toBe('umkehren')
  })
  test('7 Freie Meldung mit Uhrzeit, 8 Beenden mit Enddruck', () => {
    let t = tu(laeuft(), { typ: 'meldung', id: 1, text: ' Tür geöffnet ' }, 200)
    expect(t.trupps[0]!.eintraege.at(-1)).toEqual({ t: 200, art: 'meldung', text: 'Tür geöffnet' })
    t = tu(t, { typ: 'beenden', id: 1, druck: 60 }, 900)
    expect(t.trupps[0]).toMatchObject({ status: 'fertig', alarm: null }); expect(t.trupps[0]!.eintraege.at(-1)).toMatchObject({ art: 'ende', druck: 60 })
  })
  test('9 Sicherheitstrupp startet wie jeder andere', () => {
    const t = tu(tu(neueTafel(), { typ: 'anlegen', daten: { ...daten, sicherheit: true } }), { typ: 'starten', id: 1 }, 5)
    expect(t.trupps[0]).toMatchObject({ sicherheit: true, status: 'einsatz' })
  })
})
