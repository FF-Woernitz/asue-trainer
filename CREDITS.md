# Quellen und Lizenzen

| Was | Herkunft | Lizenz |
|---|---|---|
| `public/audio/thorsten.bin`, `tief.bin`, `hoch.bin` | Erzeugt mit Piper, Stimme `de_DE-thorsten-medium`, Notrufe mit `de_DE-thorsten_emotional-medium`. Datensatz: https://github.com/thorstenMueller/Thorsten-Voice | CC0 (laut Model Card) |
| `public/audio/kerstin.bin` | Erzeugt mit Piper, Stimme `de_DE-kerstin-low`. Datensatz: https://github.com/rhasspy/dataset-voice-kerstin | CC0 (laut Model Card) |
| `public/audio/geraeusche.bin`: Feuer, Wasser, Motor, Pumpe, Säge, Menschen und weitere Geräusche | Aufnahmen Nr. 0148, 0174, 0507, 0771, 0967, 0983, 0987, 1145, 1148, 1150, 1228, 2361, 2854 und 2969 von https://bigsoundbank.com (Joseph Sardin), gekürzt und gemischt | CC0 1.0 |
| Darin: Martinshorn und Brandrauschen | Berechnet in `tools/geraeusche-erzeugen.py` | eigenes Werk |
| Darin: Hilferufe | Erzeugt mit Piper, Stimmen `kerstin` und `thorsten_emotional` | CC0 (laut Model Card) |
| Atemgeräusch, Töne, Alarm | Im Browser erzeugt (`src/radio/audio.ts`) | eigenes Werk |
| Schrift Lato | `@fontsource/lato` | SIL Open Font License 1.1 |
| React, Zustand, fflate | npm | MIT |

## Mitschrift

Diese Teile liegen nicht im Repository. `start-mit-transkription.bat` lädt sie beim ersten Start auf den PC.

| Was | Herkunft | Lizenz |
|---|---|---|
| sherpa-onnx 2.0.4 mit ONNX Runtime | nuget.org, https://github.com/k2-fsa/sherpa-onnx | Apache-2.0, ONNX Runtime MIT |
| Sprachmodell Parakeet Ultra (moondream/parakeet-ultra, auf Grundlage von nvidia/parakeet-tdt-0.6b-v3), nach ONNX umgewandelt | https://huggingface.co/csukuangfj/sherpa-onnx-nemo-parakeet-tdt-0.6b-ultra-int8 | CC BY 4.0 |

Piper wird nur zum Erzeugen der Clips verwendet und nicht ausgeliefert. Die Stimme `karlsson` wurde nicht verwendet, weil ihre Model Card keine eindeutige Lizenz nennt.

ATrSim2 (https://github.com/KeKo-Service/atrsim2, MIT) diente als Vorlage für den Aufbau. Es wurde kein Quelltext übernommen.

Keine Mitschnitte von echtem Funk. Alle Namen sind erfunden.

## Unfallberichte

Die Szenarien 16 bis 19 beruhen auf Berichten, die Atemschutzunfaelle.eu veröffentlicht. Die Texte sind eigene Zusammenfassungen, ohne Namen und ohne Bilder. Die Seite verlangt für den Unterricht die Angabe der Quelle, sie steht in der Auswertung:

- Köln 2016: Abschlussbericht der Ständigen Unfallkommission der Feuerwehr Köln
- Salzgitter 2014: Bericht der Feuerwehr Salzgitter
- Köln 1996: Abschlussbericht der Unfallkommission der Feuerwehr Köln
- Tübingen 2005: Bericht der Unfallkommission Tübingen
