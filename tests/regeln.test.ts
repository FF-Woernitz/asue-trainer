import { describe, expect, test } from 'vitest'
import { FWDV7, minutenBisRueckzug, rueckzugsdruck, schwierigkeitFuer, stufenName, umkehrdruckVorZiel } from '../src/rules/regeln'
import { druckNach } from '../src/sim/luft'

describe('Pflicht-Testfälle aus PLAN.md 2.2', () => {
  test.each([[300, 260, 80, 21.6], [300, 250, 100, 18.0]])('%i → %i bar: Rückzug bei %i bar nach %d min', (a, z, rz, min) => {
    expect(rueckzugsdruck(a, z)).toBe(rz)
    expect(minutenBisRueckzug(a, z, 6)).toBeCloseTo(min, 1)
  })
  test('bei 78 l/min sind 80 bar schon nach 13,8 min erreicht', () => {
    expect(minutenBisRueckzug(300, 260, 6, 78)).toBeCloseTo(13.8, 1)
    expect(druckNach(260, 78, 1, 6, 13.846 * 60)).toBeCloseTo(80, 0)
  })
  test('nie unter 50 bar', () => expect(rueckzugsdruck(300, 290)).toBe(50))
  test('Umkehr vor dem Ziel bei 2/3', () => { expect(umkehrdruckVorZiel(300)).toBe(200); expect(umkehrdruckVorZiel(270)).toBe(180) })
  test('Regeneration ohne Rechenregel', () => expect(minutenBisRueckzug(300, 260, FWDV7.flaschenvolumen.regeneration)).toBeNull())
})
test('Abweichung von einer Stufe heißt „Eigene“', () => {
  expect(stufenName(schwierigkeitFuer('Geübt'))).toBe('Geübt')
  expect(stufenName({ ...schwierigkeitFuer('Geübt'), hinweise: 2 })).toBe('Eigene')
})
