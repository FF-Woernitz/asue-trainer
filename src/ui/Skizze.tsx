import type { Szenario } from '../sim/szenario'

/** Schnitt durch das Gebäude mit Brandraum und Anmarschweg. */
export function Skizze({ s }: { s: Szenario }) {
  const g = s.geschoss, y = g === 'dg' ? 50 : g === 'og' ? 100 : g === 'eg' || g === 'ha' ? 166 : 233, bx = g === 'dg' ? 275 : 418
  const min = Math.round(s.trupps[0]!.anmarsch.dauer / 60)
  const weg = 'M58 212H' + (g === 'eg' || g === 'ha' ? 418 : g === 'dg' ? '345V98' : `345V${g === 'og' ? 152 : 286}H418`)
  const wo = { og: 'im ersten Obergeschoss', eg: 'im Erdgeschoss', ug: 'im Keller', tg: 'in der Tiefgarage', dg: 'im Dachgeschoss', ha: 'in der Halle' }[g]
  return (
    <svg className="skizze" role="img" aria-label={`Schnitt durch das Gebäude, Brandraum ${wo}, Anmarsch etwa ${min} Minuten`} viewBox="0 0 640 312">
      <path d="M0 232H640V312H0Z" className="erde" />
      <rect x={bx} y={y} width="150" height={g === 'dg' ? 48 : 66} className="brand" />
      <path d={g === 'ha' ? 'M130 178V84L240 56 350 84 460 56 570 84V232H130M330 232V196M330 84V130' : 'M130 100 350 14 570 100M130 100V178M130 230V300H570V100M130 166H310M380 166H570M130 232H310M380 232H570M130 100H310M380 100H570'} className="wand" />
      <path d={weg} className="weg" />
      <circle cx="40" cy="212" r="10" className="du" />
      <text x="40" y="190" textAnchor="middle" className="fett">Du</text>
      <text x={bx + 75} y={y + (g === 'dg' ? 30 : 38)} textAnchor="middle" className="fett weiss">Brandraum</text>
      {g === 'ha' ? <text x="146" y="110">Halle</text> : <><text x="146" y="139">1. OG</text><text x="146" y="190">EG</text><text x="146" y="271">{g === 'tg' ? 'Tiefgarage' : 'Keller'}</text></>}
      <text x="350" y={g === 'dg' || g === 'ha' ? 290 : 80} textAnchor="middle" className="fett">Anmarsch etwa {min} min</text>
    </svg>
  )
}
