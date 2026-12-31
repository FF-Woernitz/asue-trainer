import { expect, test } from 'vitest'
import { bereinige } from '../src/app/abschrift'

test('Mitschrift: gleich klingende Verschreiber werden richtig geschrieben', () => {
  expect(bereinige(' Angriffstrupp von Artenschutzüberwachung,\n Drucker-Frage, kommen.')).toBe('Angriffstrupp von Atemschutzüberwachung, Druckabfrage, kommen.')
  expect(bereinige('Mede verstanden, niedrigster Druck 190 Bar, Ende.')).toBe('Mayday verstanden, niedrigster Druck 190 bar, Ende.')
  expect(bereinige('Schillings Fürstwassertrupp, noch 21bar.')).toBe('Schillingsfürst Wassertrupp, noch 21 bar.')
})
test('Mitschrift: echte Wörter und Werte bleiben, wie sie gesprochen wurden', () => {
  for (const t of ['Trupp hat sich gemeldet, 210 bar.', 'Berge und Kern im Rückzug.', 'Ja.', 'Wir vermeiden den Keller.']) expect(bereinige(t)).toBe(t)
})
test('Mitschrift: Unverständliches ergibt keinen Text', () => {
  for (const t of ['', ' ', '...', 'Скидносте нажав им.']) expect(bereinige(t)).toBe('')
})
