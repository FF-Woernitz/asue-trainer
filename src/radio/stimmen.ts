import index from '../../content/audio-index.json'
import { BAUSTEINE, RUFNAMEN, type Baustein, type RufId } from './bausteine'

/** tief und hoch sind dieselbe Stimme wie thorsten, langsamer oder schneller abgespielt und passend schneller oder langsamer gesprochen. */
export type Clipstimme = 'thorsten' | 'tief' | 'hoch' | 'kerstin'
export type SprecherId = RufId | 'gf' | 'fremd' | 'du'

/** [Startbyte, Länge in Bytes, Dauer in ms] */
type Clip = [number, number, number]
export const AUDIO_INDEX = index as unknown as Record<Clipstimme, Record<string, Clip>>

/** tempo verändert Geschwindigkeit und Tonhöhe zugleich, so klingt jeder Trupp anders. */
export const STIMMEN: Record<Exclude<SprecherId, 'du'>, { clip: Clipstimme; tempo: number }> = {
  at: { clip: 'thorsten', tempo: 1 }, wt: { clip: 'kerstin', tempo: 1 }, st: { clip: 'hoch', tempo: 1.14 }, at2: { clip: 'kerstin', tempo: 0.9 },
  si: { clip: 'thorsten', tempo: 1.07 }, si2: { clip: 'kerstin', tempo: 1.09 },
  wo_at: { clip: 'tief', tempo: 0.87 }, wo_wt: { clip: 'hoch', tempo: 1.14 },
  sf_at: { clip: 'thorsten', tempo: 0.93 }, sf_wt: { clip: 'kerstin', tempo: 0.91 },
  do_at: { clip: 'tief', tempo: 0.93 }, do_wt: { clip: 'hoch', tempo: 1.21 },
  gf: { clip: 'thorsten', tempo: 0.95 }, fremd: { clip: 'thorsten', tempo: 1.06 },
}

/** Welche Bausteine eine Stimme braucht. Jede Stimme spricht nur ihre eigenen Rufnamen, das spart Platz. */
export function bausteineFuer(clip: Clipstimme): string[] {
  const hat = (id: SprecherId) => id !== 'du' && STIMMEN[id].clip === clip
  const fremde = (Object.keys(RUFNAMEN) as RufId[]).filter((id) => !hat(id)).flatMap((id) => [`ruf_${id}`, `hier_${id}`])
  return Object.keys(BAUSTEINE).filter((k) => !fremde.includes(k) && (!k.startsWith('gf_') || hat('gf')) && (!k.startsWith('f_') || hat('fremd')))
}

export const PAUSE_ZWISCHEN = 0.05
export const TASTTON = 0.25

export function clipDauer(sprecher: Exclude<SprecherId, 'du'>, k: string): number {
  const { clip, tempo } = STIMMEN[sprecher]
  const c = AUDIO_INDEX[clip]?.[k]
  const roh = c ? c[2] / 1000 : 0.25 + (BAUSTEINE[k]?.sprich.length ?? 5) * 0.065
  return roh / tempo
}

export function spruchDauer(sprecher: Exclude<SprecherId, 'du'>, teile: Baustein[]): number {
  return 2 * TASTTON + teile.reduce((s, t) => s + clipDauer(sprecher, t.k) + PAUSE_ZWISCHEN, 0)
}
