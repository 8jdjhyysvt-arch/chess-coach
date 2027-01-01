# Schachtrainer

Ein persönlicher Schachtrainer aus deinen eigenen Chess.com-Partien. GitHub holt neue Partien automatisch, Stockfish prüft sie, und aus deinen Patzern werden kurze Übungen.

Auf Grundlage von [jakeb3ckman/chess-coach](https://github.com/jakeb3ckman/chess-coach), Lizenz GPL-3.0 (siehe [LICENSE](LICENSE)).
Geändert am 1.1.2027: deutsche und vereinfachte Oberfläche, Auswahl und Tipps für Spieler unter 800, Lichess optional, seltenere Abfragen, keine KI-Texte.

## Einrichten

1. **Settings > Pages**: als Quelle "GitHub Actions" wählen.
2. **Actions**: Workflows aktivieren. Ist `pipeline` danach noch ausgeschaltet, dort auf "Enable workflow" klicken.
3. `pipeline` öffnen und auf **Run workflow** klicken. "Quick run" bleibt aus.

Danach liegt der Trainer unter `https://DEIN-NAME.github.io/NAME-DES-REPOSITORYS/`. Der erste Lauf kann bei vielen Partien Stunden dauern.

## Anpassen

Alles steht in `config/settings.toml`:

| Einstellung | Wirkung |
|---|---|
| `chesscom` | dein Benutzername |
| `lichess` | leer lassen, wenn du dort nicht spielst |
| `min_label` | `"blunder"`: nur klare Patzer. `"mistake"`: auch kleinere Fehler |
| `training_start` | ab wann dein Fortschritt verglichen wird |

Die Schwierigkeitsstufen und Tipps stehen in `coach/niveau.py`, die Zahl der Aufgaben pro Runde in `app/src/session.ts` (`SET_SIZE`).
