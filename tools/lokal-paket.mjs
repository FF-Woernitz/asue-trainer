// Macht aus dist/lokal ein ZIP, das ohne Installation per Doppelklick läuft.
import { readFileSync, readdirSync, rmSync, statSync, writeFileSync, mkdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import { zipSync } from 'fflate'

const ziel = 'dist/lokal'
// Unter file:// geht kein fetch: Stimmen als klassische Skripte ablegen
const audio = join(ziel, 'audio'), skripte = []
for (const f of readdirSync(audio).filter((x) => x.endsWith('.bin'))) {
  const name = f.replace('.bin', '')
  writeFileSync(join(audio, `${name}.js`), `(window.ASUE_AUDIO=window.ASUE_AUDIO||{}).${name}="${readFileSync(join(audio, f)).toString('base64')}"`)
  rmSync(join(audio, f)); skripte.push(`<script defer src="./audio/${name}.js"></script>`)
}
const html = readFileSync(join(ziel, 'index.html'), 'utf8')
if (html.includes('type="module"') || !html.includes('<script defer')) throw new Error('index.html enthält noch ein ES-Modul')
writeFileSync(join(ziel, 'index.html'), html.replace('<script defer', `${skripte.join('')}<script defer`))

writeFileSync(join(ziel, 'start.bat'), [
  '@echo off', 'rem ASUE-Trainer: oeffnet Edge oder Chrome im App-Fenster, sonst den Standardbrowser.', 'setlocal',
  'set "SEITE=%~dp0index.html"',
  ...['%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe', '%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe', '%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe', '%ProgramFiles(x86)%\\Google\\Chrome\\Application\\chrome.exe', '%LocalAppData%\\Google\\Chrome\\Application\\chrome.exe']
    .map((b) => `if exist "${b}" set "BROWSER=${b}" & goto app`),
  'goto standard', ':app',
  'rem --app braucht eine file-Adresse; ein Windows-Pfad oder ein Umlaut oeffnet nur einen leeren Tab.',
  'set "ADRESSE="',
  'for /f "usebackq delims=" %%U in (`powershell -NoProfile -Command "([uri]$env:SEITE).AbsoluteUri" 2^>nul`) do set "ADRESSE=%%U"',
  'if not defined ADRESSE goto standard',
  'start "" "%BROWSER%" --app="%ADRESSE%" --start-maximized', 'exit /b',
  ':standard', 'start "" "%SEITE%"', ''].join('\r\n'))
// Mitschrift: PowerShell 5.1 liest Umlaute nur mit BOM richtig, die Spracherkennung liest woerter.txt mit LF
const bausteine = JSON.parse(readFileSync('content/satzbausteine.json', 'utf8')), begriffe = JSON.parse(readFileSync('content/mitschrift.json', 'utf8'))
writeFileSync(join(ziel, 'woerter.txt'), [...new Set([...begriffe.wichtig.map((w) => `${w} :5.0`), ...begriffe.woerter, ...bausteine.namen, ...Object.values(bausteine.rufnamen).filter((r) => !begriffe.wichtig.includes(r))])].join('\n') + '\n')
writeFileSync(join(ziel, 'transkription.ps1'), '\ufeff' + readFileSync('tools/transkription.ps1', 'utf8').replace(/^\ufeff/, '').replace(/\r?\n/g, '\r\n'))
writeFileSync(join(ziel, 'start-mit-transkription.bat'), [
  '@echo off', 'rem ASUE-Trainer mit Mitschrift: die Arbeit macht transkription.ps1.',
  'powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0transkription.ps1"',
  'rem 3 heisst: Das Skript hat den Fehler schon erklaert.',
  'if errorlevel 1 if not errorlevel 3 (echo. & echo  PowerShell durfte das Skript nicht ausfuehren. Ohne Mitschrift geht es mit start.bat. & pause)', ''].join('\r\n'))
writeFileSync(join(ziel, 'start.command'), '#!/bin/sh\ncd "$(dirname "$0")" || exit 1\nopen index.html\n')
writeFileSync(join(ziel, 'LIESMICH.txt'), '\ufeff' + ['ASÜ-Trainer', '', 'Nur für die Ausbildung, nicht für echte Einsätze.', '', 'Windows: ZIP entpacken, dann start.bat doppelklicken.', 'macOS: ZIP entpacken, dann start.command doppelklicken. Beim ersten Mal: Rechtsklick, Öffnen.', 'Es wird nichts installiert, und es geht nichts ins Internet.', '',
  'Mitschrift deiner Funksprüche (nur Windows)', 'Starte start-mit-transkription.bat und wähle im Trainer bei „Dein Funk“ das Aufnehmen.', 'In der Auswertung steht dann als Text, was du gesagt hast.',
  'Beim ersten Mal lädt das Skript einmalig rund 680 MB aus dem Internet (Spracherkennung sherpa-onnx und Sprachmodell Parakeet Ultra).', 'Danach läuft alles ohne Internet. Deine Stimme verlässt den PC nicht.', 'Zum Entfernen den Ordner „transkription“ löschen.', ''].join('\r\n'))

const dateien = {}
const geh = (d) => { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) geh(p); else dateien['asue-trainer/' + relative(ziel, p).replaceAll('\\', '/')] = [readFileSync(p), n.endsWith('.command') ? { os: 3, attrs: 0o755 << 16 } : {}] } }
geh(ziel)
mkdirSync('dist', { recursive: true })
writeFileSync('dist/asue-trainer-lokal.zip', zipSync(dateien, { level: 6 }))
console.log(`dist/asue-trainer-lokal.zip, ${Math.round(statSync('dist/asue-trainer-lokal.zip').size / 1024)} KB, ${Object.keys(dateien).length} Dateien`)
