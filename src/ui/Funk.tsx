import { useEffect } from 'react'
import { useLaden } from '../app/laden'
import { SCHWIERIGKEIT, TASTE_TAUSCHEN } from '../rules/regeln'
import type { RufId } from '../radio/bausteine'
import type { NachrichtArt } from '../sim/typen'
import { gross, sprecherName, Symbol, uhrzeit } from './hilfen'

const AN_TRUPP: [NachrichtArt, string][] = [['druckabfrage', 'Druckabfrage'], ['verstanden', 'Verstanden'], ['wiederholen', 'Bitte wiederholen'], ['lage', 'Lage?'], ['rueckzug', 'Rückzug antreten'], ['tauschen', TASTE_TAUSCHEN], ['zusammenbleiben', 'Zusammenbleiben'], ['mayday_bestaetigt', 'Mayday bestätigen']]
const AN_GF: [NachrichtArt, string][] = [['gf_stand', 'Stand melden'], ['gf_rueckzug', 'Tritt Rückzug an'], ['gf_keine_antwort', 'Antwortet nicht'], ['gf_mayday', 'Mayday melden'], ['gf_sitr_fehlt', 'Neuer Sicherheitstrupp'], ['verstanden', 'Verstanden'], ['wiederholen', 'Bitte wiederholen']]
const OHNE_BEZUG = ['gf_sitr_fehlt', 'verstanden', 'wiederholen', 'neuer_sitr']

/** Weiche Trennstellen, damit sieben Empfänger nebeneinander passen. */
const trennbar = (n: string) => n.replace(/^(Wörnitz|Schillingsfürst|Dombühl) /, '$1\n').replace(/(ruppen|icherheits|ngriffs|asser|chlauch|ereit)(?=[a-z])/, '$1\u00ad')

export function Funkgeraet() {
  const { sitzung, funk, waehleFunk, taste, spricht, funktextAn, setze, funkMeldung, pause } = useLaden()
  const s = sitzung!, d = s.protokoll.durchgang, gfRolle = d.rolle === 'gf'

  // Leertaste = Sprechtaste, außer beim Tippen
  useEffect(() => {
    const tippt = (e: KeyboardEvent) => e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && (e.target as HTMLInputElement).type !== 'checkbox'
    const ab = (e: KeyboardEvent) => { if (e.code === 'Space' && !tippt(e)) { e.preventDefault(); if (!e.repeat) taste(true) } }
    const auf = (e: KeyboardEvent) => { if (e.code === 'Space' && !tippt(e)) { e.preventDefault(); taste(false) } }
    const weg = () => taste(false)
    window.addEventListener('keydown', ab); window.addEventListener('keyup', auf); window.addEventListener('blur', weg)
    return () => { window.removeEventListener('keydown', ab); window.removeEventListener('keyup', auf); window.removeEventListener('blur', weg) }
  }, [taste])

  const sprueche = s.protokoll.eintraege.flatMap((e) => (e.quelle === 'sim' && e.e.typ === 'funk' ? [{ t: e.t, f: e.e.spruch }] : []))
  // Der erste Trupp ist immer wählbar, die anderen erst, wenn sie sich gemeldet haben
  const bekannt = d.trupps.map((t) => t.id).filter((id, i) => i === 0 || s.sim.steht || sprueche.some((x) => x.f.von === id))
  const empf: (RufId | 'gf')[] = [...bekannt, 'gf']
  const sendet = s.sim.sendet, belegt = !!sendet
  // Wer auf Antwort wartet, hat den Kanal. Das hat der Übende schon gehört.
  const ruft = s.sim.offen.at(-1)?.f.von ?? null
  const sek = SCHWIERIGKEIT.wirkung.funktextSekunden[d.schwierigkeit.funktext]
  const sichtbar = (t: number, dauer: number) => funktextAn ?? (sek === null || (sek! > 0 && s.sim.t - t - dauer < sek!))
  const an = funk.an !== 'gf' && !bekannt.includes(funk.an) ? bekannt[0] ?? 'gf' : funk.an
  useEffect(() => { if (an !== funk.an) waehleFunk({ an }) }, [an, funk.an, waehleFunk])
  const rettung = gfRolle && an !== 'gf' && !!s.szenario.trupps.find((t) => t.id === an && (t.sicherheit || t.reserve))
  const arten: [NachrichtArt, string][] = an === 'gf' ? (gfRolle ? [['neuer_sitr', 'Neuer Sicherheitstrupp']] : AN_GF) : AN_TRUPP.map((x) => (rettung && x[0] === 'zusammenbleiben' ? ['rettung', 'Zur Rettung vorgehen'] : x))
  const mitBezug = (an === 'gf' && !gfRolle) || rettung
  const bezugListe = bekannt.filter((id) => id !== an)
  const bezug = funk.bezug && bezugListe.includes(funk.bezug) ? funk.bezug : bezugListe[0] ?? null
  useEffect(() => { if (mitBezug && bezug !== funk.bezug) waehleFunk({ bezug }) }, [mitBezug, bezug, funk.bezug, waehleFunk])

  return (
    <footer className="funk flaeche" data-tour="funk" aria-label="Funkgerät">
      <div className="funklog">
        <div className="kanal">
          <b className={belegt || spricht || ruft ? 'aktiv' : ''}>{funkMeldung ?? (pause ? 'Pause' : spricht ? 'Du sendest' : sendet ? `${sprecherName(sendet.von)} spricht` : ruft ? `${sprecherName(ruft)} wartet auf Antwort` : 'Kanal frei')}</b>
          {(belegt || spricht || !ruft) && <span className={`pegel ${belegt || spricht ? 'laut' : ''}`} aria-hidden="true">{Array.from({ length: 18 }, (_, i) => <i key={i} />)}</span>}
          {d.modus === 'ueben' && <label className="schalter"><input type="checkbox" checked={funktextAn ?? d.schwierigkeit.funktext === 0} onChange={(e) => setze({ funktextAn: e.target.checked })} /><i />Funktext</label>}
        </div>
        <ol aria-live="polite">
          {sprueche.slice(-3).map(({ t, f }) => (
            <li key={f.nr}><time>{uhrzeit(s.szenario.beginn, t)}</time><p><b>{sprecherName(f.von)}</b> {f.von === 'du' || sichtbar(t, f.dauer) ? f.text : <span className="leise">Funkspruch</span>}</p></li>
          ))}
          {!sprueche.length && !s.sim.steht && <li className="leise">Gleich melden sich die Trupps.</li>}
        </ol>
      </div>
      <div className="funkwahl">
        <div className={`wahlreihe ${empf.length > 7 ? 'viele zweireihig' : empf.length > 4 ? 'viele' : ''}`} role="group" aria-label="Empfänger">{empf.map((e) => { const n = e === 'gf' ? (gfRolle ? 'Bereitstellung' : 'Gruppenführer') : gross(sprecherName(e)); return <button key={e} type="button" aria-label={n} className={ruft === e && !belegt ? 'ruft' : ''} aria-pressed={an === e} onClick={() => waehleFunk({ an: e })}>{trennbar(n)}</button> })}</div>
        <div className="meldungen" role="group" aria-label="Meldung">
          {arten.map(([id, text]) => <button key={id} type="button" data-tour={id} className={id.includes('mayday') ? 'mayday' : id === 'tauschen' ? 'zweizeilig' : ''} aria-pressed={funk.art === id} onClick={() => waehleFunk({ art: id })}>{text.replace(': ', ':\n')}</button>)}
          {mitBezug && <label className={`bezug ${an === 'gf' && OHNE_BEZUG.includes(funk.art) ? 'egal' : ''}`}>über<select value={bezug ?? ''} onChange={(e) => waehleFunk({ bezug: e.target.value as RufId })}>{bezugListe.map((id) => <option key={id} value={id}>{sprecherName(id)}</option>)}</select></label>}
        </div>
      </div>
      <button type="button" data-tour="taste" className={`sprechtaste ${spricht ? 'sendet' : belegt ? 'belegt' : ''}`} disabled={pause}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); taste(true) }} onPointerUp={() => taste(false)} onPointerCancel={() => taste(false)}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (!e.repeat) taste(true) } }} onKeyUp={(e) => { if (e.key === 'Enter') taste(false) }} onContextMenu={(e) => e.preventDefault()}>
        <Symbol name="mikro" gr={28} /><b>{spricht ? 'Du sendest' : belegt ? 'Kanal belegt' : 'Sprechen'}</b><small>{spricht ? 'Loslassen, wenn du fertig bist' : belegt ? 'Warte, bis frei ist' : 'Leertaste halten'}</small>
      </button>
    </footer>
  )
}
