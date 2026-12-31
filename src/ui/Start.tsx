import { audio, useLaden } from '../app/laden'
import { REGLER, SCHWIERIGKEIT, schwierigkeitFuer, STUFEN, stufenName, type Stellung } from '../rules/regeln'
import { SZENARIEN, szenario } from '../sim/szenario'
import { Symbol } from './hilfen'
import { Skizze } from './Skizze'

export function Wahlreihe<T extends string | number>({ name, werte, wert, onWahl }: { name: string; werte: { id: T; text: string }[]; wert: T | null; onWahl: (w: T) => void }) {
  return (
    <div className="wahlreihe" role="group" aria-label={name}>
      {werte.map((w) => <button key={w.id} type="button" aria-pressed={w.id === wert} onClick={() => onWahl(w.id)}>{w.text}</button>)}
    </div>
  )
}

export function Start() {
  const { wahl, waehle, zurLage, tourSchritt, tourGesehen, lautstaerke, setzeLautstaerke, thema, setzeThema } = useLaden()
  const s = szenario(wahl.szenarioId), stufe = stufenName(wahl.schwierigkeit)
  const anzahl = (z: typeof s) => z.trupps.filter((t) => !t.sicherheit && !t.reserve).length
  const knopf = (z: typeof s) => (
    <button key={z.id} type="button" aria-current={z.id === s.id} onClick={() => waehle({ szenarioId: z.id })}>
      <b>{z.titel}</b><small aria-label={anzahl(z) === 1 ? '1 Trupp' : `${anzahl(z)} Trupps`}>{anzahl(z)}</small>
    </button>
  )
  return (
    <div className="start rahmen">
      <header className="kopf">
        <h1>Atemschutzüberwachung üben</h1>
        <span className="uebung">Nur für die Ausbildung, nicht für echte Einsätze</span>
        <span className="lueke" />
        <button type="button" className="leicht" onClick={setzeThema}>{thema === 'dunkel' ? 'Tagansicht' : 'Nachtansicht'}</button>
        <button type="button" className={tourGesehen ? 'leicht' : 'knopf blau'} onClick={() => tourSchritt(0)}>{tourGesehen ? 'Tour' : 'Zum ersten Mal hier? Tour starten'}</button>
      </header>
      <nav className="reiter" aria-label="Szenarien">
        <p className="leise"><span>Szenario</span><span>Trupps</span></p>
        {SZENARIEN.filter((z) => !z.vorbild).map(knopf)}
        <p className="leise"><span>Nach echten Unfällen</span></p>
        {SZENARIEN.filter((z) => z.vorbild).map(knopf)}
      </nav>
      <main className="flaeche startflaeche">
        <section>
          <h2>{s.titel}</h2>
          <p className="gross">{s.lage}</p>
          <p className="leise">Du übst, {s.lernziel}.{s.vorbild && ' Nachgebaut nach einem echten Unfall, Namen und Einzelheiten sind geändert. Was damals geschah, steht in der Auswertung.'}</p>
          <Skizze s={s} />
        </section>
        <section className="karte einstellungen">
          <h3>Wie schwer soll es sein?</h3>
          <Wahlreihe name="Stufe" werte={[...STUFEN.map((t) => ({ id: t as string, text: t }))]} wert={stufe} onWahl={(t) => waehle({ schwierigkeit: schwierigkeitFuer(t as (typeof STUFEN)[number]) })} />
          <p className="leise stufentext">{stufe === 'Eigene' ? <><b>Eigene.</b> {SCHWIERIGKEIT.eigeneText}</> : SCHWIERIGKEIT.stufen[stufe].text}</p>
          <div className="regler">
            {SCHWIERIGKEIT.regler.map((r, i) => (
              <div key={r.id}><span>{r.titel}</span>
                <Wahlreihe name={r.titel} werte={r.werte.map((text, id) => ({ id, text }))} wert={wahl.schwierigkeit[REGLER[i]!]} onWahl={(w) => waehle({ schwierigkeit: { ...wahl.schwierigkeit, [REGLER[i]!]: w as Stellung } })} />
              </div>
            ))}
            <div><span>Modus</span><Wahlreihe name="Modus" werte={[{ id: 'ueben', text: 'Üben, mit Pause' }, { id: 'pruefung', text: 'Prüfung' }]} wert={wahl.modus} onWahl={(modus) => waehle({ modus: modus as 'ueben' })} /></div>
            <div><span>Deine Rolle</span><Wahlreihe name="Rolle" werte={[{ id: 'asue', text: 'Überwachung' }, { id: 'gf', text: 'Gruppenführer' }]} wert={wahl.rolle} onWahl={(rolle) => waehle({ rolle: rolle as 'asue' })} /></div>
            <div><span>Dein Funk</span><Wahlreihe name="Dein Funk" werte={[{ id: 'aus', text: 'Nicht aufnehmen' }, { id: 'an', text: 'Aufnehmen fürs Ergebnis' }]} wert={wahl.stimme ? 'an' : 'aus'} onWahl={(x) => waehle({ stimme: x === 'an' })} /></div>
            <div><span>Abfragetimer</span><Wahlreihe name="Abfragetimer" werte={[{ id: 'fest', text: 'Fest: 10 und 20 min' }, { id: 'nach_eingabe', text: 'Nach jeder Eingabe neu' }]} wert={wahl.timer} onWahl={(timer) => waehle({ timer: timer as 'fest' })} /></div>
          </div>
          <div className="fusszeile">
            <label>Dein Name<input value={wahl.name} placeholder="Ich" maxLength={30} onChange={(e) => waehle({ name: e.target.value })} /></label>
            <label title="Gleiche Nummer, gleicher Ablauf">Ablauf Nr.<input type="number" min={1} max={999999} value={wahl.seed} onChange={(e) => waehle({ seed: Math.max(1, Math.min(999999, Math.floor(Number(e.target.value) || 1))) })} /></label>
            <button type="button" className="knopf rand" onClick={() => waehle({ seed: 1 + Math.floor(Math.random() * 999999) })}>Zufall</button>
            <label className="laut">Lautstärke<input type="range" min={0} max={1} step={0.05} value={lautstaerke} onChange={(e) => setzeLautstaerke(Number(e.target.value))} /></label>
            <button type="button" className="knopf rand" onClick={() => { audio.setzeLautstaerke(lautstaerke); void audio.starte().then(() => audio.spiele({ nr: 0, von: 'at', an: 'du', art: 'probe', teile: [{ k: 'ruf_at' }, { k: 'kommen' }], text: '', dauer: 4, stufe: 0, db: 0, klang: 7 })) }}><Symbol name="ton" />Probe</button>
          </div>
          <button type="button" className="knopf gruen riesig" onClick={zurLage}>Einsatz starten</button>
        </section>
      </main>
    </div>
  )
}
