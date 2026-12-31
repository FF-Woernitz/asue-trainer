// Liefert dist/pages unter einem Unterpfad aus, so wie GitHub Pages es tut.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
const TYP = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' }
createServer(async (q, a) => {
  const pfad = decodeURIComponent(new URL(q.url, 'http://x').pathname)
  if (!pfad.startsWith('/asue-trainer/')) { a.writeHead(404).end(); return }
  const rest = normalize(pfad.slice(14) || 'index.html')
  if (rest.startsWith('..')) { a.writeHead(403).end(); return }
  try { const d = await readFile(join('dist/pages', rest)); a.writeHead(200, { 'content-type': TYP[extname(rest)] ?? 'application/octet-stream' }).end(d) } catch { a.writeHead(404).end() }
}).listen(4173, '127.0.0.1', () => console.log('http://localhost:4173/asue-trainer/'))
