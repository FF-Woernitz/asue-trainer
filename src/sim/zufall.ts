/** Mulberry32. Der Zustand ist eine Zahl und liegt im Simulationszustand, damit jeder Ablauf wiederholbar ist. */
export function wuerfle(z: { rng: number }): number {
  z.rng = (z.rng + 0x6d2b79f5) | 0
  let t = Math.imul(z.rng ^ (z.rng >>> 15), 1 | z.rng)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
export const zwischen = (z: { rng: number }, a: number, b: number) => a + (b - a) * wuerfle(z)
export const waehle = <T>(z: { rng: number }, liste: readonly T[]): T => liste[Math.floor(wuerfle(z) * liste.length)]!
