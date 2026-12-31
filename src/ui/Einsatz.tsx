import { useState } from 'react'
import { audio, eigenerName, TEMPI, useLaden } from '../app/laden'
import { lade, tafelCsv } from '../app/export'
import { FWDV7 } from '../rules/regeln'
import { hinweise } from '../scoring/hinweise'
import { leererTrupp, type TafelTrupp } from '../tafel/tafel'
import { Attrappe, Fenster } from './felder'
import { Funkgeraet } from './Funk'
import { nachname, Symbol, uhrzeit } from './hilfen'
import { ersterReiter, Karte } from './Karte'
import { Schilder } from './Lage'
import { Skizze } from './Skizze'
import { Tour } from './Tour'
import { Truppseite } from './Truppseite'

export function Einsatz() {
  const z = useLaden(), { blatt, setze, tafel, nurEigene, pause, tour } = z
  const s = z.sitzung!, d = s.protokoll.durchgang, t = s.sim.t, eigen = eigenerName(z.wahl)
  const [fenster, setFenster] = useState<'mannschaft' | 'karte' | 'ende' | null>(null)
  const aktive = s.tafel.trupps.filter((x) => x.status !== 'fertig'), fertige = s.tafel.trupps.filter((x) => x.status === 'fertig')
  const einzel = blatt.art === 'trupp' ? s.tafel.trupps.find((x) => x.id === blatt.id) : undefined
  const zeigtFertige = blatt.art === 'fertig' || einzel?.status === 'fertig'
  const gezeigt = (blatt.art === 'fertig' ? fertige : aktive).filter((x) => !nurEigene || x.ueberwacher === eigen)
  const alarm = tour === null ? aktive.find((x) => x.alarm && !x.alarm.bestaetigt) : undefined
  const tipps = tour === null && !s.sim.ende ? hinweise(s.protokoll, s.tafel, t, d.schwierigkeit.hinweise).slice(0, 1) : []
  const zu = () => setFenster(null)

  const lege = () => {
    const id = s.tafel.naechsteId
    tafel({ typ: 'anlegen', daten: { ...leererTrupp(id), ueberwacher: eigen, anfangsdruck: FWDV7.nennfuelldruck } })
    setze({ blatt: { art: 'trupp', id, reiter: 'truppdaten' }, eingabe: null, nurEigene: false })
  }
  const speichere = () => lade(new Blob([tafelCsv(s)], { type: 'text/csv;charset=utf-8' }), `asue-uebung-${s.szenario.id}.csv`)

  return (
    <div className="rahmen einsatz">
      <header className="kopf">
        <button type="button" className="bild haus" aria-label="Übung verlassen" disabled={tour !== null} onClick={() => setFenster('ende')}><Symbol name="haus" gr={26} /></button>
        <span className="kurz">Kurzbeschreibung Übung:</span><h1>{d.titel}</h1><span className="uebung">Übung, kein echter Einsatz</span>
        <span className="lueke" />
        <time className={`uhr ${z.schnell && !pause ? 'schnell' : ''}`}>{uhrzeit(d.beginn, t, true)}</time>
        {d.modus === 'ueben' && tour === null && <div className="tempo" role="group" aria-label="Tempo der Uhr" title="Überspringt ruhige Zeiten. Bei Funk, Alarm und beim Eintragen läuft die Uhr von selbst normal.">{TEMPI.map((x) => <button key={x} type="button" aria-label={x === 1 ? 'Normales Tempo' : `${x}-faches Tempo`} aria-pressed={z.tempo === x} onClick={() => z.setzeTempo(x)}>{x}×</button>)}</div>}
        {d.modus === 'ueben' && tour === null && <><button type="button" className="leicht" onClick={() => z.tourSchritt(0)}>Tour</button><button type="button" className="leicht" aria-pressed={pause} onClick={z.pausiere}>{pause ? 'Weiter' : 'Pause'}</button></>}
        <button type="button" className="leicht" onClick={z.setzeThema}>{z.thema === 'dunkel' ? 'Tagansicht' : 'Nachtansicht'}</button>
        <label className="lautregler" title="Lautstärke"><Symbol name="ton" /><input aria-label="Lautstärke" type="range" min={0} max={1} step={0.05} value={z.lautstaerke} onChange={(e) => z.setzeLautstaerke(Number(e.target.value))} /></label>
      </header>

      <div className="modulzeile">
        <nav className="module" aria-label="Bereiche">
          <button type="button" onClick={() => setFenster('mannschaft')}><Symbol name="person" gr={20} />Mannschaft</button>
          <Attrappe was="Das Tagebuch" symbol="stift" klasse="">Tagebuch</Attrappe>
          <button type="button" onClick={() => setFenster('karte')}><Symbol name="ort" gr={20} />Karte</button>
          <button type="button" aria-current="page" onClick={() => setze({ blatt: { art: 'uebersicht' }, eingabe: null })}><Symbol name="uhr" gr={20} />ASÜ</button>
          <Attrappe was="Die Stärkeübersicht" symbol="gruppe" klasse="">Stärkeübersicht</Attrappe>
          <Attrappe was="Das Protokoll" symbol="protokoll" klasse="">Protokoll</Attrappe>
          <button type="button" className="sperren" disabled={tour !== null} onClick={() => setFenster('ende')}><Symbol name="schloss" gr={20} />Übung beenden</button>
        </nav>
        <Attrappe was="Anhänge" symbol="klammer" klasse="anhaenge">Anhänge</Attrappe>
      </div>

      <nav className="leiste" aria-label="Trupps">
        <button type="button" className="tab" aria-current={blatt.art === 'uebersicht'} onClick={() => setze({ blatt: { art: 'uebersicht' }, eingabe: null })}>Übersicht</button>
        <div className={`trupps ${aktive.length > 4 ? 'viele' : ''}`}>{aktive.map((x) => (
          <button key={x.id} type="button" className="truppknopf" aria-current={einzel?.id === x.id} onClick={() => setze({ blatt: { art: 'trupp', id: x.id, reiter: ersterReiter(x) }, eingabe: null })}>
            <small>Trupp {x.id}</small>
            <span>{nachname(x.personen[0]!) || 'Truppführer'}</span><span>{x.personen.slice(1).map((p) => nachname(p) || 'Truppmann').join(', ')}</span>
            {(x.alarm || x.notfall) && <i className="ausruf" role="img" aria-label={x.notfall ? 'Notfall' : x.alarm!.art === 'rueckzug' ? 'Rückzug fällig' : 'Abfrage fällig'}>!</i>}
          </button>
        ))}</div>
        <button type="button" className="plus" aria-label="Trupp anlegen" onClick={lege}><Symbol name="plus" gr={22} /></button>
        <span className="lueke" />
        <button type="button" className="fertigknopf" aria-current={zeigtFertige} onClick={() => setze({ blatt: { art: 'fertig' }, eingabe: null })}>Abgeschlossene Trupps</button>
      </nav>

      <main className={`flaeche tafel ${blatt.art === 'uebersicht' ? 'anfang' : ''}`}>
        {s.sim.ende && tour === null && <div className="alarm gut" role="status"><Symbol name="haken" gr={20} /><b>Alle Trupps sind draußen, der Einsatz ist beendet.{aktive.some((x) => x.status !== 'bereit') ? ' Trag fehlende Enddrücke noch ein.' : ''}</b><button type="button" onClick={z.beende}>Zur Auswertung</button></div>}
        {tipps.map((h) => <p key={h.id} className="hinweis" role="status"><b>Hinweis</b> {h.text}</p>)}
        {audio.fehler && <p className="hinweis" role="alert">{audio.fehler}</p>}

        {einzel && blatt.art === 'trupp' ? <Truppseite key={einzel.id} x={einzel} reiter={blatt.reiter} /> : <>
          <div className={`karten ${gezeigt.length > 5 ? 'viele' : ''}`}>
            {gezeigt.map((x) => <Karte key={x.id} t={x} />)}
            {!gezeigt.length && (blatt.art === 'fertig' ? <p className="leer">Noch kein Trupp abgeschlossen.</p>
              : aktive.length ? <p className="leer">Du überwachst gerade keinen dieser Trupps.</p>
                : <div className="leer"><p>Noch kein Trupp auf der Tafel. Leg den ersten an, sobald er sich über Funk anmeldet.</p><button type="button" className="knopf rand" onClick={lege}><Symbol name="plus" gr={20} />Ersten Trupp anlegen</button></div>)}
          </div>
          <div className="unten">
            <label className="schalter"><input type="checkbox" checked={nurEigene} onChange={(e) => setze({ nurEigene: e.target.checked })} /><i />Zeige nur eigene Trupps</label>
            <button type="button" className="knopf rand" onClick={speichere}><Symbol name="export" gr={20} />Exportieren</button>
          </div>
        </>}
      </main>
      <Funkgeraet />

      {fenster === 'mannschaft' && <Fenster titel="Namensschilder" zu={zu}><Schilder /></Fenster>}
      {fenster === 'karte' && <Fenster titel={s.szenario.stichwort} zu={zu}><p>{s.szenario.lage}</p><Skizze s={s.szenario} /></Fenster>}
      {fenster === 'ende' && <Fenster titel="Übung beenden?" zu={zu}><p>{s.sim.ende ? 'Danach kannst du nichts mehr eintragen.' : 'Der Einsatz läuft noch. Ohne alle Trupps draußen zählt der Durchgang nicht als bestanden.'}</p><div className="knoepfe"><button type="button" className="knopf rand" onClick={zu}>Weitermachen</button><button type="button" className="knopf blau" onClick={z.beende}>Zur Auswertung</button></div></Fenster>}
      {pause && tour === null && <div className="pausenhinweis" role="status"><b>Pause</b><span>Die Uhr steht, der Funk ist still.</span><button type="button" className="knopf gruen" autoFocus onClick={z.pausiere}>Weiter</button></div>}
      {alarm && !pause && <Alarm key={`${alarm.id}${alarm.alarm!.art}`} x={alarm} />}
      {z.notiz && <p className="notiz" role="status">{z.notiz}</p>}
      {tour !== null && <Tour />}
    </div>
  )
}

/** Alarm über das ganze Fenster. „OK“ springt zum Trupp, daneben tippen schließt ihn nicht. */
function Alarm({ x }: { x: TafelTrupp }) {
  const { tafel, setze } = useLaden()
  const ok = () => { tafel({ typ: 'alarm_bestaetigen', id: x.id }); setze({ blatt: { art: 'trupp', id: x.id, reiter: 'historie' }, eingabe: null }) }
  return (
    <div className="vollalarm" role="alertdialog" aria-modal="true" aria-label="Alarm der Atemschutzüberwachung">
      <Symbol name="warnung" gr={56} />
      <h2>{x.alarm!.art === 'rueckzug' ? 'Atemschutzrückzug' : 'Atemschutzabfrage'}</h2>
      {x.alarm!.art === 'rueckzug' ? <p><b>Trupp {x.id}</b> muss den Rückzug antreten!</p> : <p>Eine Abfrage des <b>Trupps {x.id}</b> ist fällig!</p>}
      <button type="button" className="knopf gruen" autoFocus onClick={ok}>OK</button>
      <span className="uebung">Übung, kein echter Einsatz</span>
    </div>
  )
}
