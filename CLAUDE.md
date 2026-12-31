# ASÜ-Trainer

Ausbildungssimulator für die Atemschutzüberwachung. Sprache der Oberfläche: Deutsch, Du-Form.

- Vollständiger Plan: `PLAN.md`. Vor jeder Phase den passenden Abschnitt lesen.
- Aussehen: Einsatz und Truppseiten sind dem Modul ASÜ von MissionBuddies (FWApp) nachgebaut, umgesetzt in `src/ui/thema.css` und `src/ui/stil.css`. Der Entwurf aus dem ZIP (Carbon) gilt nicht mehr, siehe `ABWEICHUNGEN.md`.
- Stand: Phase 0 bis 5 umgesetzt, dazu Aufnahme und Mitschrift des eigenen Funks für die Auswertung. Phase 6 und 7 sonst offen.

## Regeln

- Immer nur die beauftragte Phase umsetzen.
- Fachregeln nur in `src/rules` und `content/`, nie in Komponenten hart codieren.
- Keine Fachregel erfinden. Bei Unklarheit oder Widersprüchen nachfragen.
- Simulationskern bleibt frei von DOM, React und `Date.now()`.
- Wahren Flaschendruck während des Einsatzes nie anzeigen, auch nicht in Tooltips oder im DOM.
- Oberfläche mit eigenem CSS und den Farbvariablen aus `src/ui/thema.css`, keine UI-Bibliothek.
- Bedienablauf nach PLAN.md 3.1. Keine Logos, Screenshots oder Original-Icons von MissionBuddies.
- Das Repository ist öffentlich: keine internen Notizen, offenen Fragen oder persönlichen Daten einchecken.
- Keine echten Namen und keine Funkmitschnitte. Jede Audiodatei mit Lizenz in `CREDITS.md`.
- Keine Netzwerkaufrufe zur Laufzeit außer zum eigenen Host. Schriften mitliefern.
- Der Hinweis „Übung, kein echter Einsatz“ bleibt immer sichtbar.
- Beide Builds (`build:pages`, `build:local`) müssen immer funktionieren.
- Vor jedem Commit: `npm run lint && npm test && npm run build && npm run e2e`
