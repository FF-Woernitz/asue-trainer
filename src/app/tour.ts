import { RUFNAMEN } from '../radio/bausteine'
import { FWDV7, schwierigkeitFuer } from '../rules/regeln'
import { szenario } from '../sim/szenario'
import { wende, type TafelAktion } from '../tafel/tafel'
import { neueSitzung, type Sitzung } from './sitzung'

export interface TourSchritt { ziel?: string; titel: string; text: string; tun?: string; fertig?: (s: Sitzung) => boolean }

const hatGefunkt = (s: Sitzung, art: string) => s.protokoll.eintraege.some((e) => e.quelle === 'sim' && e.e.typ === 'funk' && e.e.spruch.von === 'wt' && e.e.spruch.art === art) && !s.sim.sendet

export const TOUR: TourSchritt[] = [
  { titel: 'Du bist die Atemschutzüberwachung', text: 'Im Gebäude arbeiten Trupps mit begrenzter Luft. Du fragst ab, schreibst mit und holst sie rechtzeitig raus. Die Tour dauert etwa zwei Minuten, die Uhr steht solange still.' },
  { ziel: 'karte-1', titel: 'Eine Spalte ist ein Trupp', text: 'Oben steht, was der Trupp gerade macht. Darunter findest du Fahrzeug und Namen. Links in der Liste steht jeder Trupp noch einmal.' },
  { ziel: 'bogen-1', titel: 'Der Bogen zeigt die Zeit', text: 'Der blaue Bogen läuft bis zur nächsten Abfrage ab. Hat der Trupp sein Ziel erreicht, steht darunter, bei welchem Druck er zurück muss und wie lange das höchstens noch dauert.' },
  { ziel: 'bogen-2', titel: 'Bei „JETZT“ fragst du nach', text: 'Beim Wassertrupp ist die Abfrage fällig. In der Übung wird dabei das ganze Bild rot, bis du auf „OK“ tippst.' },
  { ziel: 'taste', titel: 'Frag den Druck ab', text: 'Wassertrupp und Druckabfrage sind schon für dich ausgewählt.', tun: 'Halte „Sprechen“ etwa eine Sekunde gedrückt und lass dann los.', fertig: (s) => hatGefunkt(s, 'druck') },
  { ziel: 'wiederholen', titel: 'Nicht verstanden? Nachfragen.', text: 'Bei Lindner hat der Funk den Wert verschluckt. Rate nie einen Druck.', tun: 'Tippe auf „Bitte wiederholen“ und halte dann wieder „Sprechen“.', fertig: (s) => hatGefunkt(s, 'wiederholung') },
  { ziel: 'verstanden', titel: 'Bestätige jede Meldung', text: 'Auf dem Kanal läuft immer nur ein Gespräch. Antwortest du nicht, ruft der Trupp wieder, und alle anderen müssen warten.', tun: 'Tippe auf „Verstanden“ und halte dann „Sprechen“.', fertig: (s) => s.protokoll.eintraege.some((e) => e.quelle === 'sim' && e.e.typ === 'funk' && e.e.spruch.von === 'du' && e.e.spruch.an === 'wt' && e.e.spruch.art === 'verstanden') },
  { ziel: 'karte-2', titel: 'Trag den niedrigsten Wert ein', text: 'Adler hat 200 bar, Lindner 190. Es zählt immer der niedrigere Druck.', tun: 'Tippe beim Wassertrupp auf „Abfrage“, dann auf „Periodische Abfrage“ und auf 190.', fertig: (s) => (s.tafel.trupps[1]?.eintraege.filter((e) => e.druck !== undefined).length ?? 0) > 2 },
  { ziel: 'notfall-1', titel: 'Hörst du „Mayday“, drückst du hier', text: 'Unten auf der Kachel steht „Notfall“. Danach bestätigst du über Funk und sagst dem Gruppenführer Bescheid. Die anderen Trupps überwachst du weiter.' },
  { titel: 'Das war schon alles', text: 'Fang mit „Zimmerbrand, ruhig“ an. Die Tour kannst du jederzeit oben rechts noch einmal starten.' },
]

/** Fester Stand mitten im Einsatz. Die Übungsuhr steht, nur der Funk läuft. */
export function tourSitzung(): Sitzung {
  const s = neueSitzung({ szenario: szenario('zwei-trupps-versetzt'), schwierigkeit: schwierigkeitFuer('Einsteiger'), profil: FWDV7, rolle: 'asue', modus: 'ueben', seed: 1 })
  s.sim.t = 1200; s.sim.steht = true
  s.sim.trupps.forEach((t, i) => {
    t.phase = t.sicherheit ? 'angemeldet' : 'arbeit'; t.phaseSeit = 800; t.gestartet = 0; t.startGemeldet = 300; t.zielGemeldet = 270
    t.mitglieder.forEach((m, k) => { m.druck = [[165, 158], [203, 193], [300, 300]][i]![k]! })
  })
  s.sim.trupps[1]!.sicherUnklar = true
  let tafel = s.tafel
  const tu = (um: number, a: TafelAktion) => { tafel = wende(tafel, a, um).tafel }
  const an = (i: number, um: number, druck: number) => {
    const t = s.protokoll.durchgang.trupps[i]!
    tu(um, { typ: 'anlegen', daten: { rufname: RUFNAMEN[t.id], fahrzeug: t.fahrzeug, personen: [...t.personen], anfangsdruck: druck, sicherheit: t.sicherheit, ueberwacher: 'Ich' } })
  }
  an(0, 20, 290); an(1, 100, 300); an(2, 60, 300)
  tu(150, { typ: 'starten', id: 1 }); tu(390, { typ: 'eintragen', id: 1, art: 'ziel', druck: 250 }); tu(748, { typ: 'eintragen', id: 1, art: 'abfrage', druck: 200 })
  tu(555, { typ: 'starten', id: 2 }); tu(790, { typ: 'eintragen', id: 2, art: 'ziel', druck: 270 })
  tafel = { ...tafel, trupps: tafel.trupps.map((t) => (t.id === 2 ? { ...t, alarm: { art: 'abfrage', seit: 1155, bestaetigt: true } } : t)) }
  return { ...s, tafel }
}
