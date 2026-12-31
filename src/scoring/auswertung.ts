import { RUFNAMEN, type RufId } from '../radio/bausteine'
import { BEWERTUNG, rueckzugsdruck, TASTE_TAUSCHEN } from '../rules/regeln'
import type { Funkspruch, SimEreignis } from '../sim/typen'
import type { TafelTrupp } from '../tafel/tafel'
import type { Protokoll } from './protokoll'

const B = BEWERTUNG, A = BEWERTUNG.annahmen

export interface Fehler {
  t: number
  trupp?: RufId
  kritisch: boolean
  titel: string
  folge: string
  richtig: string
  /** Nummer des Funkspruchs zum Nachhören */
  funkNr?: number
  gewicht: number
}
export interface Kriterium { id: string; titel: string; ergebnis: string; punkte: number; max: number; kritisch?: boolean; ok: boolean }
export interface Kurve {
  id: RufId; rufname: string; personen: string[]
  wahr: { t: number; druck: number }[]
  eintraege: { t: number; druck: number; art: string; funkNr?: number }[]
  grenze: number | null
  /** Ab hier gilt die Grenze (Ziel erreicht) */
  grenzeAb: number | null
  faellig: number | null
  rueckzugBeginn: number | null
  countdown: number | null
  ereignisse: { t: number; text: string }[]
}
export interface Bericht {
  bestanden: boolean
  kritisch: boolean
  punkte: number
  titel: string
  zusammenfassung: string
  kriterien: Kriterium[]
  fehler: Fehler[]
  tipps: Fehler[]
  kurven: Kurve[]
  bis: number
}

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`
const min = (f: Funkspruch) => Math.min(...(f.werte ?? []).map((w) => w.druck))
const name = (id: RufId) => RUFNAMEN[id].replace(/^z/, 'Z')
const der = (id: RufId) => 'der ' + RUFNAMEN[id].replace(/^zweiter/, 'zweite')
const Der = (id: RufId) => 'D' + der(id).slice(1)
const den = (id: RufId) => 'den ' + RUFNAMEN[id].replace(/^zweiter/, 'zweiten')
const beim = (id: RufId) => 'beim ' + RUFNAMEN[id].replace(/^zweiter/, 'zweiten')

type SimE<T extends SimEreignis['typ']> = Extract<SimEreignis, { typ: T }>

/** Bewertet einen Durchgang allein aus dem Protokoll. */
export function werteAus(p: Protokoll): Bericht {
  const fehler: Fehler[] = []
  const alle = p.eintraege
  const bis = alle.at(-1)?.t ?? 0
  const sim = <T extends SimEreignis['typ']>(typ: T) => alle.flatMap((x) => (x.quelle === 'sim' && x.e.typ === typ ? [{ t: x.t, e: x.e as SimE<T> }] : []))
  const funk = sim('funk').map((x) => ({ t: x.t, f: x.e.spruch, n: x.e.nachricht }))
  const phasen = sim('phase')
  const letzteTafel = new Map<number, TafelTrupp>()
  for (const x of alle) if (x.quelle === 'tafel' && x.trupp) letzteTafel.set(x.trupp.id, x.trupp)
  const tafelTrupps = [...letzteTafel.values()]

  const phaseUm = (id: RufId, ph: string) => phasen.find((x) => x.e.trupp === id && x.e.phase === ph)?.t ?? null
  // Letzter Start zählt: Nach einem Flaschentausch beginnt der Einsatz neu
  const startUm = (id: RufId) => phasen.filter((x) => x.e.trupp === id && x.e.phase === 'anmarsch').at(-1)?.t ?? null
  const eingesetzt = p.durchgang.trupps.filter((t) => startUm(t.id) !== null)
  const auf = (id: RufId) => tafelTrupps.find((t) => t.rufname === RUFNAMEN[id] || t.rufname === name(id))
  const gesagt = (id: RufId) => funk.filter((x) => x.f.von === id)
  const gesendet = funk.filter((x) => x.f.von === 'du')
  const notfallUm = (id: RufId) => sim('mayday').find((x) => x.e.trupp === id)?.t ?? null
  const stummUm = (id: RufId) => sim('stumm').find((x) => x.e.trupp === id)?.t ?? null
  const retter = (id: RufId) => funk.some((x) => x.f.von === id && x.f.art === 'beim_trupp')

  const profil = p.durchgang.profil
  const kurven: Kurve[] = []
  let kritisch = false
  const melde = (f: Fehler) => { fehler.push(f); if (f.kritisch) kritisch = true }

  // ---- 1. Rückzug rechtzeitig (kritisch)
  let rueckzugOk = true, rueckzugText = 'alle rechtzeitig'
  for (const tr of eingesetzt) {
    const id = tr.id, start = startUm(id)!, tt = auf(id)
    const anf = gesagt(id).filter((x) => x.f.art === 'angeschlossen').at(-1)
    const ziel = gesagt(id).find((x) => x.t >= start && x.f.werte && (x.f.art === 'ziel' || x.f.teile.some((b) => b.k === 'ziel')))
    const zurueck = phasen.find((x) => x.e.trupp === id && x.e.phase === 'rueckweg' && x.t >= start)?.t ?? null
    const g = sim('grenze').filter((x) => x.e.trupp === id && x.t >= start)[0]
    const wahr = alle.flatMap((x) => x.quelle === 'sim' && ((x.e.typ === 'wahr' && x.e.trupp === id) || (x.e.typ === 'phase' && x.e.trupp === id && ['anmarsch', 'arbeit', 'notfall', 'rueckweg', 'draussen'].includes(x.e.phase))) && x.t >= start ? [{ t: x.t, druck: (x.e as { druck: number }).druck }] : [])
    const grenze = anf?.f.werte && ziel ? rueckzugsdruck(min(anf.f), min(ziel.f), p.durchgang.profil) : g ? g.e.druck : null
    const ausnahme = retter(id) || (notfallUm(id) !== null && (!g || notfallUm(id)! < g.t)) || (stummUm(id) !== null && (!g || stummUm(id)! < g.t + 60))
    let faellig: number | null = null
    if (g && !ausnahme) {
      // Veranlasst ist der Rückzug, sobald der Befehl beginnt. Widerspricht der Trupp, muss der zweite Befehl bald folgen.
      const befehl = gesendet.find((x) => x.n?.an === id && x.n.art === 'rueckzug' && x.t >= start)
      const befohlen = befehl ? befehl.t - befehl.f.dauer : null
      const gilt = befohlen !== null && zurueck !== null && zurueck - befohlen <= 120
      const ende = gilt ? Math.min(befohlen, zurueck) : zurueck ?? bis
      if (ende - g.t > A.rueckzugToleranzSek) {
        const u = beurteileRueckzug(id, start, ende, gilt, (um) => (ziel && um >= ziel.t ? grenze : null) ?? g.e.druck)
        if (u) {
          faellig = u.ab ?? g.t
          if (u.kritisch) { rueckzugOk = false; rueckzugText = `${name(id)} ${u.ab === null ? 'nicht abgefragt' : `${mmss(ende - u.ab)} nach der Meldung`}` } else if (rueckzugOk) rueckzugText = `${name(id)} ging von selbst`
          melde({ t: faellig, trupp: id, kritisch: u.kritisch, gewicht: u.kritisch ? 100 : 70, titel: u.titel, folge: u.folge, richtig: u.richtig, ...(u.funkNr !== undefined ? { funkNr: u.funkNr } : {}) })
        }
      }
    }
    const punkte = (tt?.eintraege ?? []).filter((e) => e.druck !== undefined).map((e) => {
      const q = gesagt(id).filter((x) => x.f.werte && x.t <= e.t + 1).at(-1)
      return { t: e.t, druck: e.druck!, art: e.art, ...(q ? { funkNr: q.f.nr } : {}) }
    })
    const zielEintrag = tt?.eintraege.find((e) => e.art === 'ziel')
    const cd = zielEintrag && tt?.rueckzugsdruck != null && tt.anfangsdruck !== null
      ? zielEintrag.t + ((zielEintrag.druck! - tt.rueckzugsdruck) * (p.durchgang.profil.flaschenvolumen[tt.geraet] ?? 0) / p.durchgang.profil.angenommenerVerbrauch) * 60 : null
    const ereignisse: { t: number; text: string }[] = []
    if (notfallUm(id) !== null) ereignisse.push({ t: notfallUm(id)!, text: 'Mayday' })
    if (stummUm(id) !== null) ereignisse.push({ t: stummUm(id)!, text: 'Keine Antwort mehr' })
    kurven.push({
      id, rufname: name(id), personen: tr.personen, wahr, eintraege: punkte, grenze, grenzeAb: ziel?.t ?? null,
      faellig, rueckzugBeginn: zurueck, countdown: cd, ereignisse,
    })
  }
  if (sim('luft_leer').length) {
    const x = sim('luft_leer')[0]!
    melde({ t: x.t, trupp: x.e.trupp, kritisch: true, gewicht: 110, titel: `${Der(x.e.trupp)} hatte keine Luft mehr`, folge: 'Eine Flasche war leer, bevor der Trupp draußen war.', richtig: 'Hol den Trupp raus, sobald der Rückzugsdruck erreicht ist.' })
    rueckzugOk = false
  }

  /**
   * Es zählt der gemeldete Druck, nie der verborgene: Wer abfragt, den Rückzugsdruck oder weniger hört und dann den Rückzug
   * anordnet, hat alles richtig gemacht. Hochgerechnet werden muss nichts. null heißt: kein Fehler.
   */
  function beurteileRueckzug(id: RufId, start: number, ende: number, befohlen: boolean, grenzeUm: (t: number) => number): { kritisch: boolean; ab: number | null; titel: string; folge: string; richtig: string; funkNr?: number } | null {
    const gefragt = (t: number) => gesendet.some((x) => x.f.an === id && ['druckabfrage', 'wiederholen', 'lage'].includes(x.f.art) && x.t <= t && t - x.t <= 120)
    const m = gesagt(id).filter((x) => x.f.werte && x.t >= start && x.t < ende)
    // Zu lange nichts gehört oder eine fällige Abfrage ausgelassen
    const versaeumt = (um: number) => {
      const vorher = m.filter((x) => x.t < um), tol = profil.abfrageToleranzSek
      return um - (vorher.at(-1)?.t ?? start) > profil.folgeabstandMin * 60 + tol
        || profil.druckhinweiseMin.some((x) => { const soll = start + x * 60; return soll + tol <= um && !vorher.some((y) => y.t >= soll - tol) })
    }
    // Auf eine unklare Meldung hin nachzufragen ist richtig, dann zählt erst die Antwort
    const erste = m.find((x) => min(x.f) <= grenzeUm(x.t) && !(x.f.unklar && gesendet.some((y) => y.f.an === id && ['druckabfrage', 'wiederholen'].includes(y.f.art) && y.t > x.t && y.t - x.t <= A.nachfrageFristSek)))
    const stand = m.at(-1), g = grenzeUm(ende)
    if (erste) {
      const ab = erste.t + erste.f.dauer, druck = min(erste.f), limit = grenzeUm(erste.t)
      if (ende - ab > A.rueckzugNachMeldungSek) return {
        kritisch: true, ab, funkNr: erste.f.nr, titel: `Rückzug ${beim(id)} zu spät angeordnet`,
        folge: `Er meldete ${druck} bar, danach vergingen ${mmss(ende - ab)} Minuten bis zum Rückzug.`, richtig: `Meldet ein Trupp seinen Rückzugsdruck oder weniger, hier ${limit} bar, ordne sofort den Rückzug an.`,
      }
      if (gefragt(erste.t) || !versaeumt(erste.t)) return null
    } else if (!versaeumt(ende)) {
      if (befohlen) return null
      return {
        kritisch: false, ab: null, titel: `${Der(id)} ging von selbst zurück`, folge: `Er war schon unter ${g} bar.${stand ? ` Zuletzt gemeldet: ${min(stand.f)} bar.` : ''}`,
        richtig: 'Frag kurz vor dem Rückzugsdruck noch einmal ab. Meldet der Trupp ihn oder weniger, ordne den Rückzug an.', ...(stand ? { funkNr: stand.f.nr } : {}),
      }
    }
    return {
      kritisch: true, ab: null, titel: `${Der(id)} wurde nicht rechtzeitig abgefragt`, folge: `Er war schon unter ${g} bar, und du wusstest es nicht.`,
      richtig: `Frag jeden Trupp spätestens alle ${profil.folgeabstandMin} Minuten ab. Meldet er seinen Rückzugsdruck oder weniger, ordne den Rückzug an.`, ...(stand ? { funkNr: stand.f.nr } : {}),
    }
  }

  // ---- 2. Mayday und Funkstille (kritisch)
  let maydayText = 'kam nicht vor', maydayOk = true
  for (const m of sim('mayday').filter((x, i, l) => l.findIndex((y) => y.e.trupp === x.e.trupp) === i)) {
    const id = m.e.trupp, ende = m.e.ende
    const best = sim('mayday_bestaetigt').find((x) => x.e.trupp === id), gem = sim('mayday_gemeldet').find((x) => x.e.trupp === id && !x.e.selbst)
    // Gemessen wird der Beginn des Sprechens
    const beginn = (t?: number) => { const s = t === undefined ? undefined : gesendet.find((x) => Math.abs(x.t - t) < 0.01); return t === undefined ? Infinity : Math.max(0, t - (s?.f.dauer ?? 0) - ende) }
    const a = beginn(best?.t), c = beginn(gem?.t)
    const zeit = (x: number) => (x === Infinity ? 'nie' : `nach ${Math.round(x)} s`)
    maydayText = `bestätigt ${zeit(a)}, gemeldet ${zeit(c)}`
    if (a > B.maydayBestaetigtSek) {
      maydayOk = false
      melde({ t: ende, trupp: id, kritisch: true, gewicht: a === Infinity ? 105 : 95, funkNr: m.e.nr, titel: a === Infinity ? 'Mayday nicht bestätigt' : 'Mayday zu spät bestätigt', folge: a === Infinity ? 'Der Trupp wusste nicht, ob ihn jemand gehört hat.' : `Der Trupp wartete ${Math.round(a)} Sekunden auf eine Antwort.`, richtig: `Bestätige einen Mayday innerhalb von ${B.maydayBestaetigtSek} Sekunden, alles andere wartet.` })
    }
    if (c > B.maydayGemeldetSek) {
      maydayOk = false
      melde({ t: ende, trupp: id, kritisch: true, gewicht: c === Infinity ? 104 : 94, funkNr: m.e.nr, titel: p.durchgang.rolle === 'gf' ? `Sicherheitstrupp ${c === Infinity ? 'nicht' : 'zu spät'} eingesetzt` : `Mayday ${c === Infinity ? 'nicht' : 'zu spät'} weitergemeldet`, folge: `${p.durchgang.rolle === 'gf' ? 'Der Einsatz des Sicherheitstrupps kam' : 'Die Meldung an den Gruppenführer kam'} ${c === Infinity ? 'nie' : `erst nach ${Math.round(c)} Sekunden`}.`, richtig: `Sorg innerhalb von ${B.maydayGemeldetSek} Sekunden dafür, dass der Sicherheitstrupp losgeht.` })
    }
  }
  for (const s of sim('stumm')) {
    const g = sim('stumm_gemeldet').find((x) => x.e.trupp === s.e.trupp)
    const rufe = gesendet.filter((x) => x.f.an === s.e.trupp && x.f.art !== 'verstanden' && x.t > s.t && (!g || x.t <= g.t))
    if ((!g || g.e.selbst) && rufe.length) melde({ t: rufe[0]!.t, trupp: s.e.trupp, kritisch: false, gewicht: 60, titel: `Funkstille ${beim(s.e.trupp)} nicht gemeldet`, folge: 'Der Gruppenführer wusste nicht, dass ein Trupp nicht mehr antwortet.', richtig: 'Ruf zwei Mal. Kommt nichts, melde es sofort dem Gruppenführer.' })
    else if (!rufe.length) melde({ t: s.t, trupp: s.e.trupp, kritisch: false, gewicht: 60, titel: `Funkstille ${beim(s.e.trupp)} nicht bemerkt`, folge: 'Der Trupp antwortete nicht mehr, und du hast ihn nicht gerufen.', richtig: 'Frag jeden Trupp zu den festen Zeiten ab, dann fällt Funkstille auf.' })
  }

  // ---- 3. Trupp ohne Sicherheitstrupp (kritisch)
  let sitrOk = true, sitrText = 'immer bereit oder gemeldet'
  for (const k of sim('kein_sitr')) {
    const g = sim('ersatz_gemeldet').find((x) => x.t >= k.t - 30)
    const allein = eingesetzt.some((t) => !retter(t.id) && phaseUm(t.id, 'draussen') === null ? true : (phaseUm(t.id, 'draussen') ?? 0) > k.t + A.ohneSicherheitstruppGemeldetSek)
    if (allein && (!g || g.t - k.t > A.ohneSicherheitstruppGemeldetSek)) {
      sitrOk = false; sitrText = g ? `erst nach ${Math.round(g.t - k.t)} s bemerkt` : 'nicht bemerkt'
      melde({ t: k.t, kritisch: true, gewicht: 90, titel: 'Trupps waren ohne Sicherheitstrupp im Gebäude', folge: g ? `Der neue Sicherheitstrupp wurde erst nach ${Math.round(g.t - k.t)} Sekunden angefordert.` : 'Es wurde kein neuer Sicherheitstrupp angefordert.', richtig: 'Geht der Sicherheitstrupp vor, fordere sofort einen neuen an.' })
    }
  }

  // ---- 4. Druckabfrage bei 1/3 und 2/3
  let soll = 0, ist = 0
  for (const tr of eingesetzt) {
    const id = tr.id, start = startUm(id)!
    const raus = phasen.find((x) => x.e.trupp === id && x.e.phase === 'rueckweg' && x.t >= start)?.t ?? bis
    for (const m of profil.druckhinweiseMin) {
      const um = start + m * 60
      if (um + profil.abfrageToleranzSek > raus || retter(id) || (notfallUm(id) ?? Infinity) < um + 60) continue
      soll++
      const nah = (t: number) => Math.abs(t - um) <= profil.abfrageToleranzSek
      const gefragt = gesendet.some((x) => x.n?.an === id && x.n.art === 'druckabfrage' && nah(x.t))
      const selbst = gesagt(id).some((x) => x.f.werte && nah(x.t)) && (auf(id)?.eintraege ?? []).some((e) => e.druck !== undefined && nah(e.t))
      if (gefragt || selbst) ist++
      else {
        const spaeter = gesendet.find((x) => x.n?.an === id && x.n.art === 'druckabfrage' && x.t > um)
        melde({ t: um, trupp: id, kritisch: false, gewicht: 40, titel: `Abfrage nach ${m} Minuten fehlte`, folge: spaeter ? `Du hast ${den(id)} erst ${mmss(spaeter.t - um)} Minuten später gefragt.` : `Du hast ${den(id)} danach nicht mehr gefragt.`, richtig: `Frag jeden Trupp nach ${profil.druckhinweiseMin.join(' und ')} Minuten ab.`, ...(spaeter ? { funkNr: spaeter.f.nr } : {}) })
      }
    }
  }

  // ---- 5. Einträge stimmen mit dem Funkspruch überein
  let eSoll = 0, eOk = 0
  for (const tr of p.durchgang.trupps) {
    const tt = auf(tr.id)
    if (!tt) continue
    for (const e of tt.eintraege) {
      if (e.druck === undefined) continue
      eSoll++
      const fertig = gesagt(tr.id).filter((x) => x.f.werte && x.t <= e.t + 1)
      // Beim Beenden kann der Trupp schon abgelegt haben, sonst zählt die jüngste Meldung
      const quelle = fertig.at(-1)
      // Beim Start zählt der Anmeldedruck auch dann, wenn die Meldung „angeschlossen“ noch läuft
      const richtig = quelle ? min(quelle.f) : null
      const unklarGeraten = quelle?.f.unklar && e.druck !== richtig
      if (richtig === e.druck) eOk++
      else melde({ t: e.t, trupp: tr.id, kritisch: false, gewicht: 35, titel: `Falscher Druck ${beim(tr.id)}`, folge: richtig === null ? `Du hast ${e.druck} bar eingetragen, ohne dass der Trupp einen Druck gemeldet hatte.` : `Eingetragen hast du ${e.druck} bar, der niedrigste gemeldete Wert war ${richtig} bar.`, richtig: unklarGeraten ? 'Rate nie einen Druck. Lass die Meldung wiederholen.' : 'Es zählt immer der niedrigste Wert im Trupp.', ...(quelle ? { funkNr: quelle.f.nr } : {}) })
    }
  }

  // ---- 6. Pflichtdaten
  let startOk = true, startText = 'alle voll'
  let pSoll = 0, pOk = 0
  const pflicht = (ok: boolean, f: () => Omit<Fehler, 'kritisch' | 'gewicht'>, gewicht = 25) => { pSoll++; if (ok) pOk++; else melde({ ...f(), kritisch: false, gewicht }) }
  const gleich = (a: string, c: string) => a.trim().toLowerCase() === c.trim().toLowerCase()
  for (const tr of p.durchgang.trupps) {
    const id = tr.id, angemeldet = phaseUm(id, 'angemeldet'), start = startUm(id), tt = auf(id)
    if (angemeldet === null) continue
    pflicht(!!tt, () => ({ t: angemeldet, trupp: id, titel: `${name(id)} fehlt auf der Tafel`, folge: `${Der(id)} hat sich angemeldet, stand aber nicht auf deiner Tafel.`, richtig: 'Leg jeden Trupp an, sobald er sich anmeldet.' }), 45)
    if (!tt) { if (start !== null) pSoll += 5; continue }
    const namenOk = tr.personen.length === tt.personen.filter((n) => n.trim()).length && tr.personen.every((n) => tt.personen.some((q) => gleich(q, n)))
    pflicht(namenOk && gleich(tt.fahrzeug, tr.fahrzeug), () => ({ t: angemeldet, trupp: id, titel: `Stammdaten ${beim(id)} stimmen nicht`, folge: 'Namen oder Fahrzeug passen nicht zum Namensschild.', richtig: 'Vergleich Namen und Fahrzeug mit den Namensschildern.' }))
    if (tr.sicherheit || tr.reserve) pflicht(tt.sicherheit, () => ({ t: angemeldet, trupp: id, titel: 'Sicherheitstrupp nicht gekennzeichnet', folge: 'Auf der Tafel war nicht zu sehen, wer als Sicherheitstrupp bereitsteht.', richtig: 'Setz beim Anlegen den Haken „Sicherheitstrupp“.' }))
    if (start === null) continue
    // War der Kanal belegt, kam „Angeschlossen“ später an. Die Frist läuft erst, wenn es zu hören war.
    const gehoert = gesagt(id).find((x) => x.f.art === 'angeschlossen' && x.t >= start)?.t ?? start
    pflicht(tt.startUm !== null && tt.startUm >= start - A.startzeitToleranzSek && tt.startUm <= gehoert + A.startzeitToleranzSek, () => ({ t: start, trupp: id, titel: `Startzeit ${beim(id)} ${tt.startUm === null ? 'fehlt' : 'stimmt nicht'}`, folge: tt.startUm === null ? 'Der Trupp war drin, aber auf der Tafel nie gestartet.' : `Du hast ihn ${mmss(Math.abs(tt.startUm - start))} Minuten ${tt.startUm > start ? 'zu spät' : 'zu früh'} gestartet.`, richtig: 'Drück Start, sobald der Trupp „angeschlossen“ meldet.' }), 38)
    const zielGemeldet = gesagt(id).some((x) => x.f.art === 'ziel' || x.f.art === 'beim_trupp' || x.f.teile.some((b) => b.k === 'ziel'))
    if (zielGemeldet) pflicht(tt.eintraege.some((e) => e.art === 'ziel'), () => ({ t: phaseUm(id, 'arbeit') ?? start, trupp: id, titel: `„Einsatzziel erreicht“ ${beim(id)} fehlt`, folge: 'Ohne diesen Eintrag kennt die Tafel den Rückzugsdruck nicht.', richtig: 'Trag „Einsatzziel erreicht“ mit dem niedrigsten Druck sofort ein.' }), 42)
    const zurueck = phasen.find((x) => x.e.trupp === id && x.e.phase === 'rueckweg' && x.t >= start)?.t
    const rueckzugGemeldet = gesagt(id).some((x) => x.t >= start && ['rueckzug_ja', 'rueckzug_selbst', 'auftrag_fertig', 'restdruck'].includes(x.f.art))
    if (zurueck !== undefined && rueckzugGemeldet && notfallUm(id) === null && stummUm(id) === null) pflicht(tt.eintraege.some((e) => e.art === 'rueckzug'), () => ({ t: zurueck, trupp: id, titel: `Rückzug ${beim(id)} nicht eingetragen`, folge: 'Auf der Tafel war nicht zu sehen, dass der Trupp zurückgeht.', richtig: 'Trag den Beginn des Rückzugs mit Druck ein.' }))
    if (phaseUm(id, 'draussen') !== null) pflicht(tt.status === 'fertig', () => ({ t: phaseUm(id, 'draussen')!, trupp: id, titel: `${name(id)} nicht abgemeldet`, folge: 'Der Trupp war draußen, stand aber weiter im Einsatz.', richtig: 'Beende den Trupp mit dem Enddruck, sobald er sich draußen meldet.' }), 20)
    const schwach = sim('phase').find((x) => x.e.trupp === id && x.e.phase === 'anmarsch' && x.t === start)
    if (schwach && Math.floor(schwach.e.druck / 10) * 10 < profil.mindestStartdruck) { startOk = false; startText = `${name(id)} mit ${Math.floor(schwach.e.druck / 10) * 10} bar`; melde({ t: start, trupp: id, kritisch: true, gewicht: 96, titel: `${Der(id)} ging mit zu wenig Luft vor`, folge: `Mit weniger als ${profil.mindestStartdruck} bar ist das Gerät nicht einsatzbereit.`, richtig: `Sende „${TASTE_TAUSCHEN}“, bevor der Trupp vorgeht.` }) }
  }

  // ---- 7. Unklare Meldung nachgefragt
  let uSoll = 0, uOk = 0
  // Ruft der Trupp dieselbe Meldung noch einmal, zählt sie nur ein Mal
  for (const x of funk.filter((y) => y.f.unklar && !funk.some((z) => z.f.erneut === y.f.nr))) {
    uSoll++
    const id = x.f.von as RufId, ende = x.t + x.f.dauer
    if (gesendet.some((y) => y.f.an === id && ['wiederholen', 'druckabfrage'].includes(y.f.art) && y.t > ende - 1 && y.t - ende <= A.nachfrageFristSek)) uOk++
    else melde({ t: x.t, trupp: id, kritisch: false, gewicht: 37, funkNr: x.f.nr, titel: `Unklare Meldung ${beim(id)} nicht nachgefragt`, folge: 'Ein Wert fehlte, war verschluckt oder konnte nicht stimmen.', richtig: 'Frag sofort nach: „Bitte wiederholen“.' })
  }

  // ---- 8. Funkdisziplin und Übersicht
  const verstoesse = sim('sperrton').length
  let offen = 0, luecken = 0
  for (const q of sim('frage')) {
    const a = sim('frage_beantwortet').find((x) => x.e.nr === q.e.nr)
    if (!a || a.t - q.t > A.antwortFristSek + 10) { offen++; melde({ t: q.t, kritisch: false, gewicht: 30, funkNr: q.e.nr, titel: 'Frage des Gruppenführers blieb offen', folge: `Er wollte wissen, wie lange ${der(q.e.bezug)} noch kann.${a ? ' Die Antwort kam zu spät.' : ' Er bekam keine Antwort.'}`, richtig: 'Antworte kurz mit „Stand melden“, sobald der Kanal frei ist.' }) }
  }
  for (const q of sim('getrennt')) if (!sim('zusammen').some((x) => x.e.trupp === q.e.trupp && x.t - q.t < 90) && !gesendet.some((x) => x.f.an === q.e.trupp && x.f.art === 'rueckzug' && x.t > q.t && x.t - q.t < 90)) {
    offen++; melde({ t: q.t, trupp: q.e.trupp, kritisch: false, gewicht: 50, funkNr: q.e.nr, titel: `${Der(q.e.trupp)} hat sich getrennt`, folge: 'Ein Truppmann war allein unterwegs, und niemand hat widersprochen.', richtig: 'Ein Trupp bleibt immer zusammen. Sag das sofort über Funk.' })
  }
  for (const tr of eingesetzt) {
    const id = tr.id, start = startUm(id)!, ende = phaseUm(id, 'draussen') ?? bis
    const kontakt = [start, ...gesagt(id).map((x) => x.t).filter((t) => t > start && t < ende), ende]
    const l = kontakt.findIndex((t, i) => i > 0 && t - kontakt[i - 1]! > B.maxLueckeMin * 60)
    if (l > 0 && stummUm(id) === null) { luecken++; melde({ t: kontakt[l - 1]!, trupp: id, kritisch: false, gewicht: 33, titel: `Zu lange nichts ${beim(id)} gehört`, folge: `${mmss(kontakt[l]! - kontakt[l - 1]!)} Minuten lang gab es keine Meldung.`, richtig: `Nach spätestens ${B.maxLueckeMin} Minuten brauchst du von jedem Trupp eine Meldung.` }) }
  }
  if (verstoesse > 1) melde({ t: sim('sperrton')[0]!.t, kritisch: false, gewicht: 10, titel: 'Bei belegtem Kanal gesprochen', folge: `${verstoesse} Mal kam der Sperrton, deine Meldung ging nicht raus.`, richtig: 'Hör erst zu und drück, wenn der Kanal frei ist.' })

  // Blieb eine Meldung ohne Antwort, musste der Trupp nachrufen. Kam ein Mayday dazwischen, ist das kein Fehler.
  const nachrufe = funk.filter((x) => x.f.erneut !== undefined && x.f.von !== 'gf').filter((x) => {
    const davor = funk.find((y) => y.f.nr === x.f.erneut)!
    return davor.f.erneut === undefined && !sim('mayday').some((m) => m.t >= davor.t && m.t <= x.t)
  })
  if (nachrufe.length > 1) melde({ t: nachrufe[0]!.t, kritisch: false, gewicht: 32, funkNr: nachrufe[0]!.f.nr, titel: 'Trupps mussten nachrufen', folge: `${nachrufe.length} Meldungen blieben zu lange ohne Antwort. Solange war der Kanal für alle anderen blockiert.`, richtig: 'Antworte sofort auf jede Meldung: „Verstanden“ oder „Bitte wiederholen“.' })

  const g = B.gewichte
  const anteil = (a: number, n: number, m: number) => (n === 0 ? m : Math.round((a / n) * m))
  const gab = eingesetzt.length > 0
  const pAbfr = gab ? anteil(ist, soll, g.abfragen) : 0, pEin = eSoll ? anteil(eOk, eSoll, g.eintraege) : 0
  const pPfl = pSoll ? anteil(pOk, pSoll, g.pflichtdaten) : 0, pNach = gab ? anteil(uOk, uSoll, g.nachgefragt) : 0
  const pFunk = gab ? Math.max(0, g.funk - (Math.max(0, verstoesse - 1) + Math.max(0, nachrufe.length - 1)) * A.abzugFunkverstoss - offen * A.abzugOffeneFrage - luecken * A.abzugLuecke) : 0
  const funkText = [verstoesse > 1 && `${verstoesse} Mal Sperrton`, nachrufe.length > 1 && `${nachrufe.length} Nachrufe`, offen && `${offen} offen`, luecken && `${luecken} Lücke${luecken > 1 ? 'n' : ''}`].filter(Boolean).join(', ') || 'in Ordnung'
  const kriterien: Kriterium[] = [
    { id: 'rueckzug', titel: 'Rückzug rechtzeitig', ergebnis: gab ? rueckzugText : 'kein Trupp im Einsatz', punkte: 0, max: 0, kritisch: true, ok: rueckzugOk },
    { id: 'mayday', titel: 'Mayday bestätigt und gemeldet', ergebnis: maydayText, punkte: 0, max: 0, kritisch: true, ok: maydayOk },
    { id: 'sitr', titel: 'Sicherheitstrupp bereit', ergebnis: sitrText, punkte: 0, max: 0, kritisch: true, ok: sitrOk },
    { id: 'start', titel: 'Volle Flaschen beim Start', ergebnis: gab ? startText : 'kein Trupp im Einsatz', punkte: 0, max: 0, kritisch: true, ok: startOk },
    { id: 'abfragen', titel: 'Pünktliche Abfragen', ergebnis: soll ? `${ist} von ${soll}` : 'keine fällig', punkte: pAbfr, max: g.abfragen, ok: ist === soll },
    { id: 'eintraege', titel: 'Richtig eingetragen', ergebnis: `${eOk} von ${eSoll}`, punkte: pEin, max: g.eintraege, ok: eOk === eSoll && eSoll > 0 },
    { id: 'pflichtdaten', titel: 'Pflichtdaten', ergebnis: pOk === pSoll && pSoll > 0 ? 'vollständig' : `${pOk} von ${pSoll}`, punkte: pPfl, max: g.pflichtdaten, ok: pOk === pSoll && pSoll > 0 },
    { id: 'nachgefragt', titel: 'Bei Unklarheit nachgefragt', ergebnis: uSoll ? `${uOk} von ${uSoll}` : 'kam nicht vor', punkte: pNach, max: g.nachgefragt, ok: uOk === uSoll },
    { id: 'funk', titel: 'Funk und Übersicht', ergebnis: funkText, punkte: pFunk, max: g.funk, ok: funkText === 'in Ordnung' },
  ]
  const punkte = pAbfr + pEin + pPfl + pNach + pFunk
  const abgebrochen = !sim('einsatzende').length
  const bestanden = gab && !kritisch && !abgebrochen && punkte >= A.bestandenAbPunkte
  fehler.sort((a, c) => a.t - c.t)
  const nachGewicht = [...fehler].sort((a, c) => c.gewicht - a.gewicht)
  const tipps = nachGewicht.filter((f, i, l) => l.findIndex((x) => x.richtig === f.richtig) === i).slice(0, 3)
  const schwerster = nachGewicht[0]
  const titel = !gab ? 'Die Übung endete, bevor ein Trupp vorging' : kritisch ? schwerster!.titel : bestanden ? (fehler.length ? 'Alle Trupps sind sicher draußen' : 'Fehlerfrei überwacht') : abgebrochen ? 'Die Übung wurde vorzeitig beendet' : 'Das üben wir noch einmal'
  const zusammenfassung = !gab ? 'Es gibt noch nichts zu bewerten.'
    : (kritisch ? `Damit ist der Durchgang nicht bestanden, obwohl du ${punkte} von 100 Punkten hast.` : bestanden ? `Bestanden mit ${punkte} von 100 Punkten.` : `${punkte} von 100 Punkten, ab ${A.bestandenAbPunkte} ist der Durchgang bestanden.`) + (abgebrochen ? ' Für ein Ergebnis müssen alle Trupps draußen sein.' : '')
  return { bestanden, kritisch, punkte, titel, zusammenfassung, kriterien, fehler, tipps, kurven, bis }
}
