import { RUFNAMEN, type RufId } from '../radio/bausteine'
import { TASTE_TAUSCHEN, type Stellung } from '../rules/regeln'
import { imEinsatz, letzterDruck, verbrauchAusEintraegen, warnungVorZiel, type Tafel, type TafelTrupp } from '../tafel/tafel'
import type { Protokoll } from './protokoll'

export interface Hinweis { id: string; text: string; prio: number }

const n = (id: RufId) => RUFNAMEN[id].replace(/^zweiter/, 'Zweiter')

/**
 * Hinweise entstehen nur aus dem, was der Übende gehört und eingetragen hat.
 * Der wahre Druck wird hier bewusst nicht verwendet, sonst würde der Trainer vorsagen.
 */
export function hinweise(p: Protokoll, tafel: Tafel, t: number, stellung: Stellung): Hinweis[] {
  if (stellung === 2) return []
  const frist = stellung === 0 ? 4 : 30
  const liste: Hinweis[] = []
  const sag = (id: string, prio: number, seit: number, text: string, f = frist) => { if (t - seit >= f) liste.push({ id, prio, text }) }
  const funk = p.eintraege.flatMap((x) => (x.quelle === 'sim' && x.e.typ === 'funk' ? [{ t: x.t, f: x.e.spruch }] : []))
  const sim = p.eintraege.flatMap((x) => (x.quelle === 'sim' ? [{ t: x.t, e: x.e }] : []))
  const auf = (id: RufId): TafelTrupp | undefined => tafel.trupps.find((x) => x.rufname === RUFNAMEN[id] || x.rufname === n(id))
  const gesendet = funk.filter((x) => x.f.von === 'du')

  for (const { id } of p.durchgang.trupps) {
    const rufe = funk.filter((x) => x.f.von === id)
    const juengster = rufe.at(-1)
    if (!juengster) continue
    // Ruft der Trupp dieselbe Meldung noch einmal, zählt die Zeit ab dem ersten Mal
    let erster = juengster
    while (erster.f.erneut !== undefined) erster = rufe.find((x) => x.f.nr === erster.f.erneut)!
    const letzter = { t: erster.t, f: juengster.f }
    const ende = letzter.t + letzter.f.dauer, tt = auf(id), wer = n(id)
    const mayday = rufe.find((x) => x.f.art === 'mayday')
    if (mayday) {
      const me = mayday.t + mayday.f.dauer
      if (!sim.some((x) => x.e.typ === 'mayday_bestaetigt' && x.e.trupp === id)) { sag(`mb-${id}`, 100, me, `Mayday vom ${wer}: Kanal nehmen und „Mayday bestätigen“ senden.`, stellung ? 8 : 0); continue }
      if (!sim.some((x) => x.e.typ === 'mayday_gemeldet' && x.e.trupp === id)) sag(`mg-${id}`, 95, me, p.durchgang.rolle === 'gf' ? 'Schick jetzt den Sicherheitstrupp zur Rettung vor.' : 'Melde den Mayday jetzt dem Gruppenführer.', stellung ? 20 : 0)
    }
    if (letzter.f.art !== 'mayday' && !letzter.f.unklar && letzter.f.teile.at(-1)?.k === 'kommen' && !gesendet.some((x) => x.f.an === id && x.t > letzter.t)) sag(`antwort-${id}`, 74, ende, `${wer} wartet auf deine Antwort. Sende „Verstanden“, sonst ruft er wieder.`, stellung ? 20 : 2)
    if (!tt) { sag(`neu-${id}`, 50, ende, `${wer} hat sich angemeldet. Leg ihn links mit + an.`); continue }
    if (tt.status === 'fertig') continue
    const niedrig = letzter.f.werte ? Math.min(...letzter.f.werte.map((w) => w.druck)) : null
    if (letzter.f.unklar && !gesendet.some((x) => x.f.an === id && x.t > letzter.t)) { sag(`unklar-${id}`, 80, ende, `Die Meldung vom ${wer} war nicht eindeutig. Lass sie wiederholen.`, stellung ? 20 : 2); continue }
    if (niedrig !== null && niedrig < tafel.profil.mindestStartdruck && ['anmelden', 'angeschlossen'].includes(letzter.f.art)) { sag(`schwach-${id}`, 85, ende, `${niedrig} bar sind zu wenig. Sende dem ${wer} „${TASTE_TAUSCHEN}“.`); continue }
    const angeschlossen = rufe.filter((x) => x.f.art === 'angeschlossen').at(-1)
    if (tt.status === 'bereit') { if (angeschlossen) sag(`start-${id}`, 70, angeschlossen.t + angeschlossen.f.dauer, `${wer} ist angeschlossen. Drück bei ihm auf Start.`); continue }
    const eintrag = tt.eintraege.at(-1)
    if (letzter.f.art === 'draussen') { sag(`ende-${id}`, 45, ende, `${wer} ist draußen. Beende ihn mit dem Enddruck.`); continue }
    if (['rueckzug_ja', 'rueckzug_selbst', 'auftrag_fertig', 'restdruck'].includes(letzter.f.art) && tt.status !== 'rueckzug') { sag(`rz-${id}`, 55, ende, `Trag beim ${wer} den Rückzug mit Druck ein.`); continue }
    if (letzter.f.teile.some((b) => b.k === 'ziel') && tt.status === 'einsatz') { sag(`ziel-${id}`, 60, ende, `Trag beim ${wer} „Einsatzziel erreicht“ mit dem niedrigsten Druck ein.`); continue }
    if (letzter.f.werte && letzter.f.art !== 'mayday' && eintrag && !tt.eintraege.some((e) => e.druck !== undefined && e.t >= letzter.t)) { sag(`druck-${id}`, 52, ende, `Trag den Druck vom ${wer} ein, es zählt der niedrigste Wert.`); continue }
    if (!imEinsatz(tt) || tt.status === 'rueckzug' || tt.notfall) continue

    const v = verbrauchAusEintraegen(tt), c = tt.eintraege.filter((e) => e.druck !== undefined).at(-1)
    const grenze = tt.rueckzugsdruck, befohlen = gesendet.some((x) => x.f.an === id && x.f.art === 'rueckzug' && x.t > (c?.t ?? 0))
    if (grenze !== null && c && c.druck! <= grenze && !befohlen) sag(`grenze-${id}`, 79, c.t, `Der ${wer} hat nur noch ${c.druck} bar. Ordne den Rückzug an.`, 0)
    else if (grenze !== null && c && v) {
      const um = v.letzter.t + (v.letzter.druck - grenze) / v.rate
      sag(`prognose-${id}`, 75, Math.max(c.t + 45, um - (stellung ? 30 : 60)), `Der ${wer} ist wohl bald bei ${grenze} bar. Frag den Druck ab.`, 0)
    }
    if (warnungVorZiel(tafel, tt) === 'umkehren') sag(`umkehr-${id}`, 78, c?.t ?? t, `Der ${wer} muss bei ${letzterDruck(tt)} bar umkehren, auch ohne das Ziel erreicht zu haben.`, 0)
    if (tt.naechsteAbfrage !== null && t < tt.naechsteAbfrage && stellung === 0) sag(`bald-${id}`, 30, tt.naechsteAbfrage - 45, `Gleich ist die Druckabfrage beim ${wer} fällig.`, 0)
    const rufOhne = gesendet.filter((x) => x.f.an === id && x.f.art !== 'verstanden' && x.t > letzter.t)
    if (rufOhne.length === 1) sag(`ruf1-${id}`, 65, rufOhne[0]!.t, `${wer} antwortet nicht. Ruf ihn noch einmal.`, stellung ? 25 : 12)
    if (rufOhne.length >= 2 && p.durchgang.rolle === 'asue' && !gesendet.some((x) => x.f.art === 'gf_keine_antwort' && x.f.bezug === id)) sag(`ruf2-${id}`, 90, rufOhne[1]!.t, `Zwei Rufe ohne Antwort: Melde das dem Gruppenführer.`, stellung ? 25 : 10)
  }
  const offen = sim.filter((x) => x.e.typ === 'frage').at(-1)
  if (offen && offen.e.typ === 'frage' && !sim.some((x) => x.e.typ === 'frage_beantwortet' && offen.e.typ === 'frage' && x.e.nr === offen.e.nr)) sag('frage', 58, offen.t, `Der Gruppenführer wartet auf Antwort zum ${n(offen.e.bezug)}. Wähle „Stand melden“.`, stellung ? 35 : 10)
  const weg = sim.find((x) => x.e.typ === 'kein_sitr')
  if (weg && !sim.some((x) => x.e.typ === 'ersatz_gemeldet')) sag('sitr', 88, weg.t, 'Es steht kein Sicherheitstrupp mehr bereit. Fordere einen neuen an.', stellung ? 35 : 8)
  const getrennt = sim.filter((x) => x.e.typ === 'getrennt').at(-1)
  if (getrennt && getrennt.e.typ === 'getrennt') {
    const id = getrennt.e.trupp
    if (!gesendet.some((x) => x.t > getrennt.t && x.f.an === id && ['zusammenbleiben', 'rueckzug'].includes(x.f.art))) sag('getrennt', 82, getrennt.t, `Ein Trupp bleibt immer zusammen. Sag das dem ${n(id)}.`, stellung ? 30 : 8)
  }
  return liste.sort((x, y) => y.prio - x.prio)
}
