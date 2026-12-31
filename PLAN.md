# ASÜ-Trainer: Umsetzungsplan für Claude Code

Simulator zum Üben der Atemschutzüberwachung (ASÜ) am Laptop. Mehrere Trupps, Funk mit Störungen, Auswertung nach dem Einsatz. Läuft auf GitHub Pages und zusätzlich lokal per Doppelklick.

Stand der Recherche: 30.12.2026. **Nur für Ausbildung, nicht für echte Einsätze.** Dieser Hinweis gehört dauerhaft sichtbar in die App.

---

## 1. Grundsatzentscheidungen

### 1.1 Oberfläche: eigene Tafel mit gleichem Bedienablauf

Die Überwachung läuft vollständig im Simulator. Die echte MissionBuddies-App wird nicht gebraucht.

**Gleich wie im Original (Funktion):** Reihenfolge der Schritte, Eingaben, Truppstatus, Abfragearten, Druckeingabe in 10-bar-Schritten, Timer, Alarmauslöser, Rückzugsberechnung, Verlauf. Das ist der Teil, der im Einsatz sitzen muss. Details in Abschnitt 3.1.

**Eigenständig (Gestaltung):** Farben, Typografie, Icons, Anzeigen, Anordnung im Detail, Meldungstexte, Name. Grundlage ist Carbon (Abschnitt 3.2). Keine Logos, Screenshots oder Grafiken des Herstellers.

**Exakte Optik nur mit schriftlicher Erlaubnis des Herstellers.** Dafür ist die Tafel in Logik und Theme getrennt: Liegt eine Freigabe vor, kommt ein zweites Theme dazu, ohne dass sich an Logik, Funk oder Auswertung etwas ändert. Die Anfrage kann parallel zu Phase 0 bis 4 laufen und blockiert nichts.

### 1.2 Hosting: GitHub Pages reicht

Alles läuft im Browser, ein Server ist nicht nötig.

| Bedarf | GitHub Pages | Lokal |
|---|---|---|
| Simulation, Tafel, Auswertung | ja | ja |
| Funkeffekte (Web Audio) | ja, nach einem Startklick | ja |
| Vorproduzierte Sprachclips | ja (Limit: 1 GB Seite, 100 GB Traffic/Monat) | ja |
| Offline | ja, als installierte PWA | ja |
| Ausbilderfenster auf demselben Laptop | ja (BroadcastChannel) | ja, über `window.open`/`postMessage` |
| Ausbilder auf **zweitem Gerät** | erst mit WebRTC | erst mit kleinem lokalem Server |
| Private Stimmaufnahmen der Kameraden | nein, Seite ist öffentlich | ja |

Zwei Builds aus einem Code:

1. `npm run build:pages` erzeugt die PWA, Deployment per GitHub Actions.
2. `npm run build:local` erzeugt ein ZIP mit `index.html`, `start.bat` (Windows) und `start.command` (macOS). Der Start darf weder Node noch Python voraussetzen. Browser blockieren unter `file://` ES-Module und `fetch`. Deshalb: ein klassisches gebündeltes Skript, Audiopakete als per `<script>` geladene `.js`-Dateien. `start.bat` öffnet Edge im App-Fenster.

Bei kostenlosen GitHub-Konten muss das Repo für Pages öffentlich sein. Also keine echten Namen und keine Stimmen ohne Einwilligung einchecken.

### 1.3 Vorhandenes nutzen

**ATrSim2** (https://github.com/KeKo-Service/atrsim2, MIT-Lizenz) simuliert bereits bis zu neun Trupps mit sinkendem Flaschendruck, in TypeScript/Vite, mit von der UI getrennter Rechenlogik. Funk, Audio und Auswertung sind dort nicht erwähnt, genau das ist die Lücke für dieses Projekt. In Phase 0 `docs/Konzept.md` und `src/logik` lesen und entscheiden: übernehmen (mit Lizenzhinweis) oder nur als Vorlage nutzen.

---

## 2. Fachliche Grundlage

### 2.1 Regeln nach FwDV 7 (Stand 2002/2005)

- Verantwortlich ist der Einheitsführer, er darf geeignete Helfer einsetzen.
- Trupp nach **1/3 und 2/3** der erwarteten Einsatzzeit auf den Druck hinweisen.
- Zu erfassen: Namen/Funkrufname, Uhrzeit beim Anschließen, bei 1/3 und 2/3, bei Erreichen des Ziels, bei Beginn des Rückzugs.
- Der Trupp meldet sich beim Anschließen, am Einsatzziel und bei Beginn des Rückwegs.
- Für den Rückweg in der Regel die **doppelte Luftmenge des Hinwegs** einplanen. Maßgeblich ist, wer am meisten verbraucht.
- Gerät unter 90 % Nennfülldruck ist nicht einsatzbereit (300-bar-Gerät: 270 bar).
- Sicherheitstrupp steht bereit. Bei Funkabbruch geht er vor, und ein neuer Sicherheitstrupp wird gestellt.
- Notfallmeldung: „mayday, mayday, mayday – hier <Funkrufname>, <Standort>, <Lage> – mayday, kommen!“

### 2.2 Rechenregeln

```
Anfangsdruck   = niedrigster Wert im Trupp
Rückzugsdruck  = max(50, 2 × (Anfangsdruck − Druck am Ziel))
Minuten bis Rückzug = (Druck am Ziel − Rückzugsdruck) × Flaschenvolumen ÷ Luftverbrauch
```

So rechnet laut Handbuch auch MissionBuddies, mit 50 l/min und 6 l bzw. 12 l Flaschenvolumen.

**Pflicht-Testfälle** (Rückzugsdrücke aus der Hilfestellung der LFS Baden-Württemberg):

| Start | Ziel | Rückzugsdruck | Minuten bei 6 l, 50 l/min |
|---|---|---|---|
| 300 | 260 | 80 bar | 21,6 |
| 300 | 250 | 100 bar | 18,0 |

### 2.3 Der wichtigste Lerneffekt

ATrSim2 nennt aus Messungen abgeleitete Verbräuche von 0,80–1,30 l/s, also **48–78 l/min**. Die App rechnet mit 50. Im ersten Testfall sind 80 bar bei 78 l/min schon nach **13,8 statt 21,6 Minuten** erreicht. Wer nur auf den Countdown schaut und nicht abfragt, merkt das zu spät. Dafür gibt es ein eigenes Szenario.

### 2.4 Regelprofil: FwDV 7 Standard (festgelegt)

Alle Werte liegen in `rules/fwdv7-standard.json`, nichts davon steht fest im Code.

| Wert | Einstellung | Herkunft |
|---|---|---|
| Erwartete Einsatzzeit | 30 min | Annahme für ein 300-bar-Gerät, je Szenario änderbar |
| Druckhinweise | nach 10 und 20 min (1/3 und 2/3) | FwDV 7, Minuten aus der Hilfestellung der LFS BW |
| Mindest-Startdruck | 270 bar | FwDV 7 (90 % von 300 bar) |
| Rückzugsdruck | 2 × Verbrauch Hinweg | FwDV 7 |
| Untergrenze Rückzugsdruck | 50 bar | MissionBuddies, nicht FwDV 7 |
| Angenommener Verbrauch für den Countdown | 50 l/min | MissionBuddies, nicht FwDV 7 |

**Trupp hat das Ziel noch nicht erreicht:** Aus der Rückwegregel folgt, dass er spätestens bei 2/3 des Anfangsdrucks umkehren muss (300 bar → 200 bar, 270 bar → 180 bar). MissionBuddies warnt pauschal ab 210 bar. Die Tafel warnt deshalb ebenfalls ab 210 bar, als Fehler zählt aber erst das Unterschreiten der 2/3-Grenze.

Bewertet wird immer nach FwDV 7, nicht nach App-Verhalten. Weitere Profile sind später möglich, gehören aber nicht zur ersten Version.

---

## 3. Ablauf für den Übenden

1. **Auswahl:** Szenario, Rolle (ASÜ oder Gruppenführer mit Zusatzaufgaben), Schwierigkeit (3.3). Beim ersten Mal vorher die Tour (3.4).
2. **Alarm und Lage:** Einsatzstichwort, Lagebild, Gebäudeskizze, Trupps und Fahrzeuge.
3. **Anmelden:** Trupps registrieren, Drücke aufnehmen. Eine zu schwach gefüllte Flasche muss selbst auffallen.
4. **Einsatz:** Funk hören, sprechen, eintragen, nachfragen, Rückzug anordnen, Gruppenführer informieren.
5. **Einlagen:** siehe Abschnitt 5.
6. **Ende:** alle Trupps draußen und abgemeldet.
7. **Auswertung:** Zeitleiste, Fehler, Funk zum Nachhören, PDF.

**Bildschirm:** oben Lage und Uhr, links Truppliste, Mitte eine Spalte je Trupp, unten Funkgerät mit Sprechtaste. **Der wahre Druck wird im Einsatz nie angezeigt.** Er kommt nur per Funk und in der Auswertung.

**Modi:** Üben (Pause erlaubt) · Prüfung (Punkte, keine Pause, Stufe fest) · Ausbilder (zweites Fenster, Ereignisse live auslösen, Trupps selbst sprechen).

### 3.1 Bedienablauf der Tafel

Funktionale Vorgabe für Phase 2, abgeleitet aus dem öffentlichen Handbuch.

**Ansichten:** Übersicht aller Trupps · Einzelansicht je Trupp mit Verlauf, Einsatzdaten und Stammdaten · abgeschlossene Trupps.

**Trupp in der Übersicht zeigt:** Nummer, Status, Fahrzeug, Mitglieder, Zeit bis zur nächsten Abfrage bzw. bis zum Rückzug, Einsatzdauer.

**Status:** In Bereitstellung oder Sicherheitstrupp → Im Einsatz → Ziel erreicht → Im Rückzug → Abgeschlossen.

1. **Anlegen:** Gerätetyp (Einfach, Doppelt, Regeneration), Anfangsdruck, Fahrzeug, Funkrufname, Überwachender, Truppführer, Truppmann. Bis zu fünf Personen.
2. **Starten:** nur möglich, wenn alle Namen eingetragen sind, niemand doppelt vorkommt und der Anfangsdruck mindestens 270 bar beträgt. Sonst wird der fehlende Punkt genannt. Danach laufen Einsatzdauer und Abfragetimer.
3. **Abfrage eintragen:** Art wählen (periodisch, Einsatzziel erreicht, Rückzug angetreten), dann Druck. Ziel und Rückzug sind je Trupp nur einmal möglich.
4. **Druck wählen:** Tasten von 290 bis 0 bar in 10er-Schritten oder freie Eingabe. Ist der Wert nicht niedriger als der bisher niedrigste, folgt eine Rückfrage. **Abweichung vom Original:** Der Abfragetimer richtet sich nach FwDV 7 (10 und 20 min nach dem Anschließen) und startet nicht nach jeder Eingabe neu. Nach der zweiten Abfrage läuft er im 10-Minuten-Abstand weiter.
5. **Nach „Ziel erreicht“:** Rückzugsdruck und Restminuten nach Abschnitt 2.2 anzeigen.
6. **Alarm:** bei fälliger Abfrage und erreichter Rückzugszeit. Deutlich sichtbar, Dauerton, endet erst mit Bestätigung und springt dann zum Trupp.
7. **Freie Meldung, Einsatzort und Auftrag** eintragbar, alles mit Uhrzeit im Verlauf.
8. **Beenden:** bestätigen, Enddruck nachtragen, Trupp gilt als abgeschlossen.
9. **Sicherheitstrupp:** vor dem Start kennzeichnen. Wird er eingesetzt, startet er wie jeder andere Trupp.

QR-Erfassung, Vitaldaten und Papierkorb bleiben weg, sie helfen beim Üben nicht. Abweichungen vom Original, die beim Umstieg stören könnten, in `ABWEICHUNGEN.md` festhalten.

### 3.2 Gestaltung

> **Überholt:** Es gilt die Bildvorlage des Auftraggebers, siehe `ABWEICHUNGEN.md`.

Entwurf mit sechs Ansichten (Szenario und Schwierigkeit, Tour, Einsatz, ohne Funktext bei Nacht, Mayday, Auswertung): https://claude.ai/artifact/CtUkgyHggpgUKdsphsGeg8
Bilder, Quelltext und die Liste dessen, was im Entwurf fehlt: `docs/design/README.md`.

**Basis ist genau ein Designsystem: Carbon** (IBM, Open Source, Apache 2.0), Paket `@carbon/react`. Es ist für dichte Überwachungsoberflächen gemacht und bringt helles und dunkles Theme mit. Keine Komponenten aus anderen Systemen dazumischen. IBM-Logos nicht verwenden.

- **Aufbau:** links Übersicht und Truppliste mit „Trupp anlegen“ und Abgeschlossenen, daneben eine Spalte je Trupp, unten durchgehend das Funkgerät.
- **Trupp als Flasche:** Gelb zeigt den zuletzt gemeldeten Druck, die rote Linie den Rückzugsdruck. In der Auswertung wird daraus die Kurve des wahren Drucks.
- **Farben nur mit Bedeutung:** Blau 60 `#0f62fe` = Hauptaktion, Gelb 30 `#f1c21b` = Luft und „Du sendest“, Rot 60 `#da1e28` = Grenze oder jetzt handeln, Grün 50 `#24a148` = läuft normal. Rest in Carbon-Grau.
- **Status nie nur über Farbe:** immer Farbe, Form und Text (Kreis = normal, Dreieck = handeln, Raute = Rückzug).
- **Schrift:** IBM Plex Sans, große Zahlen in IBM Plex Sans Condensed. Schriftdateien mitliefern, nicht von Google laden.
- **Eingabe in der Spalte:** Drucktasten und Notfallmaske öffnen sich im Trupp selbst, die anderen Trupps bleiben sichtbar.
- **Bedienflächen** mindestens 44 px, eckige Buttons mit linksbündigem Text. Drei Trupps nebeneinander ab 1280 px, vier ab etwa 1400 px.
- Tag- und Nachtansicht umschaltbar.

### 3.3 Schwierigkeit

Drei feste Stufen plus „Eigene“. Jeder Punkt ist einzeln einstellbar, sobald einer abweicht, heißt die Stufe „Eigene“.

| Einstellung | Einsteiger | Geübt | Einsatznah |
|---|---|---|---|
| Funktext | an | verschwindet nach 5 s | aus |
| Lautstärke | gleich | wechselnd | stark wechselnd |
| Störungen | keine | manchmal | oft |
| Umgebung | ruhig | Pumpe | Pumpe und Lüfter |
| Fremder Funk | aus | wenig | viel |
| Überraschungen | keine | eine | mehrere |
| Hinweise | an | bei Fehlern | aus |

- Bei „Funktext aus“ zeigt das Funkgerät nur Uhrzeit, Sprecher und Pegel. Im Einsatz lässt sich der Text umschalten, in der Prüfung nicht.
- Vorschlag für die Lautstärke: gleich = 0 dB, wechselnd = ±6 dB, stark wechselnd = ±12 dB je Funkspruch. Obergrenze fest begrenzen, damit niemand mit Kopfhörern erschrickt. Lautsprecher vor dem Start mit Probeton einstellen.
- Mayday muss auf jeder Stufe hörbar bleiben. Auf Nachfrage kommt eine Meldung immer etwas deutlicher.
- Die Stufe steht in der Auswertung und im PDF, sonst sind Ergebnisse nicht vergleichbar.
- Alle Werte in `rules/schwierigkeit.json`. Die Modi Üben und Prüfung aus Abschnitt 3 regeln nur noch Pause und Bewertung.

### 3.4 Tour

Neun kurze Schritte direkt in der echten Oberfläche, etwa zwei Minuten. Die Uhr steht dabei still.

1. Aufgabe der Atemschutzüberwachung
2. Spalte = Trupp
3. Gelb = gemeldete Luft, rote Linie = Rückzug
4. Uhr bei null heißt nachfragen
5. **Selbst machen:** Druck abfragen (Sprechtaste)
6. **Selbst machen:** verstümmelte Meldung wiederholen lassen
7. **Selbst machen:** niedrigsten Druck eintragen
8. Notfall-Taste bei Mayday
9. Weiter mit Szenario 1

- Mitmach-Schritte gehen erst weiter, wenn die Aufgabe erledigt ist. Überspringen ist immer möglich.
- Beim ersten Start anbieten, danach jederzeit über „Tour“ in der Kopfzeile.
- Ein Satz pro Gedanke, Du-Form, kein Fachwort ohne Erklärung.

---

## 4. Funk

### 4.1 Kanal

- Digitalfunk im Direktbetrieb (DMO), eine Rufgruppe, nur einer spricht.
- Drückt der Übende, während ein anderer spricht, kommt ein Sperrton und die Meldung wird nicht gesendet. Er muss es danach erneut versuchen. Das Verhalten vor Phase 3 am eigenen Funkgerät prüfen, es hängt von der Programmierung ab.
- Nach dem Drücken kurz warten: Wer sofort losspricht, dem fehlt die erste Silbe.
- Es läuft immer nur ein Gespräch. Wer auf Antwort wartet, ruft wieder, bis die ASÜ bestätigt („Verstanden“). Alle anderen warten, nur ein Mayday darf dazwischen.
- Auf „Bitte wiederholen“ kommt der ganze Funkspruch noch einmal, nicht nur die Drücke.
- Trupps antworten verzögert, manchmal erst beim zweiten Ruf, manchmal gar nicht.
- Höhere Stufen: zweite Rufgruppe, fremde Funksprüche.

### 4.2 Sprechen (Übender)

- **Version 1:** Sprechtaste halten (Leertaste), Empfänger und Meldung per Taste wählen: Druckabfrage · Verstanden (mit Wiederholung) · Bitte wiederholen · Lage? · Rückzug antreten · Notfall bestätigt · Meldung an Gruppenführer. Robust und offline.
- **Version 2:** frei sprechen, lokale Spracherkennung (Whisper im Browser). Kein Cloud-Dienst. Version 1 bleibt als Rückfall.
- Laute Mitsprache ist auch in Version 1 erwünscht. Optional Aufnahme nur im Arbeitsspeicher, zum Anhören in der Auswertung.

### 4.3 Stimmen der Trupps

1. **Standard:** vorab mit Piper erzeugte Clips. Die Stimme `de_DE-thorsten-medium` ist als CC0 dokumentiert, weitere deutsche Stimmen nur nach Lizenzprüfung. Tempo und Tonhöhe je Sprecher variieren.
2. **Besser:** eigene Kameraden sprechen eine Satzliste ein (schriftliche Einwilligung, nur im lokalen Paket).
3. **Notfall-Rückfall:** Browser-Sprachausgabe. Sie lässt sich nicht durch die Funkeffekte leiten, deshalb nicht als Standard.

Druckwerte ändern sich dynamisch. Deshalb Sätze aus Bausteinen zusammensetzen: `[ASÜ von Angriffstrupp] [Einsatzziel erreicht] [Meier] [zwohundertachtzig bar] [Müller] [zwohundertsiebzig bar] [kommen]`. Benötigt werden je Sprecher Drücke von 0 bis 300 in 10er-Schritten plus Satzteile.

**Keine Mitschnitte echten BOS-Funks**, auch nicht aus dem Netz: Abhören und Weitergeben ist in Deutschland grundsätzlich verboten. Echte Sprechweise kommt aus Ausbildungsunterlagen und eigenen Einsprechern.

### 4.4 Musterdialoge (eigene Formulierungen)

```
AT:   Atemschutzüberwachung von Angriffstrupp, kommen.
ASÜ:  Hier Atemschutzüberwachung, kommen.
AT:   Angeschlossen. Berger 300, Kern 290 bar, gehen vor ins erste OG, kommen.
ASÜ:  Verstanden, niedrigster Druck 290, erstes OG, Ende.

ASÜ:  Angriffstrupp von Atemschutzüberwachung, Druckabfrage, kommen.
AT:   Moment … Berger 190, Kern … [Aussetzer] … zig bar, kommen.
ASÜ:  Druck Kern wiederholen, kommen.
AT:   Kern eins-sechs-null, kommen.

AT:   Mayday, mayday, mayday. Hier Angriffstrupp, erstes OG, hinteres Zimmer links,
      Truppmann eingeklemmt, 110 bar. Mayday, kommen.
```

### 4.5 Klang

Kette mit Web Audio: Clip → Maskenfilter (dumpf) → Bandpass ca. 300–3000 Hz → Kompressor → leichte Verzerrung → Störprofil → Ausgabe.

| Profil | Klang |
|---|---|
| Digitalfunk gut | klar, schmalbandig, Tastton |
| Digitalfunk schlecht | verschluckte Silben, metallische Artefakte, Abbruch. **Kein Rauschen**, das ist für Digitalfunk untypisch |
| Digitalfunk Abriss | Trupp ist gar nicht mehr zu hören, auch nicht auf Nachfrage (Szenario 7) |

Analogfunk ist nicht vorgesehen.

Darüber einzeln regelbar: Lungenautomat, Pumpe, Lüfter, Brandgeräusche, Stimmen, Restdruckwarner (ca. 55 ± 5 bar), Notsignalgeber. Geräusche synthetisch erzeugen oder nur CC0-Material verwenden, Quellen in `CREDITS.md`.

Regel: Störungen erschweren, machen die Aufgabe aber nie unlösbar. Auf Nachfrage kommt die Meldung verständlicher.

---

## 5. Szenarien

| # | Titel | Trupps | Lernziel |
|---|---|---|---|
| 1 | Zimmerbrand, ruhig | 1 + SiTr | Grundablauf, alle Pflichteinträge |
| 2 | Zwei Trupps versetzt | 2 + SiTr | zwei Uhren gleichzeitig |
| 3 | Kellerbrand | 2 + SiTr | hoher Verbrauch am Hinweg, früher Rückzug |
| 4 | Der Countdown täuscht | 1 + SiTr | hoher Verbrauch, Abfrage schlägt Countdown |
| 5 | Schlechter Funk | 2 + SiTr | nachfragen, Werte wiederholen |
| 6 | Menschenrettung | 3 + SiTr | Prioritäten, Funkdisziplin |
| 7 | Trupp antwortet nicht | 2 + SiTr | wiederholt rufen, Gruppenführer melden, SiTr |
| 8 | Mayday | 2 + SiTr | Meldung aufnehmen, bestätigen, Funkruhe, SiTr, neuer SiTr, **andere Trupps weiter überwachen** |
| 9 | Tiefgarage mit Ablösung | 4 + 2 SiTr | Trupps tauschen, Übergabe |

Zufallseinlagen: Flasche unter 270 bar · Trupp vergisst Meldung „Ziel erreicht“ · nur ein Druck genannt · Druck steigt angeblich (Ablesefehler) · Trupp will trotz Rückzugsdruck bleiben · Gruppenführer lenkt mit Rückfragen ab · Namen ähnlich · Trupp trennt sich.

Szenario 5 bis 8 greifen Punkte aus einem Unfallbericht (Salzgitter 2014) auf: unklare Zuständigkeit für die ASÜ, keine Kanaltrennung, Lüfterlärm, ein unbeantworteter erster Mayday-Ruf.

### Szenarioformat

```json
{
  "id": "zimmerbrand-2-trupps",
  "titel": "Zimmerbrand 1. OG, zwei Trupps",
  "regelprofil": "fwdv7-standard",
  "seed": 4711,
  "trupps": [
    {
      "id": "at", "rufname": "Angriffstrupp", "status": "bereit",
      "auftrag": "Menschenrettung 1. OG",
      "mitglieder": [
        { "name": "Berger", "startdruck": 300, "verbrauch": 62 },
        { "name": "Kern", "startdruck": 290, "verbrauch": 74 }
      ],
      "phasen": [
        { "typ": "anmarsch", "dauer": 240, "last": 1.1 },
        { "typ": "arbeit", "last": 1.25 }
      ]
    }
  ],
  "ereignisse": [
    { "wenn": { "zeit": 540 }, "typ": "funkstoerung", "stufe": 2, "dauer": 90 },
    { "wenn": { "trupp": "at", "druckUnter": 140 }, "typ": "meldung", "text": "person_gefunden" }
  ]
}
```

Zeiten in Sekunden, `verbrauch` in l/min. Gleicher `seed` ergibt denselben Ablauf, wichtig für Prüfungen und Tests.

---

## 6. Auswertung

**Drei Ebenen:** (1) Was ist passiert, (2) was wurde eingetragen, (3) was wurde gefunkt.

- **Zeitleiste je Trupp:** wahre Druckkurve, eingetragene Punkte, Rückzugslinie, Ereignisse. Klick spielt den Funkspruch ab.
- **Fehlerliste** mit Uhrzeit, Folge und richtigem Verhalten.
- **Gesamturteil** plus maximal drei Verbesserungspunkte.
- **PDF** über die Druckfunktion des Browsers. Ergebnisse bleiben lokal.

| Kriterium | Startwert (vom Ausbilder anpassen) | Gewicht |
|---|---|---|
| Rückzug rechtzeitig veranlasst | vor Erreichen des Rückzugsdrucks | kritisch |
| Mayday bestätigt und weitergemeldet | ≤ 10 s bestätigt, ≤ 30 s gemeldet | kritisch |
| Trupp ohne Sicherheitstrupp drin | 0 Mal unbemerkt | kritisch |
| Druckabfrage bei 1/3 und 2/3 | ± 60 s | 25 % |
| Einträge stimmen mit Funkspruch überein | exakt | 25 % |
| Pflichtdaten vollständig | alle | 20 % |
| Unklare Meldung nachgefragt | immer | 15 % |
| Funkdisziplin, Übersicht über alle Trupps | keine Überlagerung, keine Lücke > 12 min | 15 % |

Ein kritischer Fehler bedeutet „Wiederholen“, unabhängig von der Punktzahl. Bewertet wird, was der Übende wissen konnte, nie der verborgene wahre Druck allein.

---

## 7. Technik

- **TypeScript, Vite, React, Zustand, `@carbon/react`**; Tests mit Vitest und Playwright; PWA mit `vite-plugin-pwa`. Diagramme als eigenes SVG.
- **Simulationskern ohne UI und ohne echte Uhr:** `tick(state, dt) → { state, events }`. Dadurch sind 40-Minuten-Einsätze in Millisekunden testbar.
- Laufzeit aus `performance.now()` ableiten, nicht Timer-Ticks zählen, sonst geht die Uhr im Hintergrundtab falsch.
- Alles landet in einem Ereignisprotokoll. Auswertung und Wiedergabe lesen nur dieses Protokoll.

```
src/
  sim/        Uhr, Luftmodell, Truppverhalten, Ereignisse
  rules/      Regelprofile, Rückzugsberechnung
  radio/      Kanal, Warteschlange, Satzbau, Effekte
  scoring/    Kriterien, Bericht
  ui/         Start, Einsatz, Tafel, Funkgerät, Auswertung, Ausbilder
content/      Szenarien, Satzbausteine
public/audio/ Clips
tools/        Piper-Export, Build „local“
```

---

## 8. Phasen für Claude Code

Eine Phase pro Sitzung oder Branch. Erst weitergehen, wenn „Fertig, wenn“ erfüllt ist.

**Phase 0: Fundament.** Repo, Vite-Projekt, CI, Pages-Deployment, ATrSim2 bewerten.
*Fertig, wenn* eine leere Seite unter der Pages-URL läuft **und** per `start.bat` ohne Installation startet.

**Phase 1: Simulationskern.** Luftmodell, Truppphasen, Regelprofile, Protokoll. Keine Oberfläche.
*Fertig, wenn* die Testfälle aus 2.2 stimmen und Szenario 1 mit gleichem Seed zweimal identisch läuft.

**Phase 2: Tafel.** Bedienablauf nach Abschnitt 3.1 vollständig umsetzen, Aussehen nach 3.2, Logik und Theme getrennt. Schwierigkeitsstufen (3.3) als Einstellungen anlegen.
*Fertig, wenn* alle neun Schritte aus 3.1 getestet sind und Szenario 2 komplett spielbar ist, Funk noch als Text.

**Phase 3: Funk.** Kanal, Sprechtaste, Satzbausteine, Piper-Clips, Effekte, Störprofile.
Audioteil der Schwierigkeit (3.3) anschließen.
*Fertig, wenn* Szenario 2 und 5 mit ausgeschaltetem Funktext nur nach Gehör lösbar sind.

**Phase 4: Auswertung und Tour.** Tour nach 3.4, dazu Kriterien, Zeitleiste, Nachhören, Druckansicht.
*Fertig, wenn* drei automatisierte Durchläufe (fehlerfrei, schlampig, gefährlich) richtig beurteilt werden.

> **Hier mit zwei bis drei Atemschutzgeräteträgern testen**, einer davon ohne jede Erklärung nur mit der Tour, bevor weitergebaut wird. Danach Regeln, Lautstärken und Grenzen anpassen.

**Phase 5: Inhalte.** Szenarien 1–9 und Zufallseinlagen.
*Fertig, wenn* jedes Szenario einmal fehlerfrei und einmal mit typischem Fehler durchgespielt und richtig bewertet wurde.

**Phase 6: Ausbilder.** Zweites Fenster, Ereignisse live, Trupp selbst sprechen, Szenario-Editor.

**Phase 7: Kür.** Lokale Spracherkennung, zweites Gerät per WebRTC, eigene Stimmpakete.

Erste brauchbare Version: Phase 0 bis 4 mit den Szenarien 1, 2 und 5.

---

## 9. Projektregeln

Stehen in `CLAUDE.md` im Hauptverzeichnis und gelten für jede Sitzung.

## 10. Startprompt

Steht in `START.md`.

---

## 11. Vor dem Start klären

Geklärt: Regeln nach FwDV 7 Standard, Digitalfunk an der Einsatzstelle.

1. **Abfragetimer:** Der Plan sieht feste Abfragen nach 10 und 20 Minuten vor (3.1, Schritt 4). In MissionBuddies startet der Timer nach jeder Eingabe neu. Empfehlung: Verhalten wie in der App, FwDV 7 nur in der Auswertung prüfen. Noch nicht entschieden, deshalb als Einstellung im Regelprofil bauen.
2. **Funkrufnamen:** „Angriffstrupp“, „Wassertrupp“ usw. mit Fahrzeugkennung (zum Beispiel 40/1) oder anders? Der Entwurf nutzt die erste Variante.
3. **Rufgruppe:** Gibt es eine eigene für den Atemschutz? Annahme: nein, eine gemeinsame.
4. **Fachliche Prüfung:** Wer schaut drüber, zum Beispiel der Kreisausbilder Atemschutz?
5. **MissionBuddies:** Entschieden: Aufbau der Tafel wie dort, ohne Logos, Bildschirmfotos und Original-Icons.

## 12. Quellen

- FwDV 7: https://hlfs.hessen.de/sites/hlfs.hessen.de/files/2022-09/FwDV%207%20-%20Homepage.pdf
- LFS Baden-Württemberg, Modul ASÜ: https://www.lfs-bw.de/fileadmin/LFS-BW/themen/gesetze_vorschriften/leistungsabzeichen/dokumente/Richtlinie_Leistungsabzeichen_Hilfestellung_Modul_Atemschutz%C3%BCberwachung.pdf
- NLBK, Funkmeldung bei Zielerreichung: https://www.nlbk.niedersachsen.de/download/215027
- MissionBuddies, Gratis-Modul: https://www.missionbuddies.de/kostenfreie-atemschutzueberwachung/
- MissionBuddies, Handbuch: https://www.missionbuddies.de/handbuch/atemschutzueberwachung-trupp-anlegen/ · https://www.missionbuddies.de/handbuch/atemschutzueberwachung-abfragen-rueckzug/ · https://www.missionbuddies.de/handbuch/atemschutzueberwachung-alarme/
- MissionBuddies, AGB: https://www.missionbuddies.de/allgemeine_geschaeftsbedingungen/
- Unfallbericht Salzgitter 2014: https://www.atemschutzunfaelle.de/download/Unfaelle/u20140727-salzgitter.pdf
- ATrSim2: https://github.com/KeKo-Service/atrsim2
- Piper im Browser: https://github.com/jtsage/piper-tts-web/ · Lizenzangabe Thorsten: https://huggingface.co/ashekhossain/minigh-voice-vault
- GitHub-Pages-Limits: https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits

Nicht aus den Quellen, sondern eigene Vorschläge: Bewertungsgrenzen, Szenarien, Funkeffekte, Technikauswahl.
