// Gibt je Stimme die nötigen Satzbausteine mit Sprechtext als JSON aus (Eingabe für audio-erzeugen.py).
import { createServer } from 'vite'
const s = await createServer({ configFile: false, server: { middlewareMode: true }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } })
const { BAUSTEINE } = await s.ssrLoadModule('/src/radio/bausteine.ts')
const { STIMMEN, bausteineFuer } = await s.ssrLoadModule('/src/radio/stimmen.ts')
const clips = [...new Set(Object.values(STIMMEN).map((x) => x.clip))]
process.stdout.write(JSON.stringify(Object.fromEntries(clips.map((c) => [c, Object.fromEntries(bausteineFuer(c).map((k) => [k, BAUSTEINE[k].sprich]))]))))
await s.close()
