import type { Tafel, TafelTrupp } from '../tafel/tafel'
import { dauer } from './hilfen'

const R = 98, MX = 110, MY = 106
const punkt = (r: number, a: number) => `${(MX - r * Math.cos(a * Math.PI)).toFixed(2)} ${(MY - r * Math.sin(a * Math.PI)).toFixed(2)}`
const bogen = (r: number, von: number, bis: number) => `M${punkt(r, von)}A${r} ${r} 0 0 1 ${punkt(r, bis)}`

/** Wie in FWApp: außen die feste Skala, innen blau die Zeit bis zur nächsten Abfrage. Fällig heißt JETZT. */
export function Bogen({ t, tafel, jetzt }: { t: TafelTrupp; tafel: Tafel; jetzt: number }) {
  const laeuft = t.startUm !== null && t.status !== 'fertig'
  const rot = tafel.profil.rueckzugUntergrenze / tafel.profil.nennfuelldruck
  const rueckzugJetzt = laeuft && t.status !== 'rueckzug' && (t.alarm?.art === 'rueckzug' || (t.rueckzugUm !== null && jetzt >= t.rueckzugUm))
  const rest = laeuft && t.naechsteAbfrage !== null ? t.naechsteAbfrage - jetzt : null
  const faellig = rueckzugJetzt || (rest !== null && rest <= 0)
  const anteil = faellig || rest === null ? 0 : Math.min(1, rest / (tafel.profil.folgeabstandMin * 60))
  const text = rueckzugJetzt ? 'Rückzug' : rest !== null ? 'Nächste Abfrage' : ''
  return (
    <div className="bogen" data-tour={`bogen-${t.id}`} role="img" aria-label={text ? `${text}: ${faellig ? 'jetzt' : `in ${dauer(rest!)} Minuten`}` : 'Uhr läuft nicht'}>
      <svg viewBox="0 0 220 112">
        <path d={bogen(R, 0, rot)} className="b-rot" /><path d={bogen(R, rot, 0.5)} className="b-orange" /><path d={bogen(R, 0.5, 1)} className="b-gruen" />
        {anteil > 0.005 && <path d={bogen(R - 12, 0, anteil)} className="b-blau" />}
        {faellig ? <text x={MX} y="98" textAnchor="middle" className="b-zeit rot">JETZT</text>
          : rest !== null && <text x={MX} y="98" textAnchor="middle" className="b-zeit gruen">{dauer(rest)}<tspan className="b-einheit" dx="4">min</tspan></text>}
      </svg>
      {text && <b>{text}</b>}
    </div>
  )
}
