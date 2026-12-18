# LiftLog – Training & Progress (Version 1.2)

Kostenlose, mobiloptimierte Fitness-Web-App (PWA) für iPhone und Windows-PC. Daten bleiben lokal im Browser; es gibt keine kostenpflichtigen APIs.

## Neue Importfunktionen in 1.2

- **Beurer HealthManager Pro CSV:** erweiterte Erkennung deutscher/englischer Spalten, Gewichtseinheiten, Datumsfelder, UTF-8/UTF-16 und unterschiedliche Trennzeichen. Wenn das Format nicht automatisch erkannt wird, öffnet sich eine Spaltenzuordnung, in der Gewicht, Datum und optionale Einheit ausgewählt werden können.
- **MyGymTrack JSON:** Import von JSON-Backups/Workout-Exporten. Der Import sucht in verschachtelten JSON-Strukturen nach Trainingseinheiten, Übungen und Sätzen, liest gebräuchliche Feldnamen für Datum, Gewicht und Wiederholungen, konvertiert lb nach kg und überspringt identische Duplikate.
- **MyFitnessPal:** Ernährung bleibt separat über CSV oder Apple-Health-XML importierbar.

## Update über GitHub Pages

1. Zuerst LiftLog in deinem Browser öffnen und unter Einstellungen → Komplettes Backup herunterladen.
2. GitHub-Repository öffnen → Add file → Upload files.
3. Die aktualisierten Dateien `index.html`, `app.js`, `styles.css`, `manifest.json`, `sw.js`, `icon.svg`, `icon-192.png`, `icon-512.png` sowie `templates/` direkt im Repository-Hauptverzeichnis hochladen und vorhandene Dateien ersetzen.
4. Commit changes drücken. GitHub Pages aktualisiert die Website.
5. PC: `Strg + F5`. iPhone: LiftLog schließen, Safari-Seite neu laden und die Home-Bildschirm-App erneut öffnen. Wenn noch die alte Version sichtbar ist, die PWA einmal online öffnen und neu laden, damit der Service Worker Version 1.2 lädt.
6. Unter Einstellungen das zuvor heruntergeladene Backup bei Bedarf wiederherstellen. Das Backup nur in LiftLog importieren, nicht auf GitHub hochladen.

## Beurer-Export

In HealthManager Pro Messwerte/Chronik öffnen → alle Messungen anzeigen → Menü (drei Punkte) → Export → Zeitraum wählen → ausschließlich „Gewicht“ auswählen → CSV → über Teilen in Dateien sichern. In LiftLog Einstellungen → Beurer – Gewicht → CSV wählen. Falls die automatische Erkennung scheitert, im Zuordnungsfenster Kopfzeile, Gewichtsspalte und Datumsspalte auswählen.

## MyGymTrack-Export

In MyGymTrack in Einstellungen/Profil nach Export, Backup oder Daten exportieren suchen und den vollständigen Trainingsverlauf als JSON in „Dateien“ sichern. In LiftLog Einstellungen → MyGymTrack – Workouts → JSON wählen. Wähle den vollständigen Workout-Verlauf/Backup, nicht nur Trainingspläne. Die genaue Menübezeichnung kann sich je nach App-Version unterscheiden.

## Hinweise

- Die öffentliche MyGymTrack-App-Beschreibung bestätigt das Tracking von Übungen, Sätzen, Wiederholungen und Gewichten, veröffentlicht aber keine JSON-Spezifikation. Der Parser ist deshalb tolerant; wenn ein bestimmtes Exportformat nicht erkannt wird, benötige ich eine anonymisierte Beispieldatei, um die Feldnamen exakt abzubilden.
- Beurer dokumentiert CSV-Export mit wählbarem Zeitraum und Kategorien. Der CSV-Export ist also der richtige Weg; das tatsächliche Format kann je nach App-Version/Exportoption variieren.
- Vor jedem Import ein Backup machen. Der Import ergänzt Daten und ersetzt nicht das vorhandene Archiv.
- Automatische Synchronisierung zwischen PC und iPhone ist in dieser lokalen Version noch nicht aktiviert.


## Version 1.3
- Update-Hinweise für Service Worker und Cache: neue Assets werden bevorzugt frisch vom Server geladen.
- Beurer-CSV-Import: verbesserte Kopfzeilen-/Spalten-Erkennung, explizite Spaltenzuordnung, Datums-/Dezimal-Erkennung und aussagekräftige Fehlerdiagnose.
- Vor Updates bitte ein JSON-Backup exportieren.


## Version 1.4 – Beurer CSV fix (18.12.2026)

- Fixed recognition of the actual Beurer HealthManager Pro table header.
- Ignores the standalone section label `Gewicht`; it is not the column header.
- Recognizes the literal `kg` column as body weight and `Datum` as measurement date.
- The supplied Beurer export format is semicolon-separated UTF-8 and contains a preamble before the `Gewicht` table.
- Import test against the supplied file: all 68 dated weight rows from 07.10.2026 through 16.12.2026 are recognized.


## Version 1.4 – Beurer CSV fix (18.12.2026)

- Fixed recognition of the actual Beurer HealthManager Pro table header.
- Ignores the standalone section label `Gewicht`; it is not the column header.
- Recognizes the literal `kg` column as body weight and `Datum` as measurement date.
- Preserves the `Uhrzeit` field so multiple measurements on one day are not silently merged.
- The supplied Beurer export format is semicolon-separated UTF-8 and contains a preamble before the `Gewicht` table.
- Automated import test against the supplied file: all 68 dated weight rows and timestamps are recognized; one date contains two separate measurements.


## Version 1.5 – GymTrack-Backup-CSV

- Added importer for the GymTrack CSV backup format with columns such as `name`, `targetSets`, `targetReps`, `targetWeight`, `muscleGroup`, and `groups/...`.
- Imports exercise definitions and creates separate `GymTrack · Push`, `Pull`, `Legs`, `Core`, `Upper`, and `Lower` plans from group assignments when present.
- Preserves existing LiftLog workouts, weights, nutrition, and plans; existing exercise names are matched rather than duplicated.
- Imported target set/repetition presets are used when starting a workout from the imported plan.
- This CSV export does not contain completed workout history, dates, performed set results, or actual training weights; those cannot be reconstructed from the file.
