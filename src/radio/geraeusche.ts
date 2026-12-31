import index from '../../content/geraeusche.json'

/** [Startbyte, Länge in Bytes, Dauer in ms, Schleifenlänge in ms oder 0] */
export type GeraeuschClip = [number, number, number, number]
export type Geraeusch = keyof typeof index
export type Schleife = 'motor' | 'pumpe' | 'feuer' | 'wasser' | 'luefter' | 'menge'
export const GERAEUSCHE = index as unknown as Record<Geraeusch, GeraeuschClip>
/** Vorrat vor dem Schleifenanfang, siehe tools/geraeusche-erzeugen.py */
export const SCHLEIFENRAND = 0.3
