import { useEffect, useMemo, useRef, useState } from 'react'
import type { Aufnahme } from '../app/aufnahme'
import { aufnahmenZip, lade } from '../app/export'
import { audio, useLaden } from '../app/laden'
import { REGLER, SCHWIERIGKEIT } from '../rules/regeln'
import type { Vorbild } from '../sim/szenario'
import type { Funkspruch } from '../sim/typen'
import { werteAus, type Bericht, type Kurve } from '../scoring/auswertung'
import { dauer, sprecherName, Symbol, uhrzeit } from './hilfen'

export function Auswertung() {
  const { sitzung, neuStart, zurLage, aufnahmen } = useLaden()
  const p = sitzung!.protokoll, d = p.durchgang
  const r = useMemo(() => werteAus(p), [p])
  const funk = useMemo(() => p.eintraege.flatMap((e) => (e.quelle === 'sim' && e.e.typ === 'funk' ? [{ t: e.t, f: e.e.spruch }] : [])), [p])
  const [spielt, setSpielt] = useState<number | null>(null)
  const eigene = useRef<HTMLAudioElement | null>(null)
  const still = () => { audio.stoppeSpruch(); eigene.current?.pause(); eigene.current = null }
  useEffect(() => still, [])
  useEffect(() => { if (spielt === null) return; const f = funk.find((x) => x.f.nr === spielt); const h = setTimeout(() => setSpielt(null), (aufnahmen[spielt]?.sek ?? f?.f.dauer ?? 1) * 1000 + 200); return () => clearTimeout(h) }, [spielt, funk, aufnahmen])
  const spiele = (nr: number) => {
    still()
    if (spielt === nr) { setSpielt(null); return }
    const a = aufnahmen[nr]
    if (a) { const e = document.createElement('audio'); e.src = a.url; eigene.current = e; setSpielt(nr); void e.play().catch(() => setSpielt(null)); return }
    const f = funk.find((x) => x.f.nr === nr)?.f
    if (f) { setSpielt(nr); void audio.starte().then(() => audio.spiele(f)) }
  }
  const zeit = (t: number) => uhrzeit(d.beginn, t)
  const Hoeren = ({ nr }: { nr: number }) => {
    const x = funk.find((y) => y.f.nr === nr)
    return x ? <button type="button" className="textlink hoeren" onClick={() => spiele(nr)}><Symbol name={spielt === nr ? 'pause' : 'ton'} />{x.f.von === 'du' ? `Dein Funkspruch um ${zeit(x.t)}` : `Funkspruch von ${zeit(x.t)} anhören`}</button> : null
  }
  const aktuell = funk.find((x) => x.f.nr === spielt)
  return (
    <div className="rahmen auswertung">
      <header className="kopf"><h1>Auswertung: {d.titel}</h1><span className="uebung">Übung, kein echter Einsatz</span><span className="lueke" />
        <button type="button" className="leicht" onClick={() => window.print()}>Als PDF drucken</button><button type="button" className="knopf rand" onClick={neuStart}>Anderes Szenario</button><button type="button" className="knopf blau" onClick={zurLage}>Nochmal üben</button></header>
      <main className="flaeche">
        <section className="urteil">
          <span className={`marke gross ${r.bestanden ? 'gruen' : 'rot'}`}><Symbol name={r.bestanden ? 'haken' : 'achtung'} />{r.bestanden ? 'Bestanden' : 'Wiederholen'}</span>
          <h2>{r.titel}</h2><p className="gross">{r.zusammenfassung}</p>
          <p className="leise">Stufe {d.stufe}{d.stufe === 'Eigene' && ` (${SCHWIERIGKEIT.regler.map((x, i) => `${x.titel}: ${x.werte[d.schwierigkeit[REGLER[i]!]]}`).join(', ')})`} · {d.modus === 'pruefung' ? 'Prüfung' : 'Üben'} · Rolle {d.rolle === 'gf' ? 'Gruppenführer' : 'Überwachung'} · Ablauf Nr. {d.seed}</p>
        </section>

        {r.kurven.length > 0 && <section>
          <div className="zwischenkopf"><h3>So viel Luft war wirklich da</h3><ul className="legende"><li><i className="l-flaeche" />tatsächlicher Druck</li><li><i className="l-punkt" />dein Eintrag in bar</li><li><i className="l-linie" />Rückzugsdruck</li></ul></div>
          <Verlaufsbild r={r} zeit={zeit} spiele={spiele} />
          {aktuell && <p className="untertitel" role="status"><b>{sprecherName(aktuell.f.von)}</b> {aktuell.f.text}</p>}
        </section>}

        <div className="zweispaltig">
          <section><h3>Darauf kommt es beim nächsten Mal an</h3>
            {r.tipps.map((f, i) => <article key={i} className="tipp"><h4>{f.titel}</h4><p>{f.folge}</p><p><b>{f.richtig}</b></p>{f.funkNr !== undefined && <Hoeren nr={f.funkNr} />}</article>)}
            {!r.tipps.length && <p>{r.kurven.length ? 'Nichts zu verbessern. Probier die nächste Stufe.' : 'Starte die Übung noch einmal und überwach die Trupps bis zum Ende.'}</p>}
          </section>
          <section><h3>Punkte</h3>
            <table className="punkte"><thead><tr><th scope="col">Bewertet</th><th scope="col">Ergebnis</th><th scope="col">Punkte</th></tr></thead>
              <tbody>{r.kriterien.map((k) => <tr key={k.id} className={k.ok ? '' : 'nok'}><th scope="row">{k.titel}</th><td><Symbol name={k.ok ? 'haken' : k.kritisch ? 'achtung' : 'kreuz'} />{k.ergebnis}</td><td>{k.kritisch ? 'muss stimmen' : `${k.punkte} von ${k.max}`}</td></tr>)}</tbody>
              <tfoot><tr><th scope="row">Gesamt</th><td>{r.bestanden ? 'Bestanden' : 'Wiederholen'}</td><td>{r.punkte} von 100</td></tr></tfoot></table>
          </section>
        </div>

        {sitzung!.szenario.vorbild && <Vorfall v={sitzung!.szenario.vorbild} />}

        <DeinFunk funk={funk} aufnahmen={aufnahmen} zeit={(t) => uhrzeit(d.beginn, t, true)} spielt={spielt} spiele={spiele} speichere={() => lade(aufnahmenZip(sitzung!, aufnahmen), `asue-funk-${d.szenarioId}.zip`)} />

        {r.fehler.length > 0 && <section><h3>Alle Fehler</h3>
          <table className="fehlerliste"><thead><tr><th scope="col">Uhrzeit</th><th scope="col">Fehler</th><th scope="col">Folge</th><th scope="col">Richtig</th></tr></thead>
            <tbody>{r.fehler.map((f, i) => <tr key={i}><td>{zeit(f.t)}</td><td>{f.kritisch && <span className="kritisch"><Symbol name="achtung" />kritisch</span>}{f.titel}</td><td>{f.folge}{f.funkNr !== undefined && <><br /><Hoeren nr={f.funkNr} /></>}</td><td>{f.richtig}</td></tr>)}</tbody></table></section>}

        <details className="funkprotokoll"><summary>Funkprotokoll, {funk.length} Sprüche</summary>
          <ol>{funk.map(({ t, f }) => <li key={f.nr} className={spielt === f.nr ? 'spielt' : ''}><time>{uhrzeit(d.beginn, t, true)}</time>{f.von === 'du' && !aufnahmen[f.nr] ? <span className="platz" /> : <button type="button" className="leicht" aria-label="Anhören" onClick={() => spiele(f.nr)}><Symbol name={spielt === f.nr ? 'pause' : 'ton'} /></button>}<p><b>{sprecherName(f.von)}</b> {f.text}</p></li>)}</ol></details>
      </main>
    </div>
  )
}

function Vorfall({ v }: { v: Vorbild }) {
  return (
    <section className="vorfall"><h3>So war es wirklich: {v.wo}</h3>
      <dl><div><dt>Was geschah</dt><dd>{v.geschehen}</dd></div><div><dt>Überwachung</dt><dd>{v.ueberwachung}</dd></div><div><dt>Was du mitnimmst</dt><dd>{v.lehre}</dd></div></dl>
      <p className="leise">Eigene Zusammenfassung. Das Szenario weicht in Einzelheiten ab. Quelle: {v.quelle}, {v.adresse}</p>
    </section>
  )
}

type Spruch = { t: number; f: Funkspruch }
/** Was du wirklich gesagt hast, neben der Meldung, die du ausgewählt hast. Zählt nicht für die Punkte. */
function DeinFunk({ funk, aufnahmen, zeit, spielt, spiele, speichere }: { funk: Spruch[]; aufnahmen: Record<number, Aufnahme>; zeit: (t: number) => string; spielt: number | null; spiele: (nr: number) => void; speichere: () => void }) {
  const liste = funk.filter((x) => aufnahmen[x.f.nr])
  if (!liste.length) return null
  const offen = liste.filter((x) => aufnahmen[x.f.nr]!.status === 'laeuft').length, ohne = liste.some((x) => aufnahmen[x.f.nr]!.status === 'ohne')
  return (
    <section className="deinfunk">
      <div className="zwischenkopf"><h3>Dein Funk im Wortlaut</h3><button type="button" className="knopf rand" onClick={speichere}><Symbol name="export" />Aufnahmen speichern</button></div>
      <p className="leise" role="status">{offen ? `Noch ${offen} von ${liste.length} Funksprüchen werden geschrieben.` : ohne ? 'Hier kannst du dich anhören. Den Text dazu gibt es, wenn du den Trainer am PC mit „start-mit-transkription.bat“ öffnest.' : 'Der Text kommt aus der Spracherkennung auf diesem PC und kann Fehler haben. Er zählt nicht für die Punkte.'}</p>
      <table><thead><tr><th scope="col">Uhrzeit</th><th scope="col">Anhören</th><th scope="col">Du hast gesagt</th><th scope="col">Ausgewählt war</th></tr></thead>
        <tbody>{liste.map(({ t, f }) => { const a = aufnahmen[f.nr]!; return (
          <tr key={f.nr} className={spielt === f.nr ? 'spielt' : ''}><td>{zeit(t)}</td>
            <td><button type="button" className="leicht" aria-label={`Deinen Funkspruch von ${zeit(t)} ${spielt === f.nr ? 'stoppen' : 'anhören'}`} onClick={() => spiele(f.nr)}><Symbol name={spielt === f.nr ? 'pause' : 'ton'} /></button></td>
            <td>{a.status === 'fertig' ? <b>{a.text}</b> : <span className="leise">{{ laeuft: 'wird geschrieben', unklar: 'nicht verstanden, hör dir die Aufnahme an', leer: 'nichts gesprochen', fehler: 'Erkennung nicht erreichbar', ohne: `Aufnahme, ${a.sek.toFixed(1).replace('.', ',')} s` }[a.status]}</span>}</td>
            <td>{f.text}</td></tr>) })}</tbody></table>
    </section>
  )
}

const BREIT = 1360, LINKS = 170, HOCH = 170, LUFT = 34

function Verlaufsbild({ r, zeit, spiele }: { r: Bericht; zeit: (t: number) => string; spiele: (nr: number) => void }) {
  const anfang = Math.floor(Math.min(...r.kurven.map((k) => k.wahr[0]?.t ?? 0)) / 300) * 300
  const ende = Math.ceil((Math.max(...r.kurven.map((k) => Math.max(k.wahr.at(-1)?.t ?? 0, k.eintraege.at(-1)?.t ?? 0))) + 60) / 300) * 300
  const x = (t: number) => LINKS + ((t - anfang) / (ende - anfang)) * (BREIT - LINKS - 60)
  const schritt = ende - anfang > 3000 ? 600 : 300
  const marken = Array.from({ length: Math.floor((ende - anfang) / schritt) + 1 }, (_, i) => anfang + i * schritt)
  const h = r.kurven.length * (HOCH + LUFT) + 34
  return (
    <div className="bildrahmen"><svg className="verlaufsbild" viewBox={`0 0 ${BREIT} ${h}`} role="group" aria-label="Druckverlauf je Trupp">
      {marken.map((m) => <g key={m}><path d={`M${x(m)} 14V${h - 28}`} className="gitter" /><text x={x(m)} y={h - 8} textAnchor="middle" className="achse">{zeit(m)}</text></g>)}
      {r.kurven.map((k, i) => <KurvenBild key={k.id} k={k} oben={i * (HOCH + LUFT) + LUFT} x={x} zeit={zeit} spiele={spiele} />)}
    </svg></div>
  )
}

function KurvenBild({ k, oben, x, zeit, spiele }: { k: Kurve; oben: number; x: (t: number) => number; zeit: (t: number) => string; spiele: (nr: number) => void }) {
  const unten = oben + HOCH, y = (d: number) => unten - (Math.min(300, d) / 300) * HOCH
  if (!k.wahr.length) return null
  const flaeche = (w: typeof k.wahr) => (w.length > 1 ? `M${x(w[0]!.t)} ${unten}` + w.map((p) => `L${x(p.t).toFixed(1)} ${y(p.druck).toFixed(1)}`).join('') + `L${x(w.at(-1)!.t)} ${unten}Z` : '')
  const letzte = k.wahr.at(-1)!, spaetEnde = k.rueckzugBeginn ?? letzte.t
  const rot = k.faellig !== null && spaetEnde - k.faellig > 30 ? k.wahr.filter((p) => p.t >= k.faellig! && p.t <= spaetEnde + 1) : []
  let vorher = -99
  return (
    <g role="group" aria-label={`${k.rufname}, Einträge: ${k.eintraege.map((e) => `${zeit(e.t)} ${e.druck} bar`).join(', ') || 'keine'}`}>
      <text x="0" y={oben + 46} className="kname">{k.rufname}</text><text x="0" y={oben + 68} className="kpers">{k.personen.join(', ')}</text>
      <path d={flaeche(k.wahr)} className="luft" /><path d={flaeche(rot)} className="zuspaet" />
      <path d={`M${LINKS} ${unten}H${BREIT - 60}`} className="boden" />
      {k.grenze !== null && <><path d={`M${x(k.grenzeAb ?? k.wahr[0]!.t)} ${y(k.grenze)}H${x(letzte.t)}`} className="grenzlinie" /><text x={x(letzte.t) + 24} y={y(k.grenze) + 5} className="grenztext">{k.grenze} bar</text></>}
      {rot.length > 0 && <><path d={`M${x(k.faellig!)} ${oben + 8}V${y(k.grenze ?? 0)}`} className="faellig" /><text x={x(k.faellig!) - 8} y={oben + 16} textAnchor="end" className="grenztext">Rückzug war fällig, {zeit(k.faellig!)}</text></>}
      {rot.length > 0 && k.countdown !== null && k.countdown > k.faellig! + 60 && <text x={x(k.faellig!) + 8} y={oben + 16} className="cd">Countdown sagte {zeit(k.countdown)}</text>}
      {k.ereignisse.map((e) => <g key={e.t}><path d={`M${x(e.t)} ${oben}V${unten}`} className="ereignis" /><text x={x(e.t) + 6} y={oben + 34} className="grenztext">{e.text}, {zeit(e.t)}</text></g>)}
      {k.eintraege.map((e, i) => {
        const px = x(e.t), tief = px - vorher < 34; if (!tief) vorher = px
        const klick = e.funkNr !== undefined ? () => spiele(e.funkNr!) : undefined
        return <g key={i} className={klick ? 'eintrag' : ''} {...(klick ? { role: 'button', tabIndex: 0, 'aria-label': `${zeit(e.t)}: ${e.druck} bar, Funkspruch anhören`, onClick: klick, onKeyDown: (ev: React.KeyboardEvent) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); klick() } } } : {})}>
          <circle cx={px} cy={y(e.druck)} r="16" fill="transparent" /><circle cx={px} cy={y(e.druck)} r="5.5" className="punkt" />
          <text x={px} y={y(e.druck) + (tief ? 24 : -13)} textAnchor="middle" className="wert">{e.druck}</text><title>{`${zeit(e.t)}, ${e.druck} bar, Einsatzdauer ${dauer(e.t - k.wahr[0]!.t)}`}</title></g>
      })}
    </g>
  )
}
