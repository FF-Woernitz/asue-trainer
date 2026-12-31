// VS Code startet Terminals unter Windows teils mit kleinem Laufwerksbuchstaben (c:\).
// Vitest lädt sich dann doppelt und findet keine Tests. Deshalb hier mit großem Buchstaben starten.
import { spawnSync } from 'node:child_process'
const cwd = process.cwd().replace(/^[a-z]:/, (x) => x.toUpperCase())
const r = spawnSync(process.execPath, [`${cwd}/node_modules/vitest/vitest.mjs`, 'run', ...process.argv.slice(2)], { cwd, stdio: 'inherit' })
process.exit(r.status ?? 1)
