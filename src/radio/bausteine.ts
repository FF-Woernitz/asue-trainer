import inhalt from '../../content/satzbausteine.json'

export type RufId = keyof typeof inhalt.rufnamen
export const RUFNAMEN = inhalt.rufnamen as Record<RufId, string>
export const NAMENSLISTE: string[] = inhalt.namen

/** Ein Baustein eines Funkspruchs. maskiert: im Funk verschluckt, im Text und Ton unverständlich. */
export interface Baustein { k: string; maskiert?: boolean }

const EINER = ['', 'ein', 'zwo', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun']
const ZEHNER = ['', 'zehn', 'zwanzig', 'dreißig', 'vierzig', 'fünfzig', 'sechzig', 'siebzig', 'achtzig', 'neunzig']

/** Zahl von 0 bis 300 in Zehnerschritten so, wie sie im Funk gesprochen wird (zwo statt zwei). */
export function zahlwort(n: number): string {
  if (n === 0) return 'null'
  const h = Math.floor(n / 100), z = Math.floor((n % 100) / 10)
  return (h ? EINER[h] + 'hundert' : '') + ZEHNER[z]
}

const gross = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

interface Eintrag { text: string; sprich: string }

function alle(): Record<string, Eintrag> {
  const m: Record<string, Eintrag> = {}
  const setze = (k: string, text: string, sprich = text) => { m[k] = { text, sprich } }
  for (const [k, t] of Object.entries(inhalt.saetze)) setze(k, t)
  for (const [k, vorlage] of Object.entries(inhalt.jeRufname))
    for (const [id, n] of Object.entries(RUFNAMEN)) {
      // „dem zweiten …“: gebeugte Form nach „der“ und „den“
      const nach = /\bden \{n\}/.test(vorlage) ? n.replace(/^zweiter/, 'zweiten')
        : /\b[dD]er \{n\}/.test(vorlage) ? n.replace(/^zweiter/, 'zweite') : gross(n)
      setze(`${k}_${id}`, vorlage.replace('{n}', nach))
    }
  for (const n of inhalt.namen) setze(`name_${n}`, n)
  for (let z = 0; z <= 300; z += 10) setze(`zahl_${z}`, String(z), zahlwort(z))
  inhalt.ziffern.forEach((w, i) => setze(`ziffer_${i}`, w))
  return m
}

/** Alle Bausteine mit Anzeigetext und Sprechtext. Grundlage für Anzeige, Simulation und Audio-Erzeugung. */
export const BAUSTEINE = alle()

export const b = (k: string, maskiert = false): Baustein => {
  if (!BAUSTEINE[k]) throw new Error(`Unbekannter Satzbaustein: ${k}`)
  return maskiert ? { k, maskiert } : { k }
}

const istZahl = (k?: string) => !!k && k.startsWith('zahl_')
const istZiffer = (k?: string) => !!k && k.startsWith('ziffer_')

/** Lesbarer Text eines Funkspruchs. Maskierte Bausteine erscheinen als Auslassung. */
export function alsText(teile: Baustein[]): string {
  let s = ''
  teile.forEach((t, i) => {
    const vor = teile[i - 1]?.k, nach = teile[i + 1]?.k
    let wort = t.maskiert ? '…' : BAUSTEINE[t.k]?.text ?? '?'
    if ((istZahl(t.k) || istZiffer(t.k)) && nach?.startsWith('name_')) wort += ','
    if (istZiffer(t.k) && nach === 'kommen') wort += '.'
    s += (i === 0 ? '' : istZiffer(t.k) && istZiffer(vor) ? '-' : ' ') + wort
  })
  return s
}

/** Druck in Einzelziffern, z. B. 190 → eins-neun-null */
export function ziffern(druck: number): Baustein[] {
  return String(druck).split('').map((c) => b(`ziffer_${c}`))
}
