import { funke, bediene, neueSitzung, ticke, type Sitzung, type SitzungsOptionen } from '../src/app/sitzung'
import { RUFNAMEN, type RufId } from '../src/radio/bausteine'
import { FWDV7, schwierigkeitFuer } from '../src/rules/regeln'
import { szenario } from '../src/sim/szenario'
import type { Funkspruch, Nachricht } from '../src/sim/typen'
import { imEinsatz, verbrauchAusEintraegen, type Abfrageart } from '../src/tafel/tafel'

export type Art = 'gut' | 'schlampig' | 'gefaehrlich'

export function optionen(id: string, mehr: Partial<SitzungsOptionen> = {}): SitzungsOptionen {
  const s = szenario(id)
  return { szenario: s, schwierigkeit: schwierigkeitFuer('Einsteiger'), profil: FWDV7, rolle: 'asue', modus: 'ueben', seed: s.seed, ...mehr }
}

/**
 * Automatischer Übender. Er sieht nur Funksprüche und die Tafel, nie den wahren Druck.
 * gut: macht alles richtig · schlampig: vergisst Abfragen und trägt falsch ein · gefaehrlich: holt niemanden raus.
 */
export function spiele(o: SitzungsOptionen, art: Art = 'gut', max = 5400, tauschtFlaschen = true, rueckzug = { puffer: 10, verzug: 0 }, antwortet = true): Sitzung {
  const spaeter: { bei: number; n: Nachricht }[] = []
  let s = neueSitzung(o)
  const zuSenden: { n: Nachricht; prio: number }[] = []
  const letzterKontakt: Partial<Record<RufId, number>> = {}
  const wartet: Partial<Record<RufId, { seit: number; rufe: number }>> = {}
  const erledigt = new Set<string>()
  const unklar = new Set<RufId>()
  let sprichtSeit: number | null = null, akt: Nachricht | null = null
  const tt = (id: RufId) => s.tafel.trupps.find((x) => x.rufname === RUFNAMEN[id])
  const tu = (a: Parameters<typeof bediene>[1]) => { s = bediene(s, a).sitzung }
  const sende = (n: Nachricht, prio = 1) => { if (!zuSenden.some((x) => x.n.an === n.an && x.n.art === n.art && x.n.bezug === n.bezug)) zuSenden.push({ n, prio }) }

  /** Jede Meldung mit „Kommen“ bekommt eine Antwort. Ist für den Trupp schon etwas anderes vorgemerkt, reicht das. */
  const hoere = (f: Funkspruch) => {
    if (f.erneut === undefined) verarbeite(f)
    const an = f.von as RufId | 'gf'
    if (antwortet && f.von !== 'fremd' && f.art !== 'mayday' && f.teile.at(-1)?.k === 'kommen' && !zuSenden.some((x) => x.n.an === an)) sende({ an, art: 'verstanden' }, 45)
  }
  const verarbeite = (f: Funkspruch) => {
    const id = f.von as RufId
    if (f.von === 'gf') { if (f.art === 'gf_frage' && art === 'gut') sende({ an: 'gf', art: 'gf_stand', bezug: f.bezug!, druck: 0 }, 5); return }
    if (f.von === 'fremd' || f.von === 'du') return
    letzterKontakt[id] = s.sim.t; delete wartet[id]
    if (f.art === 'mayday') {
      if (art === 'gefaehrlich') return
      if (!erledigt.has('mb' + id)) { erledigt.add('mb' + id); sende({ an: id, art: 'mayday_bestaetigt' }, 100); sende(o.rolle === 'gf' ? { an: 'si', art: 'rettung', bezug: id } : { an: 'gf', art: 'gf_mayday', bezug: id }, 99); tu({ typ: 'notfall', id: tt(id)!.id }) }
      return
    }
    if (f.art === 'getrennt' && art === 'gut') sende({ an: id, art: 'zusammenbleiben' }, 10)
    if (f.art === 'bleiben' && art !== 'gefaehrlich') { sende({ an: id, art: 'rueckzug' }, 20); return }
    if (!f.werte) return
    if (f.unklar) { unklar.add(id); if (art === 'gut') { sende({ an: id, art: 'wiederholen' }, 15); erledigt.add('art' + id + f.art); merkeArt[id] = f.art; return } }
    const w = art === 'schlampig' && f.werte.length > 1 ? Math.max(...f.werte.map((x) => x.druck)) : Math.min(...f.werte.map((x) => x.druck))
    const wirklich = f.art === 'wiederholung' ? merkeArt[id] ?? 'druck' : f.art
    trage(id, wirklich, w, f)
  }
  const merkeArt: Partial<Record<RufId, string>> = {}

  const trage = (id: RufId, was: string, druck: number, f: Funkspruch) => {
    const sim = o.szenario.trupps.find((x) => x.id === id)!
    const namen = s.protokoll.durchgang.trupps.find((x) => x.id === id)!.personen
    let x = tt(id)
    if (was === 'anmelden' || was === 'getauscht') {
      if (!x) { tu({ typ: 'anlegen', daten: { rufname: RUFNAMEN[id], fahrzeug: sim.fahrzeug, personen: namen, anfangsdruck: druck, sicherheit: art !== 'schlampig' && (!!sim.sicherheit || !!sim.reserve), ueberwacher: 'Ich' } }) }
      else tu({ typ: 'aendern', id: x.id, daten: { anfangsdruck: druck } })
      if (druck < 270 && art === 'gut' && tauschtFlaschen) sende({ an: id, art: 'tauschen' }, 30)
      return
    }
    if (!x) return
    if (was === 'angeschlossen') { tu({ typ: 'aendern', id: x.id, daten: { anfangsdruck: druck } }); tu({ typ: 'starten', id: x.id }); return }
    if (was === 'draussen') { tu({ typ: 'beenden', id: x.id, druck }); return }
    let a: Abfrageart = 'abfrage'
    if (['rueckzug_ja', 'rueckzug_selbst', 'auftrag_fertig', 'restdruck', 'funk_defekt'].includes(was)) a = 'rueckzug'
    else if ((was === 'ziel' || was === 'beim_trupp' || f.teile.some((b) => b.k === 'ziel')) && x.status === 'einsatz') a = 'ziel'
    tu({ typ: 'eintragen', id: x.id, art: a, druck })
    x = tt(id)!
    if (a === 'rueckzug' || art === 'gefaehrlich' || x.status === 'rueckzug') return
    const grenze = x.rueckzugsdruck ?? Math.round(x.anfangsdruck! * 2 / 3)
    if (druck <= grenze + rueckzug.puffer && !o.szenario.trupps.find((q) => q.id === id)!.sicherheit) { if (rueckzug.verzug) spaeter.push({ bei: s.sim.t + rueckzug.verzug, n: { an: id, art: 'rueckzug' } }); else sende({ an: id, art: 'rueckzug' }, 20) }
  }

  const DT = 0.5
  let naechsterFunk: { bei: number; f: Funkspruch } | null = null
  while (s.sim.t < max && !s.sim.ende) {
    const r = ticke(s, DT); s = r.sitzung
    for (const e of r.events) {
      if (e.typ === 'funk' && e.spruch.von !== 'du') naechsterFunk = { bei: s.sim.takt + e.spruch.dauer, f: e.spruch }
      if (e.typ === 'kein_sitr' && art === 'gut') sende({ an: 'gf', art: o.rolle === 'gf' ? 'neuer_sitr' : 'gf_sitr_fehlt' }, 50)
    }
    if (naechsterFunk && s.sim.takt >= naechsterFunk.bei) { const f = naechsterFunk.f; naechsterFunk = null; hoere(f) }

    while (spaeter[0] && s.sim.t >= spaeter[0].bei) sende(spaeter.shift()!.n, 20)

    for (const x of s.tafel.trupps) {
      if (!imEinsatz(x) || x.notfall || x.status === 'rueckzug' || art === 'gefaehrlich') continue
      const id = (Object.keys(RUFNAMEN) as RufId[]).find((k) => RUFNAMEN[k] === x.rufname)!
      if (s.sim.trupps.find((q) => q.id === id)!.sicherheit) continue
      const w = wartet[id]
      if (w) {
        if (s.sim.takt - w.seit > 22) {
          if (w.rufe >= 2 && art === 'gut') { if (!erledigt.has('ka' + id)) { erledigt.add('ka' + id); sende({ an: 'gf', art: 'gf_keine_antwort', bezug: id }, 60) } }
          else { w.rufe++; w.seit = s.sim.takt; sende({ an: id, art: 'druckabfrage' }, 12) }
        }
        continue
      }
      // Der gute Übende rechnet aus zwei Einträgen hoch und fragt vor der Grenze noch einmal
      const v = verbrauchAusEintraegen(x), c = x.eintraege.filter((q) => q.druck !== undefined).at(-1)
      const g = x.rueckzugsdruck ?? Math.round(x.anfangsdruck! * 2 / 3)
      const rate = v?.rate ?? 0
      const frage = art === 'gut'
        ? (x.naechsteAbfrage !== null && s.sim.t >= x.naechsteAbfrage) || (rate > 0 && (c!.druck! - rate * (s.sim.t - c!.t)) < g + 14 && s.sim.t - c!.t > 45) || (x.status === 'einsatz' && x.startUm !== null && s.sim.t - x.startUm > 390 && s.sim.t - c!.t > 120)
        : s.sim.t - (letzterKontakt[id] ?? 0) > 840 // schlampig: fragt viel zu selten
      if (frage && s.sim.t - (letzterKontakt[id] ?? 0) > 20) { wartet[id] = { seit: s.sim.takt, rufe: 1 }; sende({ an: id, art: 'druckabfrage' }, 12) }
    }

    const frei = !s.sim.sendet && s.sim.takt >= s.sim.freiAb - 0.4 && !naechsterFunk
    if (sprichtSeit === null && frei && zuSenden.length) {
      zuSenden.sort((a, c) => c.prio - a.prio); akt = zuSenden.shift()!.n
      const f = funke(s, { typ: 'taste_an' }); s = f.sitzung
      if (f.events.some((e) => e.typ === 'sperrton')) { zuSenden.unshift({ n: akt, prio: 50 }); akt = null } else sprichtSeit = s.sim.takt
    } else if (sprichtSeit !== null && s.sim.takt - sprichtSeit >= 2.5) {
      s = funke(s, { typ: 'taste_los', nachricht: akt! }).sitzung
      if (akt!.an !== 'gf' && wartet[akt!.an]) wartet[akt!.an]!.seit = s.sim.takt
      sprichtSeit = null; akt = null
    }
  }
  return s
}
