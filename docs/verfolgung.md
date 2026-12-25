# Verfolgung und Verstecken

Status: **Phase 1 und 2 sind als Prototyp spielbar** (Frau Zahl jagt durch alle Räume). Verstecken und Verkleiden sind noch Konzept. Entstanden aus den Ideen der Kinder (`docs/ideas-kinder.md`). Die Regeln sind bewusst einfach und werden später verfeinert.

## Stand Phase 1 und 2
- **Auslöser:** nur die Tür vom Klassenzimmer Mathe, wenn man nicht gefragt hat. Geht man zurück in die Klasse, endet die Jagd friedlich.
- **Raumwechsel:** Frau Zahl kommt durch dieselbe Tür oder Treppe nach, je nach Abstand früher oder später. Ist man schon einen Raum weiter, bevor sie ankommt, verliert sie die Spur, sucht kurz und gibt auf. Läuft man in ihren Raum zurück, geht die Jagd weiter. Umdrehen durch dieselbe Tür hängt sie nicht ab, auch nicht durch die andere Hälfte einer Doppeltür.
- **Zuflucht:** Im fertigen Eispalast ist man sofort sicher (`zuflucht`: Liste aus Karte und Text). Sie kommt nicht hinterher und wartet auch nicht draußen.
- **Werte und Texte** stehen in `public/story/verfolgung.json` (nach dem Ändern die Seite neu laden):
  - `startMs`: Zeit in der Halle, bis Frau Zahl erscheint (dazu kommt etwa 0,25 s für die Blende an der Tür).
  - `schrittMs`: ihre Zeit pro Feld. Kleiner ist schneller; der Spieler braucht 150.
  - `ankunftMinMs`, `ankunftMaxMs`: Grenzen für die Zeit, bis sie durch die nächste Tür kommt (dazwischen: Abstand in Feldern mal `schrittMs`).
  - `aufgebenMs`: so lange sucht sie, wenn man sie abgehängt hat.
  - `schutzMs`: so lange nach dem Erscheinen kann sie niemanden fangen.
  - `rufMs`, `entwischtMs`: wie lange der Ruf und "Entwischt!" zu sehen sind.
- **Erlaubnis:** Der Missions-Flag `erlaubnis` bleibt für immer gesetzt. Rausgehen darf man mit dem eigenen Flag `darf_raus`: Frau Zahl setzt ihn beim Fragen, und jeder Gang durch die Tür verbraucht ihn (`ausloeser.verbraucht`). Nach jeder Rückkehr muss man also neu fragen, sonst beginnt die Jagd wieder. Frau Zahl sagt das beim Erlauben und ruft es bei der Rückkehr (`erinnerung`).
- **Mission 1:** Wer ohne Erlaubnis entwischt, bekommt `rausgeschlichen`. Der erste Schritt gilt mit `erlaubnis` oder `rausgeschlichen` als geschafft.

## Idee
Wer etwas Verbotenes tut, wird verfolgt. Beispiele: den Klassenraum ohne Abmeldung verlassen (Lehrerin verfolgt), Jungs oder Mädchen auf dem Schulhof ärgern (Kinder verfolgen). Später kann die Polizei dieselbe Mechanik nutzen. Die Jagd ist spannend und lustig, aber nie gruselig, und es gibt keine harte Strafe.

## Anzeige
Wie bei GTA zeigt das Spiel immer, ob man verfolgt wird: ein Hinweis ("Frau Zahl verfolgt dich!") und eine Anzeige, die beim Entkommen sinkt. Wer verfolgt, ist klar zu sehen.

## Verfolger
- Es gibt einen oder mehrere Verfolger (zum Beispiel drei Jungs).
- Sie laufen **direkt auf den Spieler zu** (Luftlinie) und weichen bei Hindernissen nur einfach aus.
- Sie sind **bewusst dumm**: Man kann sie verwirren und mit ihnen spielen, etwa um ein Hindernis herumlaufen.
- Sie sind etwas langsamer als der Spieler oder gleich schnell. Das wird beim Spielen abgestimmt.
- Verfolger und Auslöser sind Daten in der Story, nicht Code.

## Raumwechsel
- Verlässt der Spieler den Raum, **kommen die Verfolger nach einer festen Zeit durch dieselbe Tür**. Die Zeit hängt vom Abstand zur Tür ab: Je dichter sie dran waren, desto kürzer. Der alte Raum wird nicht weiter simuliert.
- Geht der Spieler **sofort in einen weiteren Raum**, bevor sie ankommen, bleiben sie im Raum davor stehen, warten ein paar Sekunden und **geben auf**. Zwei Räume Vorsprung bedeuten frei.
- Kommen sie durch die Tür, muss man wieder entkommen.

## Entkommen
1. **Weglaufen** wie oben beschrieben.
2. **Verstecken:** Das ist eine Aktivität, die man mit einer Taste auslöst. Versteckmöglichkeiten sind markierte Objekte in den Karten (Zimmerpflanze, Schrank und ähnliches). Etwa 30 Sekunden warten, dann ist die Verfolgung beendet. Im Versteck sieht man die Verfolger noch, aber sie finden einen nicht.
3. **Verkleiden:** Ein Item, das den Spieler für etwa 20 Sekunden in einen Gegenstand verwandelt, zum Beispiel eine Zimmerpflanze. Die Lehrerin wundert sich ("Warum steht hier eine Zimmerpflanze?"), geht weiter und gibt dann auf. Das ist ein eigener lustiger Moment.

## Erwischt werden
- Die Verfolger fangen den Spieler. Es kommt **ein Lehrer** dazu, trennt alles, hält eine lange Ansprache, die man **durchklickt**. Danach wird der Bildschirm schwarz, und man ist **wieder im Klassenzimmer**.
- Das gilt auch, wenn Schüler einen fangen: Immer bringt am Ende ein Lehrer den Spieler zurück in die Klasse. Das ist die "verlorene" Sequenz.
- Der Verlust ist also nur Zeit und Weg. Sterne abziehen ist nicht gewollt (offen, ob als Nachteil nötig).
- Ob der Lehrer zu sehen ist, wie er den Spieler abholt, oder die Szene nur ein Textdialog mit Schwarzblende ist: Textdialog mit Schwarzblende als einfachste Lösung.

## Sterne und Verkleidungen
- Die Belohnung der Minispiele (`docs/minispiele.md`) sind **Sterne**, nicht Geld.
- Sterne kann man gegen Verkleidungen eintauschen, zum Beispiel bei einem magischen Lehrer in einem "Hexenbüro", der Zauberkräfte verkauft. Ein Gutschein macht einen für etwa 20 Sekunden zur Zimmerpflanze.
- So hängen Minispiele und Verfolgung zusammen: spielen, Sterne sammeln, verkleiden, Unfug machen.

## Technische Hinweise
- Die Weltszene startet bei jedem Raumwechsel neu. Der Zustand der Verfolgung (wer verfolgt, Ankunftszeit, Aufgeben) muss deshalb außerhalb der Szene liegen, wie der Story-Zustand in `src/story.ts`.
- Für das Ausweichen reicht eine einfache Regel (auf den Spieler zu, bei Hindernis seitlich), keine echte Wegsuche.
- Die Touch-Steuerung muss zum Fliehen schnell und genau reagieren.

## Offene Fragen
- Wer verfolgt zuerst: Lehrerin (Klassenraum ohne Abmeldung) oder Kinder auf dem Schulhof?
- Wie viele Sekunden brauchen die Verfolger für die Tür, und wie lange warten sie, bevor sie aufgeben?
- Wann sieht der Verfolger den Spieler (Sichtweite), wenn man sich versteckt?
- Was ist der Zweck des Spielers im Hexenbüro: Kaufen nur, oder auch Aufgaben?

## Reihenfolge (Vorschlag)
1. Ein Verfolger in einem Raum: Anzeige, direkt auf den Spieler zu, erwischt, Schwarzblende zurück ins Klassenzimmer.
2. Raumwechsel mit Ankunftszeit und Aufgeben.
3. Verstecken an markierten Objekten.
4. Sterne, Hexenbüro und Verkleidung.
