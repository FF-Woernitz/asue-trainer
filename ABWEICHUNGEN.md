# Abweichungen

## Vom Plan (PLAN.md)

- **Aussehen:** Statt Carbon und dem Entwurf aus dem ZIP ist die Oberfläche dem Modul ASÜ von FWApp (MissionBuddies) nachgebaut: Übersicht mit Kacheln, Seite je Trupp mit Historie, Einsatzdaten und Truppdaten, Alarm über das ganze Fenster. Symbole sind selbst gezeichnet, Logos und Bildschirmfotos nicht enthalten. Deshalb ist `@carbon/react` nicht eingebaut, sondern eigenes CSS mit Farbvariablen in `src/ui/thema.css`. Abschnitt 3.2 des Plans ist damit überholt.
- **Trupp als Bogen statt als Flasche:** Der äußere Bogen ist wie in FWApp eine feste Skala. Der blaue Bogen innen zeigt die Zeit bis zur nächsten Abfrage, bei Fälligkeit steht dort „JETZT“. Den zuletzt gemeldeten Druck zeigt die Historie.
- **Luftmodell ohne Realgas-Korrektur**, damit es zu den Rechenregeln in 2.2 passt. ATrSim2 rechnet bei 300 bar mit Faktor 1,08.
- **Mayday und Rückzugsbefehl** werden vom Trupp immer gehört. Sonst wäre das Ergebnis Glückssache.
- **Mitschrift über ein lokales Skript** statt Whisper im Browser (Abschnitt zu Version 2). Whisper brauchte auf dem Test-PC je Funkspruch 40 s und mehr und erfand bei undeutlicher Sprache ganze Sätze. Parakeet über sherpa-onnx braucht 1 bis 3 s und schreibt dann lieber nichts. Der Text steht nur in der Auswertung und zählt nicht für die Punkte.
- **Zu schwache Flasche beim Start** ist ein kritischer Fehler (Entscheidung des Auftraggebers), im Plan nur Punktabzug.
- **Tempo:** Im Modus Üben lassen sich ruhige Zeiten mit 2×, 5× oder 10× überspringen (Wunsch des Auftraggebers), im Plan läuft alles in Echtzeit. Die Prüfung bleibt in Echtzeit.
- **Szenarien 16 bis 19** sind echten Unfällen nachgebaut, bei denen die Überwachung Fehler machte. Vereinfacht: Der Mayday meldet immer „Truppmann eingeklemmt“. In Tübingen fehlte der Standort im Mayday, hier wird er genannt. Der Eintrag des Ortswechsels zählt nicht für die Punkte.
- **Rückzug rechtzeitig:** Es zählt die Meldung, nicht der wahre Druck (Entscheidung des Auftraggebers). Wer abfragt, den Rückzugsdruck oder weniger hört und dann den Rückzug anordnet, besteht. Kritisch ist, länger als 60 Sekunden nach dieser Meldung nichts anzuordnen oder eine fällige Abfrage auszulassen, während der Trupp unter die Grenze fällt. Im Plan musste der Befehl vor dem Rückzugsdruck kommen.
- **Immer nur ein Gespräch** (Entscheidung des Auftraggebers): Wer mit „Kommen“ endet, behält den Kanal, bis die Atemschutzüberwachung antwortet. Bleibt die Antwort aus, ruft er alle 15 Sekunden mit denselben Werten wieder, alle anderen Stationen warten. Nur ein Mayday darf dazwischen. Rufst du selbst jemanden, bleibt der Kanal für seine Antwort frei. Mussten mehrere Meldungen nachgerufen werden, kostet das Punkte bei „Funk und Übersicht“. Die Zeiten stehen in `src/rules/funk.json`. In der Tour ruft niemand nach, und ruhige Zeiten werden nicht übersprungen, solange jemand wartet.
- **Fahrzeugkennungen** von Wörnitz (40/1), Schillingsfürst (40/1) und Dombühl (42/1) stammen von den Internetseiten der Feuerwehren (Stand 31.12.2026). Weil zwei davon gleich sind, steht der Ort davor. 40/1 und 40/2 ohne Ort sind die eigene, nicht benannte Feuerwehr.

## Von MissionBuddies (für den Umstieg)

- **Abfragetimer:** Voreingestellt sind feste Abfragen 10 und 20 Minuten nach dem Anschließen. „Nach jeder Eingabe neu“ ist auf der Startseite wählbar.
- **Regenerationsgerät:** wählbar, aber ohne Countdown, weil der Plan dafür keine Rechenregel nennt.
- **Notfall** hat eine eigene Maske in der Karte.
- **Nur im Trainer:** das Funkgerät unten, das Tempo, die Tour, Pause und der Hinweis „Übung, kein echter Einsatz“.
- **Ohne Funktion:** Tagebuch, Stärkeübersicht, Protokoll, Anhänge, Nachtrag, Material und QR-Scan stehen an ihrem Platz und sagen beim Antippen, dass es sie im Trainer nicht gibt.
- Ohne Vitaldaten und Papierkorb. Gelöschte Trupps lassen sich nicht wiederherstellen.
