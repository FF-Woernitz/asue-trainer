import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { useLaden } from '../app/laden'
import { Symbol, type SymbolName } from './hilfen'

/** Feld mit Umriss. Die Beschriftung rückt in den Rand, sobald etwas drinsteht oder das Feld den Fokus hat. */
export function Umriss({ text, voll, klasse = '', children }: { text: string; voll: boolean; klasse?: string; children: ReactNode }) {
  return <div className={`umriss ${voll ? 'voll' : ''} ${klasse}`}><span aria-hidden="true">{text}</span>{children}</div>
}

interface WahlProps { name: string; wert: string; liste: string[]; platzhalter: string; onWert: (w: string) => void; fehlt?: boolean; gesperrt?: boolean; umriss?: boolean }

/** Auswahl mit Suche: tippen filtert die Liste. Der Stift schaltet auf reine Texteingabe um. */
export function Wahlfeld({ name, wert, liste, platzhalter, onWert, fehlt, gesperrt, umriss }: WahlProps) {
  const [manuell, setManuell] = useState(false)
  const [ort, setOrt] = useState<{ left: number; width: number; top?: number; bottom?: number; maxHeight: number } | null>(null)
  const [suche, setSuche] = useState<string | null>(null), [nr, setNr] = useState(-1)
  const feld = useRef<HTMLInputElement>(null), menue = useRef<HTMLUListElement>(null)
  const treffer = suche === null ? liste : liste.filter((x) => x.toLowerCase().includes(suche.trim().toLowerCase()))
  const offen = ort !== null && !manuell && !gesperrt && treffer.length > 0 && !(suche !== null && treffer.length === 1 && treffer[0] === wert)
  const oeffne = () => {
    const r = feld.current!.parentElement!.getBoundingClientRect(), unten = window.innerHeight - r.bottom - 12, oben = r.top - 12
    const nachOben = unten < 180 && oben > unten
    setOrt({ left: r.left, width: r.width, maxHeight: Math.min(330, nachOben ? oben : unten), ...(nachOben ? { bottom: window.innerHeight - r.top + 2 } : { top: r.bottom + 2 }) })
  }
  const zu = () => { setOrt(null); setSuche(null); setNr(-1) }
  const nimm = (x: string) => { onWert(x); zu() }
  const taste = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!offen) oeffne(); setNr((n) => (n + (e.key === 'ArrowDown' ? 1 : -1) + treffer.length) % Math.max(1, treffer.length)) }
    if (e.key === 'Enter' && offen && treffer[nr]) { e.preventDefault(); nimm(treffer[nr]!) }
    if (e.key === 'Escape') zu()
  }
  useEffect(() => { menue.current?.children[nr]?.scrollIntoView({ block: 'nearest' }) }, [nr])
  const eingabe = (
    <input ref={feld} aria-label={name} role="combobox" aria-expanded={offen} aria-controls={`liste-${name}`} aria-autocomplete="list" autoComplete="off" maxLength={40}
      value={wert} placeholder={umriss || manuell ? '' : platzhalter} disabled={gesperrt} onFocus={oeffne} onClick={() => { if (!offen) { setSuche(null); oeffne() } }} onBlur={zu} onKeyDown={taste}
      onChange={(e) => { onWert(e.target.value); setSuche(e.target.value); setNr(-1); if (!ort) oeffne() }} />
  )
  return (
    <div className="wahlfeld">
      {umriss ? <Umriss text={platzhalter} voll={!!wert || !!ort} klasse={fehlt ? 'fehlt' : ''}>{eingabe}</Umriss>
        : manuell ? <Umriss text="Manuelle Eingabe" voll klasse={fehlt ? 'fehlt' : ''}>{eingabe}<button type="button" className="bild" aria-label={`${name} leeren`} disabled={gesperrt} onClick={() => { onWert(''); feld.current?.focus() }}><Symbol name="leeren" gr={22} /></button></Umriss>
          : <div className={`umriss wahl ${fehlt ? 'fehlt' : ''}`}>{eingabe}<Symbol name="winkel" gr={20} /></div>}
      {!umriss && <button type="button" className="bild" aria-label={`${name} von Hand eingeben`} aria-pressed={manuell} disabled={gesperrt} onClick={() => { setManuell(!manuell); zu() }}><Symbol name="stift" gr={20} /></button>}
      {offen && <ul ref={menue} id={`liste-${name}`} className="auswahl" role="listbox" aria-label={name} style={ort}>{treffer.map((x, i) => <li key={x} role="option" aria-selected={x === wert} className={i === nr ? 'da' : ''} onPointerDown={(e) => { e.preventDefault(); nimm(x) }}>{x}</li>)}</ul>}
    </div>
  )
}

/** Druck in Zehnerschritten oder von Hand. */
export function Druckfeld({ name, wert, onWert, gesperrt }: { name: string; wert: number | null; onWert: (w: number | null) => void; gesperrt?: boolean }) {
  const um = (d: number) => onWert(Math.max(0, Math.min(330, (d > 0 ? Math.floor((wert ?? 0) / 10) : Math.ceil((wert ?? 0) / 10)) * 10 + d)))
  return (
    <div className="druckfeld">
      <button type="button" aria-label="10 bar weniger" disabled={gesperrt} onClick={() => um(-10)}><Symbol name="minus" gr={18} /></button>
      <label><input aria-label={name} inputMode="numeric" value={wert ?? ''} disabled={gesperrt} onFocus={(e) => e.target.select()} onChange={(e) => { const v = e.target.value.replace(/\D/g, '').slice(0, 3); onWert(v ? Number(v) : null) }} />bar</label>
      <button type="button" aria-label="10 bar mehr" disabled={gesperrt} onClick={() => um(10)}><Symbol name="plus" gr={18} /></button>
    </div>
  )
}

/** Teile von FWApp, die zum Üben nicht gebraucht werden. Sie stehen an ihrem Platz und sagen beim Antippen, dass es sie hier nicht gibt. */
export function Attrappe({ was, symbol, klasse, children }: { was: string; symbol?: SymbolName; klasse: string; children?: ReactNode }) {
  const sage = useLaden((z) => z.sage)
  return <button type="button" className={klasse} aria-label={`${was}, im Trainer ohne Funktion`} onClick={() => sage(`${was} gibt es im Trainer nicht.`)}>{symbol && <Symbol name={symbol} gr={20} />}{children}</button>
}

export function Fenster({ titel, zu, children }: { titel: string; zu: () => void; children: ReactNode }) {
  useEffect(() => { const k = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') zu() }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [zu])
  return (
    <div className="vorhang" onPointerDown={(e) => { if (e.target === e.currentTarget) zu() }}>
      <section className="fenster" role="dialog" aria-modal="true" aria-label={titel}><header><h2>{titel}</h2><button type="button" className="leicht" aria-label="Schließen" autoFocus onClick={zu}><Symbol name="kreuz" /></button></header>{children}</section>
    </div>
  )
}
