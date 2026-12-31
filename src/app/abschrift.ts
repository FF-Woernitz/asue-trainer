import { schreibweise } from '../../content/mitschrift.json'

const FOLGEN = Object.entries(schreibweise).map(([richtig, falsch]) => [richtig, new RegExp(`(?<![\\p{L}\\d])(${falsch.join('|')})(?![\\p{L}\\d])`, 'giu')] as const)

/** Macht aus der Rohausgabe der Spracherkennung lesbaren Text. Leer heißt: nichts Brauchbares verstanden. */
export function bereinige(roh: string): string {
  const text = roh.replace(/\s+/g, ' ').trim()
  // Bei unverständlichem Ton rät die Erkennung manchmal eine Sprache mit anderer Schrift
  if (!/[\p{L}\d]/u.test(text) || /[^\p{Script=Latin}\P{L}]/u.test(text)) return ''
  return FOLGEN.reduce((t, [richtig, muster]) => t.replace(muster, richtig), text).replace(/(\S) Bar(?![\p{L}])/gu, '$1 bar').replace(/(\d)bar(?!\p{L})/gu, '$1 bar')
}
