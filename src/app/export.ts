import { zipSync } from 'fflate'
import type { Aufnahme } from './aufnahme'
import type { Sitzung } from './sitzung'
import { ARTEN, gross, uhrzeit } from '../ui/hilfen'

/** Tafel als CSV für Excel (Semikolon, UTF-8 mit BOM). Enthält nur, was der Übende eingetragen hat. */
export function tafelCsv(s: Sitzung): string {
  // Führende Rechenzeichen entschärfen, sonst führt Excel eine Eingabe als Formel aus
  const feld = (x: string | number | undefined) => { const t = String(x ?? ''); return `"${(/^[=+\-@]/.test(t) ? `'${t}` : t).replace(/"/g, '""')}"` }
  const zeilen = s.tafel.trupps.flatMap((t) => (t.eintraege.length ? t.eintraege : [null]).map((e) =>
    [t.id, gross(t.rufname), t.fahrzeug, t.personen.filter(Boolean).join(', '), e ? uhrzeit(s.szenario.beginn, e.t, true) : '', e ? ARTEN[e.art] : 'In Bereitstellung', e?.druck ?? t.anfangsdruck ?? '', e?.text ?? ''].map(feld).join(';')))
  return '\ufeff' + [['ÜBUNG, kein echter Einsatz', s.szenario.titel].map(feld).join(';'), ['Trupp', 'Rufname', 'Fahrzeug', 'Personen', 'Uhrzeit', 'Eintrag', 'Druck in bar', 'Text'].map(feld).join(';'), ...zeilen].join('\r\n')
}

export function lade(inhalt: Blob | Promise<Blob>, name: string) {
  void Promise.resolve(inhalt).then((b) => {
    const a = document.createElement('a'), url = URL.createObjectURL(b)
    a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000)
  })
}

/** Eigene Funksprüche als WAV mit einer Textdatei dazu. */
export async function aufnahmenZip(s: Sitzung, aufnahmen: Record<number, Aufnahme>): Promise<Blob> {
  const dateien: Record<string, Uint8Array> = {}, zeilen = [`${s.protokoll.durchgang.titel}, Übung, kein echter Einsatz`, '']
  for (const e of s.protokoll.eintraege) {
    if (e.quelle !== 'sim' || e.e.typ !== 'funk') continue
    const f = e.e.spruch, a = aufnahmen[f.nr]
    if (!a) continue
    const zeit = uhrzeit(s.szenario.beginn, e.t, true), name = `${String(f.nr).padStart(3, '0')}_${zeit.replaceAll(':', '-')}.wav`
    dateien[name] = new Uint8Array(await a.wav.arrayBuffer())
    zeilen.push(`${zeit}  ${name}`, `  Gesagt:      ${a.text || '(kein Text)'}`, `  Ausgewählt:  ${f.text}`, '')
  }
  dateien['Abschrift.txt'] = new TextEncoder().encode('\ufeff' + zeilen.join('\r\n'))
  return new Blob([new Uint8Array(zipSync(dateien, { level: 6 }))], { type: 'application/zip' })
}
