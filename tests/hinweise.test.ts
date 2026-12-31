import { expect, test } from 'vitest'
import { hinweise } from '../src/scoring/hinweise'
import { optionen, spiele } from './spieler'

test('Hinweise verraten nie den wahren Druck: gleiche Meldungen, gleiche Hinweise', () => {
  const s = spiele(optionen('zwei-trupps-versetzt'), 'gut', 900)
  const ohne = { ...s.protokoll, eintraege: s.protokoll.eintraege.filter((e) => !(e.quelle === 'sim' && ['wahr', 'phase', 'grenze', 'stumm'].includes(e.e.typ))) }
  expect(hinweise(ohne, s.tafel, s.sim.t, 0)).toEqual(hinweise(s.protokoll, s.tafel, s.sim.t, 0))
})
