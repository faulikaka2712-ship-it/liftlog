# LiftLog – Training & Progress

Eine kostenlose, mobiloptimierte Fitness-Web-App (PWA) für iPhone und Windows-PC. Keine externen Datenbanken, kein Login und keine kostenpflichtigen APIs in dieser ersten Version.

## Enthaltene Funktionen

- Live-Workout-Tracking mit Übungen, Sätzen, Gewicht, Wiederholungen, Erledigt-Status und Satzpausen-Timer
- Trainingspläne erstellen, bearbeiten und starten
- Übungskatalog mit eigenen Übungen
- Workout-Verlauf, Trainingsvolumen, Bestwerte und Übungsprogression
- Körpergewicht manuell erfassen und Beurer-CSV importieren (UTF-8/UTF-16, BOM, deutsche Dezimalzahlen und Kopfzeilen nach Titelzeilen werden unterstützt)
- Ernährungstage mit Kalorien, Protein, Kohlenhydraten und Fett manuell erfassen oder CSV importieren (z. B. MyFitnessPal-Export)
- Sammelimport mehrerer Workout-CSV-Dateien in einem Dateiauswahl-Schritt; manuelles Nachtragen älterer Everfit-Einheiten
- JSON-Backup und CSV-Export
- Responsive Darstellung und Offline-Modus nach erstem Laden über HTTPS/localhost

## Start auf Windows

1. ZIP entpacken.
2. Für einen schnellen Test `index.html` doppelklicken.
3. Für PWA-/Offline-Funktionen im Ordner ein Terminal öffnen und `python -m http.server 8000` starten.
4. Im Browser `http://localhost:8000` öffnen.

## Auf dem iPhone installieren

Die App muss über eine HTTPS-Adresse erreichbar sein, damit Safari sie als PWA installieren und den Offline-Modus nutzen kann. Kostenlose Möglichkeit: den Ordner als statische Website auf GitHub Pages veröffentlichen (öffentliches Repository im Free-Tarif). Danach die HTTPS-Seite in Safari öffnen → Teilen → „Zum Home-Bildschirm“. GitHub Pages veröffentlicht die Website öffentlich; veröffentliche dort nur die App-Dateien, niemals persönliche Daten oder Backups.

## MyFitnessPal mit Apple Health verbinden

In MyFitnessPal auf dem iPhone: Einstellungen → Teilen & Privatsphäre → HealthKit-Freigabe aktivieren und die gewünschten Kategorien freigeben. Danach kannst du in Apple Health „Alle Gesundheitsdaten exportieren“, das ZIP entpacken und `export.xml` in LiftLog importieren. Beachte: MyFitnessPal überträgt laut eigener Hilfe nur Daten, die nach dem Verbinden neu protokolliert werden; ältere Einträge werden nicht rückwirkend nach Apple Health übertragen.

## Datenübernahme

- **Beurer:** In HealthManager Pro die Messwerte als CSV exportieren. In LiftLog unter Einstellungen → Beurer – Gewicht → CSV wählen. Alternativ kann `export.xml` aus dem Apple-Health-Export importiert werden, sofern HealthManager Pro die Waagenwerte nach Apple Health schreibt.
- **MyFitnessPal:** Ernährung bleibt in MyFitnessPal. Importiere eine passende CSV mit Datum und Kalorien/Makros oder `export.xml` aus Apple Health, sofern MyFitnessPal seine Nährwerte dorthin schreibt. Für Apple Health: ZIP exportieren, entpacken und die Datei `export.xml` in LiftLog auswählen. Der Import summiert Kalorien, Protein, Kohlenhydrate und Fett je Tag.
- **Everfit:** Unter Einstellungen kannst du mehrere Workout-CSV-Dateien gleichzeitig auswählen (Strg/Shift im Dateifenster). LiftLog importiert sie nacheinander. Everfit dokumentiert für Client-Workouts den Export einzelner Workouts als PDF; einen offiziellen CSV-Massenexport für deinen Tarif konnte ich nicht verifizieren. PDF-Import ist in dieser Version noch nicht enthalten. Dafür bitte ein anonymisiertes Beispiel-PDF bereitstellen, damit die Textstruktur zuverlässig unterstützt werden kann. Einzelne Sätze sollten in CSV jeweils als eigene Zeile mit Datum, Workout, Exercise, Weight und Reps stehen.

## Wichtige Einschränkung: Synchronisierung

Diese erste Version speichert Daten lokal im Browser bzw. auf dem jeweiligen Gerät. iPhone und Windows-PC teilen daher noch keinen gemeinsamen Datenbestand. Nutze bis zur Einrichtung eines Cloud-Backends Einstellungen → Komplettes Backup herunterladen und importiere diese JSON-Datei auf dem anderen Gerät. Echte automatische Gerätesynchronisierung benötigt ein Cloud-Backend und ein Benutzerkonto; das ist absichtlich noch nicht aktiviert.

## Datenschutz & Sicherheit

Die App sendet deine Daten nicht an einen Server. Es gibt keine Analytics oder Werbetracker. Die Daten bleiben im Browser-Speicher des jeweiligen Geräts. Lösche Browserdaten nicht, bevor du ein Backup erstellt hast.

## CSV-Vorlagen

Der Beurer-Import sucht in den ersten 20 Zeilen nach einer passenden Kopfzeile und unterstützt unter anderem „Gewicht“, „Gewicht (kg)“, „Körpergewicht“ und „Body Weight“. Im Unterordner `templates` liegen einfache Vorlagen für Gewichte, Tagesernährung und Workout-Satzdaten. Bei Workout-Importen am besten eine Zeile pro Satz verwenden: `date;workout;exercise;weight;reps`.

## Dateien

- `index.html` – App-Struktur
- `styles.css` – responsives Design
- `app.js` – Tracking, Statistiken, Importe und Datenspeicherung
- `manifest.json`, `sw.js`, `icon.svg` – PWA-Metadaten, Offline-Cache und Icon
