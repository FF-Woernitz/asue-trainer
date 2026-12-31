import { useLaden } from '../app/laden'
import { gross } from './hilfen'
import { Skizze } from './Skizze'

/** Namensschilder: Rufname, Fahrzeug und Namen. Drücke kommen nur über Funk. */
export function Schilder() {
  const s = useLaden((z) => z.sitzung)!
  const da = s.protokoll.durchgang.trupps.filter((t) => !t.reserve || s.sim.trupps.find((x) => x.id === t.id)!.phase !== 'wartet')
  return (
    <ul className="schilder">
      {da.map((t) => <li key={t.id}><small>{t.fahrzeug}</small><b>{gross(t.rufname)}</b><span>{t.personen.join(', ')}</span></li>)}
    </ul>
  )
}

export function Lage() {
  const { sitzung, beginne, neuStart, wahl, mikrofonFehler } = useLaden()
  const s = sitzung!, z = s.szenario, pruefung = s.protokoll.durchgang.modus === 'pruefung'
  return (
    <div className="rahmen lage">
      <header className="kopf"><h1>{z.stichwort}</h1><span className="uebung">Übung, kein echter Einsatz</span><span className="lueke" /><span className="uhr">{z.beginn}</span></header>
      <main className="flaeche lageflaeche">
        <section>
          <h2>{z.titel}</h2>
          <p className="gross">{z.lage}</p>
          <Skizze s={z} />
        </section>
        <section>
          <h3>Namensschilder</h3>
          <Schilder />
          <p>Die Trupps melden sich gleich über Funk an. Leg sie mit + an und trag den niedrigsten Druck ein. Die Schilder findest du später oben unter „Mannschaft“, die Lage unter „Karte“.</p>
          <p className="leise">{pruefung ? 'Prüfung: Es gibt keine Pause, und der Funktext lässt sich nicht umschalten.' : 'Mit der Leertaste sprichst du. Du kannst jederzeit anhalten. Mit 2×, 5× und 10× oben überspringst du ruhige Zeiten, bei Funk und Alarm läuft die Uhr von selbst normal.'}{s.sim.rolle === 'gf' ? ' Als Gruppenführer setzt du den Sicherheitstrupp selbst ein.' : ''}</p>
          {wahl.stimme && (mikrofonFehler
            ? <p className="warnung" role="alert">{mikrofonFehler}</p>
            : <p className="leise">Dein Funk wird aufgenommen, solange du die Sprechtaste hältst. Sprich die Meldung laut aus und wähl dazu die passende Taste. Die Aufnahme bleibt auf diesem Gerät und ist weg, sobald du die Auswertung verlässt.</p>)}
          <div className="knoepfe"><button type="button" className="knopf rand" onClick={neuStart}>Zurück</button><button type="button" className="knopf gruen riesig" autoFocus onClick={beginne}>Überwachung übernehmen</button></div>
        </section>
      </main>
    </div>
  )
}
