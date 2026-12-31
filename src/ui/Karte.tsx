import { useState } from 'react'
import { useLaden } from '../app/laden'
import { letzterDruck, startHindernisse, warnungVorZiel, type TafelTrupp } from '../tafel/tafel'
import { Bogen } from './Bogen'
import { dauer, einsatzmittel, gross, statusVon, Symbol } from './hilfen'

/** Reiter, mit dem die Seite eines Trupps aufgeht: beim Anlegen die Truppdaten, danach die Historie. */
export const ersterReiter = (t: TafelTrupp) => (t.status === 'bereit' ? 'truppdaten' as const : 'historie' as const)

/** Kachel eines Trupps. Sie steht in der Übersicht und links auf der Seite des Trupps. */
export function Karte({ t, einzeln = false }: { t: TafelTrupp; einzeln?: boolean }) {
  const { sitzung, setze, tafel } = useLaden()
  const s = sitzung!, jetzt = s.sim.t, st = statusVon(t)
  const [grund, setGrund] = useState(false)
  const hindernisse = t.status === 'bereit' ? startHindernisse(s.tafel, t) : []
  const warnung = warnungVorZiel(s.tafel, t), laeuft = t.startUm !== null && t.status !== 'fertig'
  const ende = t.eintraege.find((e) => e.art === 'ende')?.t ?? jetzt, rueckzugSeit = t.eintraege.find((e) => e.art === 'rueckzug')?.t
  const zeile = (name: string, wert: string) => <div><dt>{name}</dt><dd>{wert} <small>min</small></dd></div>
  return (
    <section className={`karte trupp ${t.notfall ? 'offen' : ''}`} data-tour={`karte-${t.id}`} aria-label={`Trupp ${t.id} ${t.rufname}`}>
      <header className={st.klasse}><b>Trupp {t.id}</b><span>{st.symbol && <Symbol name={st.symbol} />}{st.text}</span></header>
      {t.notfall ? <Notfall t={t} jetzt={jetzt} /> : (
        <div className="inhalt">
          <div className="stamm">
            <span className="einsatzmittel">{einsatzmittel(t) || '\u00a0'}</span>
            <b>{t.personen[0] || 'Truppführer'}</b>
            {t.personen.slice(1).map((p, i) => <span key={i}>{p || 'Truppmann'}</span>)}
          </div>
          {t.status === 'bereit' && <button type="button" className={`knopf gruen ${hindernisse.length ? 'blass' : ''}`} aria-disabled={hindernisse.length > 0} onClick={() => setGrund(!!tafel({ typ: 'starten', id: t.id }))}>Start</button>}
          {hindernisse.length > 0 && grund && <p className="fehler" role="alert">{hindernisse.join(' ')}</p>}
          {laeuft && <button type="button" className="knopf blau" onClick={() => setze({ blatt: { art: 'trupp', id: t.id, reiter: 'historie' }, eingabe: { id: t.id, art: 'druck' } })}>Abfrage</button>}
          {t.ueberwacher && <small className="ueberwacher">Überwachung: {t.ueberwacher}</small>}
          {warnung && <p className={warnung === 'umkehren' ? 'fehler' : 'warnung'} role="status">{warnung === 'umkehren' ? `${letzterDruck(t)} bar und noch kein Ziel erreicht: Der Trupp muss umkehren.` : `Nur noch ${letzterDruck(t)} bar, Ziel noch nicht erreicht.`}</p>}
          <Bogen t={t} tafel={s.tafel} jetzt={jetzt} />
          <dl>
            {laeuft && t.status !== 'rueckzug' && t.rueckzugsdruck !== null && zeile(`Rückzug bei ${t.rueckzugsdruck} bar`, t.rueckzugUm === null ? '–' : dauer(t.rueckzugUm - jetzt))}
            {laeuft && t.status === 'rueckzug' && rueckzugSeit !== undefined && zeile('Im Rückzug seit', dauer(jetzt - rueckzugSeit))}
            {t.startUm !== null && zeile('Einsatzdauer', dauer(ende - t.startUm))}
          </dl>
          <div className="fuss">
            {!einzeln && <button type="button" className="textlink zumtrupp" onClick={() => setze({ blatt: { art: 'trupp', id: t.id, reiter: ersterReiter(t) }, eingabe: null })}>Zum Trupp</button>}
            {laeuft && <button type="button" className="textlink rot" data-tour={`notfall-${t.id}`} onClick={() => tafel({ typ: 'notfall', id: t.id })}>Notfall</button>}
          </div>
        </div>
      )}
    </section>
  )
}

function Notfall({ t, jetzt }: { t: TafelTrupp; jetzt: number }) {
  const tafel = useLaden((z) => z.tafel), n = t.notfall!
  const feld = (feld: 'standort' | 'lage' | 'druck', text: string) => <label key={feld}>{text}<input value={n[feld]} inputMode={feld === 'druck' ? 'numeric' : 'text'} maxLength={80} onChange={(e) => tafel({ typ: 'notfall_aendern', id: t.id, feld, wert: e.target.value })} /></label>
  return (
    <div className="inhalt notfall">
      <p className="einsatzmittel">{gross(t.rufname)}: {t.personen.filter(Boolean).join(', ')}</p>
      <p className="notzeit"><small>Notfall seit</small><b>{dauer(jetzt - n.seit)}</b></p>
      <div className="felder eine">{feld('standort', 'Standort')}{feld('lage', 'Lage')}{feld('druck', 'Niedrigster Druck in bar')}</div>
      <ol><li>Mayday bestätigen</li><li>Sicherheitstrupp auslösen</li><li>Andere Trupps weiter überwachen</li></ol>
      <button type="button" className="knopf rand" onClick={() => tafel({ typ: 'notfall_ende', id: t.id })}>Notfall aufheben</button>
    </div>
  )
}
