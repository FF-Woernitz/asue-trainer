import { useState } from 'react'
import { useLaden, type Reiter } from '../app/laden'
import { NAMENSLISTE, RUFNAMEN } from '../radio/bausteine'
import type { Geraetetyp } from '../rules/regeln'
import { brauchtRueckfrage, DRUCKTASTEN, MAX_PERSONEN, niedrigsterDruck, type Abfrageart, type Stammdaten, type TafelTrupp } from '../tafel/tafel'
import { Attrappe, Druckfeld, Fenster, Umriss, Wahlfeld } from './felder'
import { ARTEN, gross, Symbol, uhrzeit, type SymbolName } from './hilfen'
import { Karte } from './Karte'

const REITER: [Reiter, string][] = [['historie', 'Historie'], ['einsatzdaten', 'Einsatzdaten'], ['truppdaten', 'Truppdaten']]

/** Seite eines Trupps: links seine Kachel, rechts die Reiter oder die neue Abfrage. */
export function Truppseite({ x, reiter }: { x: TafelTrupp; reiter: Reiter }) {
  const { eingabe, setze, tafel } = useLaden()
  const [frage, setFrage] = useState<'loeschen' | 'ende' | null>(null)
  const bereit = x.status === 'bereit', laeuft = !bereit && x.status !== 'fertig'
  return (
    <div className="truppseite" data-tour="truppseite">
      <Karte t={x} einzeln />
      {eingabe?.id === x.id && laeuft ? <Druckwahl key={eingabe.art} t={x} ende={eingabe.art === 'ende'} /> : (
        <div className="rechts">
          <div className="reiterzeile">
            <div role="tablist" aria-label={`Trupp ${x.id}`}>{REITER.map(([id, text]) => <button key={id} type="button" role="tab" aria-selected={reiter === id} onClick={() => setze({ blatt: { art: 'trupp', id: x.id, reiter: id } })}>{text}</button>)}</div>
            {bereit && <label className="schalter"><input type="checkbox" checked={x.sicherheit} onChange={(e) => tafel({ typ: 'aendern', id: x.id, daten: { sicherheit: e.target.checked } })} /><i />Sicherheitstrupp</label>}
          </div>
          <div className="reiterinhalt" role="tabpanel">
            {reiter === 'historie' ? <Historie x={x} /> : reiter === 'einsatzdaten' ? <Einsatzdaten x={x} /> : <Truppdaten x={x} />}
          </div>
          <div className="truppfuss">
            {bereit && reiter === 'truppdaten' && x.personen.length < MAX_PERSONEN && <button type="button" className="knopf rand" onClick={() => tafel({ typ: 'aendern', id: x.id, daten: { personen: [...x.personen, ''] } })}><Symbol name="plus" gr={20} />Person</button>}
            <span className="lueke" />
            {bereit && <><Attrappe was="Nachtrag" klasse="textlink">Nachtrag</Attrappe><button type="button" className="textlink" onClick={() => setFrage('loeschen')}><Symbol name="muell" gr={20} />Löschen</button></>}
            {laeuft && <button type="button" className="textlink" onClick={() => setFrage('ende')}>Trupp beenden</button>}
          </div>
        </div>
      )}
      {frage === 'loeschen' && <Fenster titel={`Trupp ${x.id} löschen?`} zu={() => setFrage(null)}><p>Der Trupp verschwindet von der Tafel. Im Trainer lässt er sich nicht wiederherstellen.</p><div className="knoepfe"><button type="button" className="knopf rand" onClick={() => setFrage(null)}>Abbrechen</button><button type="button" className="knopf blau" onClick={() => { tafel({ typ: 'loeschen', id: x.id }); setze({ blatt: { art: 'uebersicht' }, eingabe: null }) }}>Trupp löschen</button></div></Fenster>}
      {frage === 'ende' && <Fenster titel={`Trupp ${x.id} beenden?`} zu={() => setFrage(null)}><p>Trag danach den niedrigsten Druck nach der Rückkehr ein. Erst dann ist der Trupp abgeschlossen.</p><div className="knoepfe"><button type="button" className="knopf rand" onClick={() => setFrage(null)}>Abbrechen</button><button type="button" className="knopf blau" onClick={() => { setFrage(null); setze({ eingabe: { id: x.id, art: 'ende' } }) }}>Beenden</button></div></Fenster>}
    </div>
  )
}

function Historie({ x }: { x: TafelTrupp }) {
  const { tafel, sitzung } = useLaden(), [text, setText] = useState(''), [da, setDa] = useState(false)
  const beginn = sitzung!.szenario.beginn
  return (
    <>
      {x.status !== 'fertig' && <form className="neuemeldung" onSubmit={(e) => { e.preventDefault(); if (!tafel({ typ: 'meldung', id: x.id, text })) setText('') }}>
        <Umriss text="Neue Meldung eingeben" voll={da || !!text}><input aria-label="Neue Meldung eingeben" maxLength={160} value={text} onFocus={() => setDa(true)} onBlur={() => setDa(false)} onChange={(e) => setText(e.target.value)} /></Umriss>
        <button type="submit" className="bild" aria-label="Meldung eintragen"><Symbol name="senden" gr={24} /></button>
      </form>}
      {!x.eintraege.length ? <p className="keine">Noch keine Daten vorhanden</p> : (
        <ul className="historie" aria-label="Historie">{x.eintraege.map((e, i) => ({ e, i })).reverse().map(({ e, i }) => (
          <li key={i}>
            <Symbol name="warten" /><time title={uhrzeit(beginn, e.t, true)}>{uhrzeit(beginn, e.t)}</time>
            <Symbol name={e.druck !== undefined ? 'uhr' : 'notiz'} /><span>{e.druck !== undefined ? 'Druck' : 'Meldung'}</span>
            <p>{e.art === 'meldung' ? e.text : ARTEN[e.art]}{e.art !== 'meldung' && e.text ? `: ${e.text}` : ''}{e.druck !== undefined && ` - ${e.art === 'ende' ? 'Enddruck' : 'Niedrigster Druck'}: ${e.druck} bar`}{e.art === 'ziel' && x.rueckzugsdruck !== null && ` - Rückzug bei ${x.rueckzugsdruck} bar${x.rueckzugUm !== null ? `, spätestens ${uhrzeit(beginn, x.rueckzugUm)}` : ''}`}</p>
          </li>
        ))}</ul>
      )}
    </>
  )
}

const ORTE = ['UG', 'EG', '1. OG', '2. OG', '3. OG', 'DG'], AUFTRAEGE = ['Brandbekämpfung', 'Erkundung', 'Menschenrettung', 'Sicherheitstrupp']

function Einsatzdaten({ x }: { x: TafelTrupp }) {
  const tafel = useLaden((z) => z.tafel), fertig = x.status === 'fertig'
  const teil = (feld: 'ort' | 'auftrag', name: string, schnell: string[], max: number) => (
    <section className="tafelteil einsatzfeld">
      <h3>{name}</h3>
      <input aria-label={name} value={x[feld]} maxLength={max} disabled={fertig} onChange={(e) => tafel({ typ: 'aendern', id: x.id, daten: { [feld]: e.target.value } })} />
      <div className={feld}>{schnell.map((w) => <button key={w} type="button" className="textlink" disabled={fertig} onClick={() => tafel({ typ: 'aendern', id: x.id, daten: { [feld]: w } })}>{w}</button>)}</div>
    </section>
  )
  return <>{teil('ort', 'Einsatzort', ORTE, 60)}{teil('auftrag', 'Auftrag', AUFTRAEGE, 80)}</>
}

const GERAETE: [Geraetetyp, string, SymbolName][] = [['einfach', 'Eine Flasche, 6 l', 'flasche'], ['doppelt', 'Zwei Flaschen, 12 l', 'flaschen'], ['regeneration', 'Regenerationsgerät', 'kreislauf']]
const RUFLISTE = Object.values(RUFNAMEN)
/** Groß- und Kleinschreibung ist egal, sonst fände die Auswertung den Trupp nicht. */
const rufnameAus = (w: string) => RUFLISTE.find((r) => r.toLowerCase() === w.trim().toLowerCase()) ?? w

function Truppdaten({ x }: { x: TafelTrupp }) {
  const { sitzung, tafel, wahl } = useLaden()
  const s = sitzung!, zu = x.status !== 'bereit', ae = (daten: Partial<Stammdaten>) => tafel({ typ: 'aendern', id: x.id, daten })
  const fahrzeuge = [...new Set(s.szenario.trupps.map((t) => t.fahrzeug))].sort()
  const person = (i: number, n: string) => ae({ personen: x.personen.map((p, k) => (k === i ? n : p)) })
  return (
    <>
      <section className="tafelteil geraeteteil">
        <h3>Gerät &<br />Anfangsdruck</h3>
        <div className="zeile">
          <div className="geraete" role="group" aria-label="Gerät">{GERAETE.map(([id, text, bild]) => <button key={id} type="button" aria-label={text} title={text} aria-pressed={x.geraet === id} disabled={zu} onClick={() => ae({ geraet: id })}><Symbol name={bild} gr={21} /></button>)}</div>
          <Druckfeld name="Anfangsdruck in bar" wert={x.anfangsdruck} gesperrt={zu} onWert={(anfangsdruck) => ae({ anfangsdruck })} />
        </div>
        <h3>Fahrzeug</h3>
        <div className="zeile">
          <Wahlfeld name="Fahrzeug" platzhalter="Fahrzeug wählen" liste={fahrzeuge} wert={x.fahrzeug} gesperrt={zu} onWert={(fahrzeug) => ae({ fahrzeug })} />
          <Wahlfeld umriss name="Funkrufname" platzhalter="Funkrufname" liste={RUFLISTE.map(gross)} wert={gross(x.rufname)} fehlt={!RUFLISTE.includes(x.rufname)} gesperrt={zu} onWert={(w) => ae({ rufname: rufnameAus(w) })} />
        </div>
        <h3>Überwachender</h3>
        <div className="zeile">
          <Wahlfeld name="Überwachender" platzhalter="Person wählen" liste={[wahl.name.trim() || 'Ich', ...NAMENSLISTE]} wert={x.ueberwacher} gesperrt={zu} onWert={(ueberwacher) => ae({ ueberwacher })} />
          <Attrappe was="Der QR-Scan" symbol="scan" klasse="bild" />
        </div>
      </section>
      <hr />
      {x.personen.map((p, i) => {
        const rolle = i === 0 ? 'Truppführer' : 'Truppmann', name = i < 2 ? rolle : `${rolle} ${i}`
        return (
          <section key={i} className="tafelteil personteil">
            <h3>{rolle}</h3>
            <Wahlfeld name={name} platzhalter="Person wählen" liste={NAMENSLISTE} wert={p} fehlt={!p.trim()} gesperrt={zu} onWert={(n) => person(i, n)} />
            <Attrappe was="Der QR-Scan" symbol="scan" klasse="bild" />
            <Attrappe was="Material" symbol="plus" klasse="textlink material">Material</Attrappe>
            <Attrappe was="Der QR-Scan" symbol="scan" klasse="bild" />
            {i > 1 && !zu && <button type="button" className="bild weg" aria-label={`${name} entfernen`} onClick={() => ae({ personen: x.personen.filter((_, k) => k !== i) })}><Symbol name="muell" gr={20} /></button>}
          </section>
        )
      })}
    </>
  )
}

/** Neue Abfrage: erst die Art, dann der niedrigste Druck. Beim Beenden gleich der Enddruck. */
function Druckwahl({ t, ende }: { t: TafelTrupp; ende: boolean }) {
  const { setze, tafel } = useLaden()
  const niedrig = niedrigsterDruck(t)
  const [art, setArt] = useState<Abfrageart | null>(null), [frage, setFrage] = useState<number | null>(null)
  const [frei, setFrei] = useState<number | null>(niedrig), [fehler, setFehler] = useState<string | null>(null)
  const hat = (a: Abfrageart) => t.eintraege.some((e) => e.art === a)
  const arten: Abfrageart[] = ['abfrage', ...(hat('ziel') || t.status === 'rueckzug' ? [] : ['ziel' as const]), ...(hat('rueckzug') ? [] : ['rueckzug' as const])]
  const trage = (druck: number, sicher = false) => {
    if (!sicher && brauchtRueckfrage(t, druck)) { setFrage(druck); return }
    const f = tafel(ende ? { typ: 'beenden', id: t.id, druck } : { typ: 'eintragen', id: t.id, art: art!, druck })
    if (f) { setFehler(f); setFrage(null) } else setze({ eingabe: null, blatt: ende ? { art: 'uebersicht' } : { art: 'trupp', id: t.id, reiter: 'historie' } })
  }
  return (
    <div className="rechts" role="group" aria-label={ende ? 'Enddruck nachtragen' : 'Neue Abfrage'}>
      {!ende && !art ? (
        <section className="tafelteil abfrageart"><h3>Neue Abfrage:</h3>
          <div>{arten.map((a, i) => <button key={a} type="button" className="knopf blau" autoFocus={i === 0} onClick={() => setArt(a)}>{ARTEN[a]}</button>)}</div>
        </section>
      ) : (
        <section className="tafelteil druckwahl"><h3>{ende ? 'Enddruck, niedrigster Druck in bar:' : 'Niedrigster Druck in bar:'}</h3>
          <div className="tasten">{DRUCKTASTEN.map((d) => <button key={d} type="button" className={`knopf blau ${niedrig !== null && d > niedrig ? 'hoch' : ''}`} onClick={() => trage(d)}>{d}</button>)}</div>
          <p>Manuelle Eingabe:</p>
          <form className="zeile" onSubmit={(e) => { e.preventDefault(); if (frei !== null) trage(frei) }}><Druckfeld name="Druck in bar" wert={frei} onWert={setFrei} /><button type="submit" className="knopf gruen">OK</button></form>
          {fehler && <p className="fehler" role="alert">{fehler}</p>}
        </section>
      )}
      <span className="lueke" />
      <div className="truppfuss"><span className="lueke" /><button type="button" className="textlink zurueck" onClick={() => (art && !ende ? setArt(null) : setze({ eingabe: null }))}><Symbol name="links" />Zurück</button></div>
      {frage !== null && <Fenster titel="Eingabe prüfen!" zu={() => setFrage(null)}><p>{frage} bar ist nicht niedriger als der bisher niedrigste Druck ({niedrig} bar).</p><div className="knoepfe"><button type="button" className="knopf rand" onClick={() => setFrage(null)}>Abbrechen</button><button type="button" className="knopf blau" onClick={() => trage(frage, true)}>Trotzdem übernehmen</button></div></Fenster>}
    </div>
  )
}
