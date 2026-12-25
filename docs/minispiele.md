# Minispiele

Status: Schwimmen ist als erste Version gebaut (`src/SwimScene.ts`, Daten in `public/minigames/schwimmen.json`, Pfad-Check mit `node scripts/check-mazes.mjs`), Malen ist noch Konzept. Entstanden aus den Ideen der Kinder (`docs/ideas-kinder.md`).

## Idee
Jeder Ort in der Schule hat eine eigene Tätigkeit als Minispiel: Schwimmbad, Kunstraum, Mathe, Sportplatz, Schulgarten und so weiter. Man kann sie jederzeit spielen, auch ohne Mission, und Missionen können sie als Schritt benutzen ("Hol 5 Ringe"). Das passt zu den Free-Play-Aktivitäten im Grundkonzept (`docs/concept.md`) und zum endlosen Spiel.

## Gemeinsames Gerüst (Vorschlag)
- Ein Minispiel ist eine **eigene Phaser-Szene**. Die Weltszene pausiert, die Szene öffnet sich als Fenster mit Rahmen, die Welt bleibt abgedunkelt dahinter sichtbar, damit man sieht, wo man ist.
- Start mit Parametern (Variante, Schwierigkeit), Ende mit einem **Ergebnis**: `abgebrochen` oder `fertig` plus **Punkte 0 bis 3**.
- Die Story ruft Minispiele als Effekt auf, etwa `play: "schwimmen"`, und wertet das Ergebnis über Flags, Items oder Geld aus (Mechanik wie in `docs/prototype-notes.md`, Story-Format).
- Abbrechen und Wiederholen geht immer. Es gibt keine Strafen.
- Bedienung mit einem Knopf, Pfeiltasten und Touch (virtuelles D-Pad), muss auf dem Handy gehen.
- Level-Daten wo möglich als Daten, nicht als Code (zum Beispiel ASCII-Karten wie bei den Räumen).

## Minispiel 1: Schwimmen (Schwimmbad)
- Ein tiefes Becken als Labyrinth, Sicht von oben. Man muss in einem Atemzug drei Schwimmringe heraufholen.
- **Atemzug: höchstens 10 Sekunden** (50 aus der Rohidee wären zu lang). Anzeige als Luftbalken. Ist die Luft alle, taucht man auf und versucht es nochmal.
- **Fische** schwimmen feste Bahnen und behindern (bremsen oder schubsen), beenden das Spiel aber nicht.
- Mehrere Becken mit steigender Schwierigkeit, von Hand als Karten geschrieben.
- Ergebnis: Zahl der geholten Ringe, 0 bis 3.
- Offen: Wie viel Spielraum hat der Spieler an Ecken (Steuerung muss auf dem Handy verzeihen)? Reichen 10 Sekunden für ein Labyrinth, oder ist die Luft pro Becken verschieden?

## Minispiel 2: Malen (Kunstraum)
- Ein Raster aus Feldern, eine Palette mit wenigen Farben. Man tippt oder klickt Felder an und färbt sie.
- Am Rand stehen **drei Aufgaben als Symbole**, jede mit fester Farbe und Form, zum Beispiel gelbe Sonne, rotes Haus, grüner Baum.
- Das Spiel **erkennt die Formen** im Raster und hakt jede erfüllte Aufgabe ab. Sind alle drei abgehakt, ist das Spiel gewonnen.
- Erkennung (Idee, großzügig einstellen):
  - Haus: gefülltes Rechteck in der Hausfarbe, Mindestgröße.
  - Sonne: ungefähr quadratischer, runder Klecks in Gelb, kein volles Rechteck, Mindestgröße.
  - Baum: grüner Klecks, vielleicht mit braunem Stamm darunter.
- Ergebnis: Zahl der erfüllten Aufgaben, 0 bis 3. Daraus kann später Geld werden (Haus malen gibt je nach Gelingen mehr Geld).
- Später: freies Malen ohne Aufgaben, Bilder speichern und aufhängen.
- Offen: Wie streng die Formerkennung sein soll. Zu streng frustriert, zu lasch macht das Spiel beliebig.

## Weitere Kandidaten
- **Mathe** (Klassenzimmer): endlose Rechenaufgaben, Schwierigkeit passt sich an.
- **Fußball** (Sportplatz) und **Fangen** (Schulhof).
- **Gärtnern** (Schulgarten): graben, pflanzen, gießen, ernten.
- **Verstecken** (Flur, Klassenzimmer): sich in Dinge verwandeln, damit die Lehrerin einen nicht findet. Das ist eher eine Welt-Mechanik als ein Minispiel, siehe `docs/ideas-kinder.md`.

## Reihenfolge (Vorschlag)
1. Gemeinsames Gerüst plus Schwimmen als erste Probe, ob die Schnittstelle trägt.
2. Malen.
3. Weitere Minispiele erst, wenn die ersten zwei laufen.

## Stand Schwimmen (erste Version)
- Start: im Schwimmbad (Eingangshalle, linke Tür) am Rand des großen Beckens die Aktionstaste drücken ("Springen"). Die Karte hat zusätzlich Duschen und ein Planschbecken.
- 15 Sekunden Luft, drei Ringe, vier handgeschriebene Becken (zufällig, nie zweimal dasselbe hintereinander). Die Fische starten zufällig auf freien Bahnen (mindestens 5 Felder lang).
- Ergebnis: ein Stern pro Ring, Anzeige als immer sichtbarer Zähler oben rechts (Währung), nicht im Rucksack.
- Bewusst offen: Sterne bei Wiederholung (bisher unbegrenzt, Preise später hoch ansetzen), zufällig erzeugte Becken.
