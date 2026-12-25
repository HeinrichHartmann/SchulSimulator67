# Verfolgung und Verstecken

Status: Konzept, noch nicht gebaut. Entstanden aus den Ideen der Kinder (`docs/ideas-kinder.md`). Die Regeln sind bewusst einfach und werden später verfeinert.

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
