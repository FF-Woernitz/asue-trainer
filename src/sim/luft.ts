/** Druck nach dt Sekunden. Verbrauch in l/min, Volumen in l. Ohne Realgas-Korrektur, damit es zu PLAN.md 2.2 passt. */
export function druckNach(druck: number, verbrauch: number, last: number, volumen: number, dt: number): number {
  return Math.max(0, druck - (verbrauch * last * dt) / 60 / volumen)
}
/** So liest der Trupp ab und meldet: auf volle 10 bar abgerundet. */
export const abgelesen = (druck: number) => Math.min(300, Math.floor(druck / 10 + 1e-6) * 10)
