# ASÜ-Trainer

Ausbildungssimulator für die Atemschutzüberwachung. **Nur für die Ausbildung, nicht für echte Einsätze.**

Du überwachst Trupps unter Atemschutz: Funk hören, nachfragen, eintragen, den Rückzug rechtzeitig anordnen. Danach zeigt die Auswertung, wie viel Luft wirklich da war. Alles läuft im Browser, ohne Server und ohne Anmeldung.

## Starten

- **Ohne Installation (Windows):** `npm run build:local` erzeugt `dist/asue-trainer-lokal.zip`. Entpacken, `start.bat` doppelklicken. macOS: `start.command`.
- **Mit Mitschrift (nur Windows):** im selben Ordner `start-mit-transkription.bat` doppelklicken. Beim ersten Mal lädt das Skript rund 680 MB, danach geht es ohne Internet.
- **Im Browser:** https://ff-woernitz.github.io/asue-trainer/ (wird bei jedem Push auf `main` geprüft und neu veröffentlicht)
- **Entwicklung:** `npm install`, dann `npm run dev`. Benötigt Node 22 oder neuer.

## Eigenen Funk aufnehmen

Auf der Startseite bei „Dein Funk“ das Aufnehmen einschalten. Aufgenommen wird nur, solange die Sprechtaste gedrückt ist. In der Auswertung kannst du dich anhören, die Aufnahmen speichern und siehst, was du ausgewählt hattest.

Als Text erscheint dein Funk nur, wenn der Trainer über `start-mit-transkription.bat` läuft. Die Erkennung arbeitet auf dem PC, die Stimme verlässt ihn nicht. Auf der öffentlichen Seite gibt es Aufnahme und Anhören, aber keinen Text. Aufnahmen bleiben im Arbeitsspeicher und sind nach dem Schließen weg.

## Tempo

Im Modus Üben stellst du oben 2×, 5× oder 10× ein. Schneller laufen nur ruhige Zeiten. Bei Funk, Alarm, offener Eingabe und acht Sekunden danach läuft die Uhr normal, ebenso solange ein Trupp auf Antwort wartet. Ein Mayday stellt auf 1× zurück. In der Prüfung gibt es kein Tempo.

## Prüfen

| Befehl | Zweck |
|---|---|
| `npm run lint` | Typen und Regeln, auch: Simulationskern ohne DOM und ohne echte Uhr |
| `npm test` | Rechenregeln, Tafel, Funk, alle Szenarien mit automatischen Übenden |
| `npm run build` | beide Builds |
| `npm run e2e` | beide Builds im Browser, der lokale über `file://` (einmalig `npx playwright install chromium`) |

`?tempo=20` an der Adresse ist nur für die Browsertests: Die Uhr läuft dann immer schnell und ohne Ton der Trupps. Zum Üben gibt es das Tempo oben im Einsatz.

## Aufbau

| Ordner | Inhalt |
|---|---|
| `src/sim` | Simulationskern: Luft, Truppverhalten, Funkkanal |
| `src/rules` | Regelprofil FwDV 7, Schwierigkeit, Funkablauf, Bewertungsgrenzen (JSON, ohne Code änderbar) |
| `src/tafel` | Logik der Tafel |
| `src/radio` | Satzbausteine, Stimmen, Funkklang |
| `src/scoring` | Protokoll, Auswertung, Hinweise |
| `src/ui` | Oberfläche. Farben in `thema.css` |
| `content/szenarien` | 19 Szenarien als JSON, vom einzelnen Trupp bis zu acht Trupps von vier Feuerwehren. 16 bis 19 sind echten Unfällen nachgebaut, Hintergrund und Quelle stehen unter `vorbild` |

Neue Namen oder Sätze in `content/satzbausteine.json` brauchen neue Sprachclips, siehe `tools/audio-erzeugen.py`. Geräusche baut `tools/geraeusche-erzeugen.py`. Begriffe für die Mitschrift stehen in `content/mitschrift.json`.

Weitere Dokumente: [PLAN.md](PLAN.md), [ABWEICHUNGEN.md](ABWEICHUNGEN.md), [CREDITS.md](CREDITS.md)
