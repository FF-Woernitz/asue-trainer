import type { ReactNode } from 'react'
import { RUFNAMEN, type RufId } from '../radio/bausteine'
import type { SprecherId } from '../radio/stimmen'
import type { Eintrag, TafelStatus, TafelTrupp } from '../tafel/tafel'

const zz = (n: number) => String(n).padStart(2, '0')
export const uhrzeit = (beginn: string, t: number, sek = false) => {
  const [h, m] = beginn.split(':').map(Number), s = (h! * 3600 + m! * 60 + Math.floor(t)) % 86400
  return `${zz(Math.floor(s / 3600))}:${zz(Math.floor(s / 60) % 60)}${sek ? `:${zz(s % 60)}` : ''}`
}
export const dauer = (s: number) => { const x = Math.max(0, Math.floor(s)); return `${zz(Math.floor(x / 60))}:${zz(x % 60)}` }
export const gross = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
export const sprecherName = (id: SprecherId) => (id === 'du' ? 'Du' : id === 'gf' ? 'Gruppenführer' : id === 'fremd' ? 'Anderer Funk' : gross(RUFNAMEN[id as RufId]))
/** „Wörnitz Angriffstrupp - 40/1“: Steht der Ort schon im Rufnamen, kommt er beim Fahrzeug nicht noch einmal. */
export const einsatzmittel = (t: Pick<TafelTrupp, 'rufname' | 'fahrzeug'>) => {
  const ort = t.rufname.split(' ')[0]!, doppelt = ort !== '' && t.fahrzeug.startsWith(`${ort} `)
  return [gross(t.rufname), doppelt ? t.fahrzeug.slice(ort.length + 1) : t.fahrzeug].filter(Boolean).join(' - ')
}
export const nachname = (n: string) => n.split(',')[0]!.trim()
export const ARTEN: Record<Eintrag['art'], string> = { start: 'Trupp gestartet', abfrage: 'Periodische Abfrage', ziel: 'Einsatzziel erreicht', rueckzug: 'Rückzug angetreten', meldung: 'Meldung', notfall: 'Notfall ausgelöst', notfall_ende: 'Notfall aufgehoben', ende: 'Trupp beendet' }

const PFADE = {
  start: <path d="M4 2.5v11l9-5.5z" fill="currentColor" />,
  ziel: <path d="M3.5 14.5v-13M3.5 2.5h9l-2.4 3 2.4 3h-9" />,
  zurueck: <path d="M13 8H3.5M7.5 4 3.5 8l4 4" />,
  warten: <><circle cx="8" cy="8" r="6" /><path d="M8 4.8V8l2.2 1.6" /></>,
  schild: <path d="M8 1.6 13.4 3.6v4c0 3.4-2.3 5.7-5.4 6.9-3.1-1.2-5.4-3.5-5.4-6.900v-4z" />,
  achtung: <><path d="M8 1.8 15 14H1z" fill="currentColor" stroke="none" /><path d="M8 6v4M8 11.700v.6" stroke="var(--achtung-strich, #b3132b)" /></>,
  warnung: <path d="M8 1.800 15 14H1zM8 6v4M8 11.700v.6" strokeWidth="1" />,
  plus: <path d="M8 2v12M2 8h12" />,
  export: <><path d="M4.5 5.500H2v8h12v-8h-2.5" /><path d="M8 1.500v8M5.3 7 8 9.7 10.7 7" /></>,
  mikro: <><rect x="5.7" y="1.3" width="4.6" height="8" rx="2.3" /><path d="M3 7.500a5 5 0 0 0 10 0M8 12.500v2.3" /></>,
  ton: <><path d="M2 6v4h2.600L8 13V3L4.6 6z" fill="currentColor" /><path d="M10.5 5.500a3.5 3.5 0 0 1 0 5M12.5 3.500a6.3 6.3 0 0 1 0 9" /></>,
  haken: <path d="m2.5 8.5 3.7 3.7 7.3-8" />,
  kreuz: <path d="m3.5 3.5 9 9M12.5 3.500l-9 9" />,
  pause: <path d="M4.5 2.500v11M11.5 2.500v11" strokeWidth="3" />,
  haus: <path d="M8 1.300 15 7.700l-.9 1L13 7.700V14.500H9.700V10.300H6.300v4.200H3V7.700l-1.100 1-.9-1z" fill="currentColor" stroke="none" />,
  person: <><circle cx="8" cy="4.900" r="3.400" /><path d="M1.700 14.700c.3-3.700 2-5 4-5.300M14.300 14.700c-.3-3.700-2-5-4-5.300" /></>,
  gruppe: <><circle cx="8" cy="6" r="2" /><circle cx="3.200" cy="6" r="1.600" /><circle cx="12.800" cy="6" r="1.600" /><path d="M5 12.300c.2-2.300 1.300-3.300 3-3.300s2.800 1 3 3.300M.6 11.600c.1-1.900.9-2.900 2.500-2.900M15.400 11.600c-.1-1.900-.9-2.900-2.500-2.900" /></>,
  stift: <path d="m1.500 14.500.9-3.700L11.600 1.600a1.300 1.300 0 0 1 1.900 0l.9.9a1.300 1.300 0 0 1 0 1.900L5.200 13.600zM10.200 3l2.800 2.800" />,
  ort: <><path d="M8 14.800C4.600 10.600 3 8.300 3 6.100a5 5 0 0 1 10 0c0 2.200-1.600 4.500-5 8.700z" /><circle cx="8" cy="6.100" r="1.800" /></>,
  uhr: <><path d="M5.200 2.200a6.400 6.400 0 1 0 5.600 0M8 1.300v2M5 5l3 3.400" /><path d="M2.900 8.300h.8M12.300 8.300h.8M8 12.600v.8" /></>,
  protokoll: <><path d="M12 8.500V14H2.500V2.500H12v1.300M4.700 1.300v2.200M7.200 1.300v2.200M9.700 1.300v2.200M4.700 6h4.500M4.700 8.500h2.700M4.700 11h1.700" /><path d="m8 11.700.5-2 5-5 1.500 1.500-5 5z" /></>,
  schloss: <><path d="M3 6.500h10v8H3z" fill="currentColor" /><path d="M5 6.300V4.500a3 3 0 0 1 6 0v1.800" /><path d="M8 9.300v2.400" stroke="var(--blau)" /></>,
  klammer: <path d="m13.700 7.300-6 6a3.300 3.300 0 0 1-4.700-4.700l6.500-6.500a2.200 2.200 0 0 1 3.100 3.100l-6.300 6.300a1 1 0 0 1-1.500-1.500l5.500-5.500" />,
  scan: <><path d="M1 4.500V2.500A1.500 1.500 0 0 1 2.500 1h2M11.500 1h2A1.500 1.500 0 0 1 15 2.500v2M15 11.500v2a1.500 1.500 0 0 1-1.500 1.500h-2M4.500 15h-2A1.500 1.500 0 0 1 1 13.500v-2" /><rect x="4.200" y="4.200" width="2.600" height="2.600" rx=".5" /><rect x="9.200" y="4.200" width="2.600" height="2.600" rx=".5" /><rect x="4.200" y="9.200" width="2.600" height="2.600" rx=".5" /><rect x="9.200" y="9.200" width="2.600" height="2.600" rx=".5" /></>,
  flasche: <path d="M5.700 3.300a2.300 2.300 0 0 1 4.600 0v8.400c0 1-.6 1.700-1.400 1.900v1.400H7.100v-1.400c-.8-.2-1.400-.9-1.400-1.900z" fill="currentColor" stroke="none" />,
  flaschen: <path d="M3.200 3.300a2.300 2.300 0 0 1 4.600 0v8.400c0 1-.6 1.700-1.400 1.900v1.400H4.600v-1.400c-.8-.2-1.400-.9-1.400-1.900zM8.200 3.300a2.300 2.300 0 0 1 4.600 0v8.400c0 1-.6 1.700-1.400 1.900v1.400H9.600v-1.400c-.8-.2-1.400-.9-1.400-1.900z" fill="currentColor" stroke="none" />,
  kreislauf: <path d="M2.300 7.500a5.800 5.800 0 0 1 10.700-2.600M13.700 8.500A5.800 5.800 0 0 1 3 11.100M13.600 2v3.200h-3.200M2.400 14v-3.200h3.200" />,
  leeren: <path d="M5 3h10v10H5L1 8zM7.700 5.700l4.600 4.600M12.300 5.700l-4.600 4.600" />,
  muell: <path d="M1.800 3.700h12.400M6 3.500V1.600h4v1.900M3.300 3.900l.7 11h8l.7-11M6.300 6.300v6M8 6.300v6M9.700 6.300v6" />,
  senden: <path d="M.8 2 15.500 8 .8 14l2.500-6zM3.300 8h8" fill="currentColor" />,
  winkel: <path d="m2 5.300 6 5.400 6-5.400" />,
  links: <path d="M10.500 2.500 5 8l5.500 5.500" />,
  minus: <path d="M2 8h12" />,
  notiz: <path d="M3 2h10v8.500L9.500 14H3zM13 10.500H9.500V14" />,
} satisfies Record<string, ReactNode>
export function Symbol({ name, gr = 16 }: { name: keyof typeof PFADE; gr?: number }) {
  return <svg aria-hidden="true" width={gr} height={gr} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round">{PFADE[name]}</svg>
}

export type SymbolName = keyof typeof PFADE

/** Kopf der Kachel. Eine fällige Abfrage steht wie in FWApp nur am Bogen, nicht im Kopf. */
export function statusVon(t: TafelTrupp): { text: string; klasse: string; symbol?: SymbolName } {
  if (t.notfall) return { text: 'Notfall', klasse: 'rot', symbol: 'achtung' }
  const m: Record<TafelStatus, [string, string, SymbolName?]> = {
    bereit: [t.sicherheit ? 'Sicherheitstrupp' : 'In Bereitstellung', 'braun'],
    einsatz: ['Im Einsatz', 'gruen', 'start'], ziel: ['Ziel erreicht', 'gruen', 'ziel'], rueckzug: ['Im Rückzug', 'blau', 'zurueck'], fertig: ['Abgeschlossen', 'hell'],
  }
  const [text, klasse, symbol] = m[t.status]
  return { text, klasse, ...(symbol ? { symbol } : {}) }
}
