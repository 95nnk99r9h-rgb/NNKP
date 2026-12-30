# Verbesserungen im Planlaufmanagement – Backlog

Geführt vom Chef der Verbesserungsrunden (`.claude/skills/verbesserungsrunde/SKILL.md`).
Wer die Runden anhalten will, legt eine leere Datei `docs/verbesserung/PAUSE` an.

## Fragen an den Auftraggeber

1. **Ausgeschiedene Person im nächsten Durchlauf.** „Person ersetzen“ mit „Anstehende Schritte bei …
   lassen“: Kommt ein solcher Schritt nach einem „Nein“ noch einmal, liegt er wieder bei der bisherigen
   Person. Soll der neue Durchlauf an die neue Person gehen? *Empfehlung: ja, aber nur für Schritte aus
   diesem Haken; eine im Planlauf bewusst gewählte Person bleibt.*
2. **Umbenannte Funktion in neuen Planläufen** (P-16 in `docs/OPTIMIERUNG.md`). Soll ein neuer Planlauf
   eine im Projekt umbenannte Funktion von selbst wiederfinden? *Empfehlung: ja, das Projekt merkt sich
   die frühere Bezeichnung; die übergreifenden Workflows bleiben unverändert. Das ersetzt dann
   die Erkennung über das Änderungsprotokoll (`vorlageMitProjektnamen`).*
3. **Personen aus anderen Projekten** bei „Person hinzufügen“ wählen? *Empfehlung: ja, als Kopie der
   Kontaktdaten ohne Funktionen und ohne SharePoint-Links.*
4. **Eine Person für alle offenen Schritte einer Funktion** in einem Planlauf oder in mehreren gewählten
   Plänen eintragen? *Empfehlung: ja, als Sammelaktion; vorher Frage 1 entscheiden.*
5. **Nicht ausgenutzte Verlängerung im Terminnachweis.** Ein Soll von Hand verlängert um 10 Arbeitstage,
   der Schritt ist nach 2 davon fertig: Heute stehen bei der Seite 10 Arbeitstage und daneben 8 als Zeitgewinn.
   Soll nach dem Erledigen nur zählen, was genutzt wurde – auch bei einer geänderten Frist?
   *Empfehlung: ja; solange der Schritt offen ist, wie heute.*
6. **Verschiebung durch einen neuen Index.** Der neue Lauf beginnt „im Plan“; dass das geplante Ende
   gegenüber dem Vorindex später liegt, nennt keine Stelle. Dasselbe bei „Workflow ändern …“, wenn sich die
   Fristen oder die freien Tage geändert haben. Soll der neue Planlauf es nennen? *Empfehlung: ja, als reine Angabe ohne Zurechnung.*
7. **Eingefügte und künftige Schritte.** Einen irrtümlich eingefügten Schritt entfernen, künftige vorab
   überspringen? *Empfehlung: nur das Entfernen eines eingefügten, noch nicht begonnenen Schritts.*
8. **Plan kam vor dem Tag, an dem er angelegt wurde.** Der erste Schritt bekommt das frühere Ist, die Frist
   des nächsten zählt trotzdem erst ab dem Anlegetag. README und Unterzeile sagen „ab dem Ist des vorherigen
   Schritts“, Rechnung und „Schritt anpassen“ „der Eingang als Abschluss“. *Empfehlung: Am ersten Schritt im ersten
   Durchlauf gilt ein früheres Ist als Eingang; sonst bleibt der Eingang die Untergrenze. Laufende
   Planläufe ändern sich nicht.*
9. **„– Einzelplan –“ mit Stand.** Verlässt ein mitlaufender Plan so sein Verzeichnis, soll er dessen Stand
   übernehmen wie beim Herauslösen, statt ohne Planlauf dazustehen? *Empfehlung: ja.*
10. **E-Mail doch nicht gesendet.** Geht Outlook nicht auf, bleibt „E-Mail vorbereitet am …“ stehen und zählt
    im Terminnachweis. Soll sich der Vermerk als „nicht gesendet“ kennzeichnen lassen? *Empfehlung: ja,
    kennzeichnen statt löschen, weil er ein Nachweis ist.*
11. **„Text kopieren“ immer anbieten** – bisher auf Wunsch nur bei zu langen E-Mails. *Empfehlung: ja, als
    Ausweg, wenn kein Mailprogramm aufgeht.*
12. **Fristenliste weitergeben:** die gefilterte Liste „Fristen & Erinnerungen“ als PDF oder Excel ausgeben?
    *Empfehlung: ja, als PDF, gegliedert wie in der Ansicht.*
13. **Angekündigte Pläne im Projekt.** Ein Eingang, der in den nächsten Tagen fällig ist, zählt in der
    Übersicht als „Demnächst fällig“, im Projekt als „Angekündigt“. Auch dort als „Demnächst fällig“ zählen?
    *Empfehlung: Zählung lassen, an der Kachel des Projekts „dazu … angekündigt“ nennen.*
14. **Eingang Soll nach dem Eingang geändert.** Ist der erste Schritt erledigt und ändert jemand danach das
    Eingang Soll des Eintrags (auch über den Import), wandert Verzug vom Planer zum Auftraggeber – im Beispiel
    Planer 11 → 10, Auftraggeber 0 → 5, dazu 4 Tage Zeitgewinn –, auch bei abgeschlossenen Planläufen. Die
    Sammelaktion „Eingang Soll …“ lehnt genau das ab. Soll der erledigte Eingang an dem Termin gemessen bleiben,
    der beim Erledigen galt? *Empfehlung: ja; „Eingang Soll gegenüber dem Basisplan verschoben“ zählt dann nur
    für Änderungen vor dem Eingang. Zusammen mit Frage 5 entscheiden.*
15. **Gesamtdauer im Pflichtenheft.** Die Anlage „Planläufe“ nennt eine Gesamtdauer von 41 Arbeitstagen; darin
    stecken 10 bis zum Eingang der Pläne, während der Text daneben sagt, Planungszeiten seien nicht
    berücksichtigt. *Empfehlung: Zahl lassen und „davon 10 Arbeitstage bis zum Eingang der Pläne“ dazuschreiben.*
16. **E-Mail an neuen Schritten im Workflow-Editor.** „Schritt einfügen“ im Planlauf belegt eine E-Mail an die
    nächsten Zuständigen vor, der Workflow-Editor nicht („ohne Regel keine E-Mail“). Soll er es auch tun?
    *Empfehlung: ja, nur an neu eingefügten Schritten.*
17. **Index in der Codierung.** Im Pflichtenheft ist der Index die letzte Stelle der Plancodierung („…_0001_a“). Kommt ein Plan mit neuem Index,
    legt KaPlan ihn deshalb als zweiten Plan mit eigenem Planlauf an. Soll KaPlan die Indexstelle beim Wiedererkennen weglassen und stattdessen
    „neuer Index“ vorschlagen? *Empfehlung: ja, sichtbar in der Vorschau und nur, wenn die letzte Stelle laut Schema der Index ist; vorhandene Einträge bleiben.*
18. **Freie Tage im Pflichtenheft.** Betriebsruhe und Feiertage verlängern die Fristen, im Pflichtenheft stehen sie nicht. Soll man sie dort nennen
    können? *Empfehlung: ja, als Platzhalter „Freie Tage“ zum Einfügen; eine spätere Änderung steht dann von selbst im Änderungsindex.*
19. **Firma des Planlaufmanagements.** Deckblatt und Ansprechpartner nennen bei der eigenen Person keine Firma. Soll dort immer
    „Mailänder Consult GmbH“ stehen, oder soll die Firma unter „Angemeldet als“ einzutragen sein? *Empfehlung: fest „Mailänder Consult GmbH“ – die Texte
    der Vorlage nennen die Firma auch fest. Bereits ausgegebene Pflichtenhefte melden die Zeile dann einmal als geändert.*
20. **Wortlaut der Vorlage „Personenbahnhöfe“.** Sie spricht von mehreren Projekten („dieser Projekte“), nennt für STE „Ausgabe Nr. 1“, während der Katalog nur
    „-“ und a, b, c kennt, und beschreibt Anhänge („_BVB1/_PSV/_BVB2“), die nur zu „VVBau mit Prüfstatik“ passen. Wie soll es richtig heißen?
    *Empfehlung: Einzahl; im Katalog „1, 2, 3 (STE)“ ergänzen; Anhänge je Workflow nennen. Den Text bitte bestätigen, er gilt nur für neue Pflichtenhefte.*
21. **Beispielfirmen im Katalog.** Jedes neue Pflichtenheft führt unter „Planersteller“ sechs Firmen aus dem Muster, auch wenn sie nicht beteiligt sind.
    Soll die Liste leer beginnen? *Empfehlung: ja, nur mit der Zeile „weitere Firmen nach Abstimmung mit PLM“; vorhandene Pflichtenhefte bleiben.*
22. **Prüfbericht ohne geprüften Punkt.** Sind alle Prüfpunkte „übersprungen“, heißt der Bericht „Formal in Ordnung“. Soll dort „nicht geprüft“ stehen?
    *Empfehlung: ja; bis dahin nur ein Hinweis im Dialog.*
23. **Vorwahl im Abgleich.** Soll ein geänderter Planlauf vorgewählt sein, wenn die Sicherung neuer ist und im Bestand nichts verloren ginge?
    *Empfehlung: ja, aber erst, wenn sich die Rückfrage aus Runde 17 bewährt hat.*
24. **Von Hand zugewiesene Schritte beim Ersetzen einer Person.** „Person ersetzen“ nennt jetzt offene Schritte, die der ausscheidenden Person von
    Hand zugewiesen sind, und bietet an, sie mit zu übergeben. Soll das Kästchen vorgewählt sein? *Empfehlung: ja, denn wer ausscheidet, erledigt sie
    nicht mehr; wer das Kästchen übersieht, kann sie später nicht mehr gesammelt übergeben. Bis zur Antwort ist es nicht vorgewählt.*
25. **Hinweis zwischen den Bereichen.** Wer in der Projektsteuerung eine Person löscht oder ihr eine andere Funktion gibt, nimmt sie auch den
    Planläufen, ohne dass der Dialog es sagt. Dürfen wir dort einen Satz ergänzen? *Empfehlung: ja, nur den Satz („Auch im Planlaufmanagement entfällt
    sie; offene Schritte dort verlieren ihre zuständige Person.“); am Verhalten ändert sich nichts.*
26. **Projekte nachträglich verknüpfen.** (Runde 21: Der Dialog im Planlaufmanagement weist jetzt darauf hin; in der Projektsteuerung fehlt der Hinweis noch.) Bekommt ein Projekt erst später die Nummer eines Projekts der Projektsteuerung, bleiben es zwei. Soll KaPlan
    anbieten, sie zu verknüpfen? *Empfehlung: ja, nur auf ausdrückliche Wahl und mit Vorschau der Personen, die zusammengeführt werden.*
27. **Gemeinsames Postfach.** Teilen sich zwei Personen eine E-Mail-Adresse, geht die Sammelerinnerung als eine E-Mail an beide, angesprochen wird nur
    eine. *Empfehlung: eine E-Mail je Person mit ihren eigenen Schritten, wie in „E-Mail senden“.*
28. **Firma im Terminnachweis.** An erledigten Schritten steht die heutige Firma der Person, nach einem Wechsel also die neue, nach dem Löschen keine.
    Soll die Firma vom Tag des Erledigens festgehalten werden? *Empfehlung: ja, ab dann; ältere Schritte bleiben wie heute.*
29. **Erneute Bearbeitung im Terminnachweis.** Wird ein erledigter Schritt „erneut bearbeitet“, zählt der Mehraufwand beim Planer, auch wenn
    das Planlaufmanagement selbst den Fehler gemacht hat. Soll man beim Wieder öffnen angeben können, wer die Ursache ist? *Empfehlung: ja,
    vorbelegt mit „Planer“ wie bisher; vorhandene Nachweise ändern sich nicht.*
30. **Anpassungen beim Neustart mitnehmen.** „Workflow ändern …“ nennt jetzt, was entfällt. Sollen von Hand gewählte Personen und Soll-Termine
    an offenen Schritten gleicher Bezeichnung und Funktion mitgehen? *Empfehlung: ja, als Kästchen, nur zusammen mit „Erledigte Schritte
    übernehmen“; geänderte Fristen und eingefügte Schritte nicht, sie gehören zum Workflow, den man gerade wechselt.*

## Offen

Schwierigkeit und Risiko nach der Einstufung in Runde 1 (Nr. 1 bis 15), Runde 2 (Nr. 16 bis 34), Runde 3 (ab Nr. 39), Runde 5 (ab Nr. 62) Runde 9 (ab Nr. 88), Runde 13 (ab Nr. 111) Runde 15 (ab Nr. 126), Runde 17 (ab Nr. 146) Runde 20 (ab Nr. 167), Runde 22 (ab Nr. 189), Runde 23 (ab Nr. 204), Runde 24 (ab Nr. 209), Runde 25 (ab Nr. 213), Runde 26 (ab Nr. 218), Runde 27 (ab Nr. 222) und Runde 28 (ab Nr. 225). Pfade ab `src/bereiche/planlauf/`.

| Nr. | Punkt | Nutzen | Schwierigkeit | Risiko | Stand |
| --- | --- | --- | --- | --- | --- |
| 2 | Planlauf: Von „Person: nicht zugeordnet“ führt kein Weg zum Reiter „Funktion“. Nur ein Verweis im Planlauf, keine Hinweise in der Planlaufliste (auf Wunsch entfernt, N-4) | 2 | leicht | niedrig | bestätigt, nach Nr. 7 |
| 3 | Excel-Import: Personenwechsel gibt auch anstehende Schritte weiter, ohne Zahl und ohne den Haken „Anstehende Schritte bei … lassen“ (`pages/projekt/RollenImport.tsx`; braucht eine Store-Aktion mit einem `mutate`) | 4 | schwer | mittel | bestätigt |
| 5 | Ungültige E-Mail-Adressen fallen nirgends auf. Hinweis ohne Sperre im Personendialog, im Import und in den E-Mail-Dialogen | 3 | mittel | niedrig | bestätigt |
| 6 | Zweites Projekt mit derselben Projektnummer ohne Hinweis (`pages/Projekte.tsx`); keine Sperre | 2 | leicht | niedrig | bestätigt |
| 7 | „Lücken der Zuständigkeit“ nennt bei Plänen ohne Gewerk nicht die Ursache und führt zum Anlegen einer übergreifenden Funktion. Hauptweg „Gewerk eintragen …“ (`pages/projekt/RollenFunktionen.tsx`); das Einspringen der übergreifenden Funktion bleibt. Dazu sagt das Feld „Gewerk“ im Eintragsdialog und Planpaket nicht, dass es die Zuständigen bestimmt | 3 | mittel | niedrig | bestätigt |
| 8 | Richtige Person, falsche Funktion: im Dialog der Zeile kein Weg zur Korrektur | 2 | leicht (Hinweis), mittel (Wechsel) | niedrig | bestätigt |
| 9 | Kurzmeldung verdeckt bei offenem Dialog die Knöpfe und fängt Klicks ab, bei 400 px „Speichern“ (`src/shared/global.css`, alle Bereiche) | 3 | schwer (gemeinsam) | mittel | bestätigt, mit Nr. 10 |
| 10 | Beschriftungen sind nicht mit ihren Feldern verbunden (`Field` in `src/shared/ui.tsx`, alle Bereiche); nicht pauschal in ein `<label>` hüllen | 3 | schwer (gemeinsam) | mittel | bestätigt |
| 11 | Enter in „Neues Projekt“ tut nichts (`beiEnter`) | 2 | leicht | niedrig | bestätigt |
| 12 | Neues Projekt: Unterzeile „0 Funktionen“ nach „die Funktionen wurden übernommen“ – besser „noch keine besetzt“ | 1 | leicht | niedrig | bestätigt |
| 13 | Umbenannte Funktion mit nur einem Schritt, dessen Frist im Lauf angepasst ist: Der Neustart setzt den alten Namen ohne Person (`gegenstueck` in `domain/bestand.ts`). Führt das Projekt den alten Namen nicht mehr, auch einen abweichenden Schritt als Beleg zulassen – entfällt, wenn Frage 2 bejaht wird | 2 | mittel | niedrig | aus der Code-Abnahme Runde 1 |
| 14 | SharePoint-Link: „Plan.pdf“ gilt als Webadresse; Leerzeichen im Pfad brechen den Link in der E-Mail ab (`domain/kontaktangaben.ts`) | 1 | leicht | niedrig | aus der Code-Abnahme Runde 1 |
| 15 | „E-Mail-Regeln in laufende Planläufe übernehmen“ lässt umbenannte Funktionen womöglich aus (`mailRegelnUebernehmen`) | – | – | – | zu prüfen |
| 17 | Versehentlicher neuer Index lässt sich nicht zurücknehmen; nach „Lauf löschen“ steht der neue Index als „Abgeschlossen“ in der Planliste und fehlt in „Planläufe“ (`laufLoeschen` in `domain/bestand.ts`). „Neuen Index zurücknehmen“, dazu am neuen Lauf festhalten, was vorher galt. Vorgewählter Workflow: der des letzten Laufs dieses Eintrags. Ebenso ein ersatzloser Abbruch: „Abbruch zurücknehmen“, solange kein neuer Lauf besteht (Runde 22) | 4 | schwer | mittel bis hoch | bestätigt |
| 21 | Übersprungene Entscheidung: Protokoll, Terminnachweis und Chronik schreiben „Antwort „Ja““, obwohl niemand geantwortet hat; nur Anzeige ändern, der Weg bleibt. Die Chronik führt einen übersprungenen Schritt als „Erledigt“ (Runde 22) | 3 | mittel | niedrig | bestätigt |
| 22 | „Schritt anpassen“: sagen, dass eine geänderte Frist im Terminnachweis beim Auftraggeber zählt, ein Soll von Hand bei der Seite der Funktion; README ergänzen | 3 | leicht | niedrig | bestätigt |
| 23 | Keine Vorwarnung, bevor der Browserspeicher voll ist (alle Bereiche). Gemessen: rund 14 KB je Planlauf, etwa 300 Pläne mit je einem neuen Index passen nicht mehr; die Kurzmeldung nennt trotzdem Erfolg | 4 | mittel bis schwer | mittel | bestätigt |
| 24 | Rücksprung lässt sich nicht zurücknehmen, wenn sein Auslöser versehentlich erledigt wurde (`domain/abschluss.ts`). Dazu: Ist und Nachweis eines früheren Durchlaufs lassen sich nicht berichtigen (Runde 22) | 3 | schwer | mittel bis hoch | bestätigt |
| 25 | „Schritte erledigen …“: Der Knopf zählt Ausgelassene mit (`components/SammelErledigen.tsx`) | 2 | leicht | niedrig | bestätigt |
| 26 | Begriffe: „Vorgabe Auftraggeber“ → „vorbelegt: …“ im Terminnachweis; Fortschritt „nach Fristen gewichtet“; Zähler „5 von 7“ erklären (Runde 22) | 2 | leicht | niedrig | bestätigt |
| 27 | Antwort einer erledigten Entscheidung in der eingeklappten Zeile nennen; nach „Nein“ die kommenden Schritte nicht unter „bei anderer Entscheidung“ führen. Der Verlauf bleibt beim Rücksprung stehen. Dazu den Durchlauf in der eingeklappten Zeile (Runde 22) | 2 | leicht | niedrig | bestätigt |
| 28 | Vorgemerkte Antwort: am Schritt sagen, dass sie gespeichert ist und Termine ändert | 2 | leicht | niedrig | bestätigt |
| 29 | Bei 1280 px mit ausgeklappter Seitenleiste liegen Haken, E-Mail und Stift der Listen außerhalb des Bildes | 2 | mittel | mittel | bestätigt |
| 30 | Klick neben den offenen Dialog „E-Mail senden“ bzw. „Schritt erledigen“: Nach Escape geht der Tastaturfokus verloren statt an den nächsten Knopf (`geklickt` in `src/shared/fokus.ts` hält den Bereich neben dem Dialog für außerhalb; betrifft alle Bereiche) | 1 | leicht | mittel | Abnahme Runde 2 |
| 31 | Offene Schritte eines aufgeteilten oder gebündelten Laufs heißen „Entfällt (Planlauf abgebrochen)“, obwohl sie in anderen Läufen weitergehen; aufgeklappt steht dort bei jedem Abbruch noch „… wird beim Erledigen erfasst“, die gesperrte Antwort ist hervorgehoben, darunter „werden bei anderer Entscheidung durchlaufen“ | 2 | leicht | niedrig | Abnahme Runde 2 |
| 32 | Langsamer Doppelklick am Erledigt-Haken (gedrückt vor, losgelassen nach 500 ms) wählt noch in der nächsten Stufe weiter: Wurde das Drücken verworfen, auch den zugehörigen Klick verwerfen (`zweitenKlickVerwerfen` in `components/SchrittStatus.tsx`) | 2 | leicht | niedrig | Abnahme Runde 2 |
| 33 | „offen bei Abbruch“ mit 0 Arbeitstagen, wenn zwischen Soll und Abbruch nur freie Tage liegen – die begonnene Nacharbeit zählt dann wie im laufenden Lauf mit (`domain/nachweis.ts`); prüfen, ob „überfällig“ dort in Arbeitstagen zählen soll | 1 | leicht | mittel | Abnahme Runde 2 |
| 34 | Bei 400 px verdeckt die Kurzmeldung unten einige Sekunden lang den nächsten „Erledigt“-Knopf im Planlauf; der Klick trifft die Meldung und tut nichts | 2 | leicht | niedrig | Abnahme Runde 2 |
| 40 | „Workflow ändern …“ für die Auswahl startet auch Läufe neu, die den Workflow schon haben. Kennzeichnen, Kästchen „auslassen“ vorgewählt – nicht pauschal ausschließen | 3 | leicht | niedrig | bestätigt |
| 41 | Gefilterte Planlaufliste und Kurzfassung: Die Paketzeile zeigt den Stand aller Einträge neben der Zahl der gefilterten. „2 von 5“ nennen, im Kopf von PDF und Excel die Auswahl; der Paketstand bleibt. Dabei auch angleichen: „5 Einträge“ in der Paketzeile (eigene Planläufe) gegen 7 in Planliste und Export | 3 | mittel | niedrig | bestätigt |
| 42 | Import verschweigt abweichendes Planverzeichnis, Planpaket und Bemerkung („unverändert“). Hinweis je Zeile, Hilfetext berichtigen; nichts still umhängen | 3 | leicht | niedrig | bestätigt, mit Nr. 43 |
| 43 | Import-Vorschau: Nicht übernommene Angaben gehen zwischen Routinehinweisen unter. Zuerst und im Warnton nennen, getrennt zählen (`pages/projekt/PlaeneImport.tsx`) | 3 | leicht | niedrig | bestätigt |
| 44 | Lange Listen: Die Aktionsleiste liegt nach dem Ankreuzen weit außerhalb des Bildes. Mitlaufen lassen, Tabellenkopf darunter; schmal gesondert (`components/planliste.css`, `components/auswahl.css`) | 3 | mittel | niedrig bis mittel | bestätigt |
| 45 | Einträge ohne aktuellen Planlauf fehlen ohne Hinweis in „Planläufe“ und Export („14 von 14“). Zahl nennen, Weg zur Planliste | 3 | leicht | niedrig | bestätigt |
| 46 | Vorgemerkter Rücksprung in einem parallelen Zweig: Die Schrittliste rechnet die Schritte nach dem Block ohne den zweiten Durchlauf, Kopf und Prognose mit ihm. Anzeige aus `prognose`, `verfolgen` nicht ändern | 3 | schwer | mittel | beim Umsetzen gefunden, mit Nr. 28 |
| 47 | „Erinnern …“: Der Kopf zählt Schritte ohne Person mit; Pläne ohne Codierung stehen ohne Namen da; „1 anstehende Schritt“; im Einzeldialog ist „In Outlook öffnen“ ohne Adresse grau ohne Grund (`components/SammelErinnern.tsx`, `components/EmailDialog.tsx`) | 2 | leicht | niedrig | bestätigt |
| 48 | Texte: Tooltip „… herausgelöst“ und Feldhinweis bei einem zugeordneten Plan mit eigenem Lauf; „Eintrag angelegt …“ bei einem vorhandenen Eintrag (`pages/projekt/Plaene.tsx`) | 2 | leicht | niedrig | bestätigt |
| 49 | Reihenfolge in „Planläufe“ und Exporten weicht von der Planliste ab, ein neuer Index wandert ans Ende (`massgeblicheLaeufe` in `domain/uebersicht.ts`) | 2 | leicht | niedrig | bestätigt |
| 50 | Alte .xls-Datei: „ZIP-Ende fehlt“ hilft nicht – „bitte als .xlsx speichern“ (`src/shared/xlsxLesen.ts`, alle Bereiche) | 2 | leicht | niedrig | bestätigt |
| 51 | Abbruch, bevor ein Schritt mit festem Eingang in der Zukunft beginnt: Mit einem Soll von Hand vor dem Abbruch zählt die Übergabelücke über den Abbruchtag hinaus (Abbruch 21.12., Eingang 11.01.: 23 Arbeitstage; `domain/nachweis.ts`) | 2 | mittel | mittel | Abnahme Runde 3 |
| 52 | „Soll vorgeben …“ in der Fristenliste zeigt keinen Hinweis, wenn das neue Soll vor dem Eingang liegt (`sollVorEingang` in `domain/engine.ts`) | 2 | leicht | niedrig | Abnahme Runde 3 |
| 53 | Planverzeichnis mit „Pläne einzeln“: Die Suche nach der Nummer des Verzeichnisses findet seine Pläne nicht (`pages/projekt/Uebersicht.tsx`) | 3 | leicht | niedrig | Abnahme Runde 3 |
| 54 | Terminnachweis: Ein von Hand vorgezogenes Soll heißt „Zeitgewinn: … (vereinbarte Fristverlängerung)“ – bei einer Verkürzung falsch; ein Soll vor dem Eingang im Nachweis erklären, eingeklappt am Schritt „(von Hand)“ nennen | 2 | leicht | niedrig | Abnahme Runde 3 |
| 55 | Abgebrochenes Verzeichnis: Seine Pläne zeigen „läuft im Planlauf des Verzeichnisses mit“, der Export wählt den getroffenen Plan nicht vor; trifft die Suche auch laufende Läufe, sagt nur die zugeklappte Gruppe, dass dort noch ein Treffer steckt (`components/PlanlaufListe.tsx`) | 2 | leicht | niedrig | Abnahme Runde 3 |
| 56 | Klapp-Pfeile der Verzeichnisse und Pakete ohne `aria-expanded` (`components/PlanlaufListe.tsx`) | 2 | leicht | niedrig | Abnahme Runde 3 |
| 57 | Plan mit ersatzlos abgebrochenem Lauf heißt im Planlauf seines Verzeichnisses „nicht gestartet“, in der Planliste „Abgebrochen“; bei „Pläne einzeln“ steht „jeder mit eigenem Planlauf · … nicht gestartet“ (`pages/projekt/PlanlaufDetail.tsx`); „Neue Ausgabe“ führt nicht gestartete unter denen mit eigenem Planlauf (`components/NeuerIndexDialog.tsx`) | 2 | leicht | niedrig | Abnahme Runde 4 |
| 58 | Abgeschlossenes Verzeichnis in „Planläufe“: zugeklappt und grün, obwohl darunter ein Plan mit eigenem Planlauf noch läuft – an der Zeile sagen (`components/PlanlaufListe.tsx`) | 3 | leicht | niedrig | Abnahme Runde 4 |
| 59 | „Alle Pläne einzeln weiterführen …“ gibt auch nicht gestarteten Plänen (`eigenerLauf` ohne Lauf) den Stand des Verzeichnislaufs | 2 | mittel | mittel | beim Umsetzen gefunden, zu prüfen |
| 60 | Sammelaktion „Neuer Index …“ nennt für Pläne in einem abgeschlossenen Verzeichnis nicht den Weg über den Eintrag; nach „– Einzelpläne –“ ist dort der zuletzt verwendete Workflow vorgewählt, nicht der des Verzeichnisses | 2 | leicht | niedrig | Abnahme Runde 4 |
| 61 | Tab-Reihenfolge im Eintragsdialog ab 641 px: Die Frage zum Verzeichnis kommt vor „Planpaket“, steht aber darunter (`components/planliste.css`, `.pl-eintrag`) | 1 | leicht | niedrig | Abnahme Runde 4 |
| 68 | Fristenliste vergisst Filter, Suche und Gliederung, wenn man aus einem Planlauf zurückkommt. Nur bei der Rückkehr wiederherstellen, nicht dauerhaft – die Kacheln müssen genau die gezählte Menge öffnen | 3 | mittel | niedrig | bestätigt |
| 70 | „ORDNERNAME EINFÜGEN“ und unbekannte `{{…}}` gehen ohne Hinweis in die E-Mail, der Betreff wird nie geprüft; der Vorlagen-Editor speichert Unbekanntes still. Hinweis, keine Sperre | 3 | leicht | niedrig | bestätigt |
| 71 | „Versandte Erinnerungen“ im Terminnachweis sind vorbereitete E-Mails; Vermerk und Protokoll nennen den Namen auch bei geänderter Adresse | 2 | leicht | niedrig | bestätigt |
| 73 | Kurzmeldung nach dem Erledigen in den Listen nennt den Plan nicht (`components/SchrittStatus.tsx`) | 2 | leicht | niedrig | bestätigt |
| 74 | Escape, X, „Abbrechen“ und Vorlagenwechsel verwerfen geänderten E-Mail- und Vorlagentext ohne Rückfrage. Ebenso „Person hinzufügen“ | 3 | leicht | niedrig | bestätigt |
| 75 | Zu lange E-Mail: Empfänger, Betreff und Text nur in einem Stück kopierbar; ohne E-Mail-Adresse im Sammeldialog kein Feld dafür | 3 | leicht bis mittel | niedrig | bestätigt |
| 76 | Fristfelder im Workflow-Editor machen aus „2,5“ still 25 (`FristEingabe`); „Wieder öffnen …“ nimmt einen Eingang in der Zukunft an; „Demnächst fällig“ im Projekt nimmt auch 99999 | 3 | leicht | niedrig | beim Umsetzen gefunden |
| 77 | Projektregister: Wird ein Projekt erstmals verknüpft, kann ein gemeinsames Postfach zwei Personen vermischen (`src/gemeinsam/abgleich.ts`, alle Bereiche) | 2 | schwer (gemeinsam) | mittel | bestätigt |
| 78 | Terminrechner hängt beim Tippen eines Jahres je Zwischenstand rund eine Sekunde (`pages/Terminrechner.tsx`) | 1 | leicht | niedrig | beim Umsetzen gefunden |
| 79 | Felder, die sofort speichern (Protokolltermine, Unterschriften im Pflichtenheft), halten beim Tippen kurz das Jahr 0027 im Bestand; Neuladen in diesem Moment lässt es stehen (alle Bereiche) | 1 | mittel (gemeinsam) | niedrig | Abnahme Runde 5 |
| 80 | Schritt ohne Funktion eingefügt: Das Protokoll schreibt „ergänzt (, Frist …)“ (`domain/protokoll.ts`) | 1 | leicht | niedrig | Abnahme Runde 5 |
| 81 | Der Knopf heißt „Versandmail …“, der Vermerk „E-Mail zur Übergabe vorbereitet“ – ein Wort für dieselbe E-Mail (`domain/erinnerung.ts`) | 1 | leicht | niedrig | Abnahme Runde 6 |
| 82 | Funktionen-Import: Voller Name nur in „Name“ („Becker, Markus“) ohne oder mit neuer E-Mail legt ohne Rückfrage eine zweite Person an und verdrängt die bekannte aus der Funktion (`domain/personErkennen.ts`) | 3 | mittel | niedrig bis mittel | Abnahme Runde 7 |
| 83 | „E-Mail senden“: Der Planlauf steht bei mehreren E-Mails an eine Person doppelt in der Zeile (vorn und beim Schritt); „Erneut …“ und „Abbrechen“ führen zur nächsten offenen statt an dieselbe Zeile (`components/NeuZustaendig.tsx`) | 1 | leicht | niedrig | Abnahme Runde 7 |
| 84 | Funktionen-Import: Nennen zwei Zeilen eine Person verschieden, gilt die Beschriftung der Wahl nur für die eigene Zeile; reine Groß-/Kleinschreibung wird ohne Hinweis übernommen (`pages/projekt/RollenImport.tsx`) | 1 | leicht | niedrig | Abnahme Runde 7 |
| 85 | E-Mail-Vorlagen: Beispielwerte der Vorschau zeigen bei Mahnungen „Überfällig (0 Verzug)“ und in der Liste nichts Überfälliges (`PLATZHALTER` in `domain/email.ts`) | 1 | leicht | niedrig | Abnahme Runde 8 |
| 86 | „E-Mail senden“ nach dem Erledigen: Eine von Hand gewählte Mahnung für mehrere Schritte steht an allen als „Mahnung“, auch wo nichts überfällig ist (`components/EmailDialog.tsx`; `vermerkAnlass` gilt nur in `SammelErinnern`). Dort nennt die Zeile einer fertigen Person nach einem Vorlagenwechsel weiter die alte Vorlage, der Text darunter schon die neue | 1 | leicht | niedrig | Abnahme Runde 8 |
| 88 | Terminnachweis: Freie Tage, die nachträglich in einer schon gezählten Überschreitung liegen, verschieben im laufenden Lauf Verzug zum Auftraggeber (auch im parallelen Block) – eher eine Regelfrage, ebenso ein vorzeitig erledigter Schritt mit Soll von Hand: dessen Posten und der Zeitgewinn ändern sich gemeinsam | – | – | – | beim Einstufen gefunden |
| 94 | Terminrechner vorwärts: „Beginn der Planerstellung“ einen Arbeitstag zu spät, wenn die Übergabe auf einen freien Tag fällt (`domain/terminrechner.ts`, Rückwärtszählen ab einem freien Tag) | 3 | mittel | niedrig | bestätigt |
| 95 | Terminrechner: unmögliches oder halbes Datum meldet „Geben Sie den Termin … ein“; `validity.badInput` auswerten (`TextInput`, alle Bereiche) | 2 | leicht (gemeinsam) | niedrig | bestätigt |
| 96 | Terminnachweis als PDF und Druck des Terminrechners: freie Tage im Zeitraum nennen, Seitenzahlen und Plan auf jeder Seite, Kürzel „AT“, „PLM“, „Dl.“ erklären; Index bzw. Ausgabe in den Dateinamen | 3 | leicht bis mittel | niedrig | bestätigt |
| 97 | Terminrechner, Texte: „Frühestes Ende“ meint bei gewähltem Zielschritt dessen Abschluss; an arbeitsfreien Tagen steht „heute (Mo …)“ (`pages/Terminrechner.tsx`) | 2 | leicht | niedrig | bestätigt |
| 98 | Terminrechner bei 400 px: Das Ergebnis steht weit unter der Eingabe – eine Ergebniszeile direkt darunter | 2 | leicht | niedrig | bestätigt |
| 100 | Terminrechner vergisst alle Eingaben beim Verlassen, Zurück und Neuladen; nur für die Sitzung merken, mit Nr. 68 | 2 | mittel | niedrig | bestätigt |
| 101 | Übersprungener Schritt heißt im Terminnachweis „Vor dem Soll erledigt“; mit Nr. 21 | 2 | leicht | niedrig | bestätigt |
| 102 | Terminrechner: „kritischer Weg“ und „Puffer“ ohne Erklärung (mit Nr. 26); Jahre bis 2016 rechnen das früheste Ende ab heute ohne Feiertage (mit Nr. 78) | 1 | leicht | niedrig | bestätigt |
| 103 | Abgleich mit einer Sicherung nennt abweichende festgehaltene freie Tage beendeter Planläufe nicht – nur möglich, wenn sich die freien Tage zweier Geräte schon vor Fassung 24 unterschieden (`formLauf` und `laufVereinigen` in `domain/abgleich.ts`) | 1 | mittel | mittel | Abnahme Runde 9 |
| 104 | Terminnachweis: Wird das Ist eines vorzeitig erledigten Schritts auf einen Tag am oder nach dem Soll geändert und wieder zurück, gelten für „Kalender geändert“ die freien Tage der letzten Berichtigung – der festgehaltene Abstand (`vorSollFest`) ging verloren (`vorSollFesthalten` in `domain/engine.ts`). Gesamtverzug richtig; „Wieder öffnen“ und neu erledigen umgeht es nur, solange die freien Tage dieselben sind | 1 | mittel | mittel | Abnahme Runde 10 |
| 105 | Terminnachweis und Planlauf: „8 Arbeitstage vor dem Soll“ zählt mit den freien Tagen beim Erledigen – nach einer Änderung lässt sich die Zahl nicht nachzählen; ein Tooltip oder Halbsatz genügt. Dazu „Block“ in einfachen Worten (mit Nr. 26) | 2 | leicht | niedrig | Abnahme Runde 10 |
| 106 | Terminnachweis: Eine eingefügte Entscheidung, bei der jede Antwort an einen selbst gewählten Schritt springt (keine „weiter wie bisher“), kann weiter „Kalender geändert“ oder „Nicht erklärt“ ergeben – wohin es vor dem Einfügen ging, ist nicht gespeichert (`zielDesEingefuegten` in `domain/simulation.ts`); sicher nur mit einem neuen Feld | 1 | mittel | mittel | Umsetzung Runde 11 |
| 107 | Terminnachweis: Startet ein Lauf mit Eingang Soll, wird es danach geleert und dann vor dem ersten ein Schritt eingefügt, entstehen falsche Tage „Kalender geändert“ (im Beispiel 10 statt 0). „Schritt einfügen“ prüft nur das heutige Eingang Soll. Dazu: ein eingefügter Schritt mit Frist 0 nach einem Eingang Soll am freien Tag ergibt „Übergabelücke“ 1 beim Planer | 2 | mittel | mittel | Abnahme Runde 11 |
| 108 | Dialog „Verzug zuordnen“: Beim Leeren einer gespeicherten Zuordnung verschwindet „Danach“, statt die Vorbelegung zu zeigen; bei 400 px steht die Kopfzeile „Grund“ allein in einer Zeile | 1 | leicht | niedrig | Abnahme Runde 11 |
| 109 | Einstellungen, freie Tage: Bei 400 px bricht das Kennzeichen eines Zeitraums mit längerer Bezeichnung nicht um; das Kreuz liegt außerhalb der Karte und lässt sich nicht antippen (`components/FreieTage.tsx`) | 3 | leicht | niedrig | Abnahme Runde 12 |
| 110 | Einstellungen, Rückfrage beim Entfernen freier Tage: Entfernt ein anderes Fenster denselben Eintrag, bleibt der Dialog mit widersprüchlichem Text stehen und meldet danach „Feiertag entfernt.“ (Dialog schließen, wenn kein Tag des Eintrags mehr eingetragen ist). Dazu: „ein späteres oder früheres Soll“ ist beim Entfernen unscharf, lange Listen brechen das Datum zweizeilig um | 1 | leicht | niedrig | Abnahme Runde 12 |
| 114 | Neustart nachvollziehbar: Änderungsprotokoll nennt ihn nicht als Neustart mit Grund; „zuletzt erinnert“ des früheren Laufs fehlt am offenen Schritt (anzeigen, nicht kopieren) | 3 | mittel | mittel | teilweise bestätigt |
| 116 | Neuer Eintrag und „Workflow ändern …“: Ein anderer Workflow oder das Schließen verwirft die individuelle Anpassung ohne Rückfrage (`pages/projekt/Plaene.tsx`). Mit Nr. 74 | 3 | leicht | niedrig | bestätigt |
| 117 | E-Mail-Regel an eine Funktion ohne eigene Vorlage nimmt eine mit „anbei“ und Frist; eine mitgelieferte Vorlage mit Anlass „Allgemein“ fehlt (`DATEN_VERSION`) | 3 | mittel | niedrig | bestätigt |
| 118 | Workflow-Druck: Name und Seitenzahl auf jeder Seite, Nummern im Ablaufbild. Mit Nr. 96 | 2 | leicht | niedrig | bestätigt |
| 119 | „Workflow löschen?“ nennt weder laufende Planläufe noch das Pflichtenheft, dem dadurch eine Anlage fehlt (`pages/Workflows.tsx`) | 2 | leicht | niedrig | bestätigt |
| 120 | Planlauf, Schritt erledigen: „zurück zu …“ steht auch bei einem Weg nach vorn (`antwortWeg` in `components/SchrittStatus.tsx`). In Runde 14 nach zwei Nachbesserungen zurückgenommen: Die Probe über `verfolgen` richtete sich nach dem Nachbarzweig, wenn dieser schon aus dem Block führte („VVBau mit Prüfstatik“: Fachprüfung „Nein“, dann Prüfstatik „Nachreichung“). Neuer Ansatz: Übergänge der Nachbarzweige in der Probe ganz ausblenden (jeder gilt als beendet) – es zählt nur, ob das eigene Ziel zurückführt; Prüffälle in der Beschreibung von Pull Request 15. Führt der Nachbarzweig danach woanders hin, sagt es der Text nicht (siehe Nr. 124) | 3 | mittel | niedrig | zurückgenommen in Runde 14 |
| 121 | Ablaufprüfung: Umgehungen innerhalb eines parallelen Zweigs und „Parallel dazu ausführen“ mit Ausstieg meldet sie nicht; „Schritt einfügen“ im laufenden Planlauf warnt nicht, wenn der Weg nach einer Nachreichung den neuen Schritt überspringt | 3 | mittel | niedrig | Rest aus Runde 13 |
| 122 | Zwei gleichnamige Projektvarianten sind in Importvorschau, Kopf und Kurzmeldung nicht zu unterscheiden (Schrittzahl dazu); „vorher Workflow „…““ nach einem Neustart nennt die Variante nicht; „Wie bisher: …“ im Dialog „Neuer Index“ ist bei 400 px abgeschnitten | 2 | leicht | niedrig | Abnahme Runde 13 |
| 123 | Workflow-Druck: „Stand“ nennt kurz nach Mitternacht den Vortag (Datum nach UTC statt Ortszeit); andere Stellen prüfen, die ein Datum aus einem Zeitpunkt abschneiden | 2 | leicht | niedrig | Abnahme Runde 13, Ursache nicht geprüft |
| 124 | Paralleler Block: Eine Nacharbeit kann still verloren gehen. Zeigt in einem Zweig eine Antwort ausdrücklich auf den Schritt nach dem Block („Ja“ → „PLM an BVB zur Freigabe“ statt „Zweig beendet“), gilt sie vor dem „Nein“ des anderen Zweigs, wenn sie im ersten Zweig steht (`verfolgen` in `domain/ablauf.ts`: bei mehreren Ausstiegen gewinnt der erste Zweig). Erst als Hinweis der Ablaufprüfung (`wegeHinweise`), mit Nr. 121; den Vorrang selbst nur nach eigener Prüfung ändern | 4 | mittel | mittel | Abnahme Runde 14 |
| 125 | Workflow-Editor, Kleinigkeiten: „Schritt hinzufügen“ schließt gleich wieder, wenn man die Details schließt, während das Bild noch rollt (`rolltZu` wird dabei geleert; ein zweiter Druck hilft); beim Blättern mit der Tastatur springt der Fokus an einem Schritt ohne Bezeichnung ins Feld; bei 400 px verdeckt die Kurzmeldung nach „Entfernen“ kurz „Speichern“. „Workflow ändern …“: Hinweis bei 400 px zwölf Zeilen lang; „noch ohne Person“ zählt auch Schritte außerhalb des Verlaufs | 2 | leicht | niedrig | Abnahme Runde 14 |
| 129 | Pflichtenheft: Eine eigene Zeilenbezeichnung bei den Ansprechpartnern bleibt stehen, wenn danach andere Gewerke in der Zeile stehen – das PDF nennt eine falsche Zuständigkeit. Zusammensetzung merken (`zeilenFuer`, auch in `pflichtenheftAufbereiten`), Prüfpunkt. Nach Nr. 126 | 3 | mittel | niedrig | bestätigt |
| 130 | Codierung mit Index als letzter Stelle: Folgestand wird als neuer Plan angelegt. Nur Hinweis in Import, Eintragsdialog und „Neues Planverzeichnis“ – nach Frage 17 | 4 | mittel | niedrig | bestätigt, wartet auf Frage 17 |
| 131 | Pflichtenheft, Assistent: Escape und „Abbrechen“ verwerfen alle Eingaben ohne Rückfrage. Mit Nr. 74 und 116 in einem Baustein | 3 | leicht | niedrig | bestätigt |
| 132 | Texteditor mit Bausteinen (`src/shared/bausteinEditor.tsx`): Nach einem Klick auf einen Baustein verschluckt das Feld jede Eingabe; „Kapitel …“ kurz nach dem Tippen setzt den Verweis an den Textanfang. E-Mail-Vorlagen mitprüfen | 3 | mittel (gemeinsam) | mittel | bestätigt |
| 133 | Listen mit Pfeilen: Nach dem Verschieben trifft der nächste Klick den Nachbarn und macht es rückgängig (Kapitel, Workflows); Zeile unter dem Zeiger halten | 2 | mittel | niedrig | bestätigt |
| 134 | Reiter bei 400 px: Der gewählte Reiter steht nach dem Laden außerhalb des Bildes, nichts zeigt, dass die Leiste rollt (`Reiter` in `src/shared/ui.tsx`, alle Bereiche) | 2 | leicht (gemeinsam) | niedrig | bestätigt |
| 135 | Plancodierung: doppelter Code mit verschiedener Bezeichnung und unzulässige Zeichen ohne Hinweis („PLV“ je Gruppe ist richtig); einzelne mitgelieferte Kategorie nicht zurückzuholen | 2 | leicht bis mittel | niedrig | teilweise bestätigt |
| 136 | Pflichtenheft, Prüfliste: unbesetztes Gewerk mit laufendem Planlauf nennen (`zustaendigkeitsLuecken`); sonst bleiben unbesetzte wie bisher ungenannt | 2 | mittel | niedrig | Hürde, sonst gewollt |
| 137 | Pflichtenheft: Anlagen und Sprungmarken im Inhaltsverzeichnis; Seitenzahlen nur, wenn der Browser es kann. Ort und Funktion unter „Aufgestellt“ kommen nach einem Personenwechsel vom heutigen Kontakt | 2 | leicht | niedrig | Wunsch |
| 138 | Änderungsindex nennt nicht, was sich an Planlauf oder Ansprechpartner geändert hat (Frist 15 → 12, Person alt → neu); alte Werte müssten im Stand stehen | 2 | schwer | mittel | Wunsch, wie dokumentiert |
| 139 | Pflichtenheft, Kleinigkeiten: Der Ort unter „Aufgestellt“ ist der des heutigen Kontakts, der Name der des Erstellers – auf dem unterschriebenen Blatt fällt das auf (mit Nr. 137); „Neuer Abschnitt …“ aus der Prüfliste rollt nicht zum Abschnitt, weil der Fokus in der Liste bleibt; Ausgaben der ältesten Fassungen mit dem Anlagenverzeichnis als Unterkapitel melden Kapitel mit Anlagenverweis als geändert | 2 | leicht | niedrig | aus der Abnahme in Runde 15 |
| 140 | Pflichtenheft, umbenannte Funktionen, Restfälle: Eine Funktion, die kein Kapitel nennt, wird auf eine Bezeichnung aus einem Kapitel umbenannt und wieder zurück – sie bleibt dort stehen und ersetzt die bisherige Nennung, wenn niemand sonst sie trägt. Gewerke einzeln umbenannt: Die alte Bezeichnung bleibt unbesetzt vorn stehen, die Zeilen heißen dann mit Funktion und Gewerk (`pflichtenheftUmstellen` in `domain/pflichtenheftFunktionen.ts`). Wechselt nur das Gewerk, geht die eigene Zeilenbezeichnung verloren | 1 | schwer (Vorgeschichte fehlt) | mittel | Abnahme Runde 16 |
| 141 | Terminrechner setzt „(Projektvariante)“ selbst zusammen statt über `workflowName` (`pages/Terminrechner.tsx`) | 1 | leicht | niedrig | Abnahme Runde 16 |
| 142 | Pflichtenheft, Kleinigkeiten: Beim Verschieben mit der Tastatur läuft der Pfeil nach einigen Schritten aus dem Bild (früher auch, jetzt etwas eher; mit Nr. 133); der Sprung zu den Anlagen landet am ersten Kästchen statt am fehlenden Workflow; Projektvariante und Original heißen in den Titelfeldern der Anlage und im Änderungsindex gleich | 2 | leicht | niedrig | Abnahme Runde 16 |
| 143 | Umbenennen einer Funktion auf eine schon vergebene Bezeichnung: Fällt die Person dadurch aus dem Kapitel des Pflichtenhefts, sagt es nur die Prüfliste, nicht die Kurzmeldung | 2 | leicht | niedrig | Abnahme Runde 16 |
| 151 | Excel gedruckt: Kopfzeile auf jeder Seite und Seitenzahl (`wiederholteZeilen`, `fusszeile` in `src/shared/xlsx.ts` ungenutzt); sehr kleine Schrift durch Einpassen auf Seitenbreite | 2 | leicht | niedrig | nur an der Datei geprüft |
| 152 | PDF-Umbruch: Tageszeile der Chronik und Gruppenzeile der Kurzfassung stehen allein am Seitenende; langer Plancode schneidet rechts ab, mit drei Terminspalten schrumpft die Schrift; der Plan fehlt auf Folgeseiten der Langfassung. Mit Nr. 96 | 2 | leicht | niedrig | bestätigt |
| 153 | Nach dem Druck liegt der Tastaturfokus im unsichtbaren Druckrahmen, Escape wirkt nicht (`src/shared/print.ts`) | 2 | leicht (alle Bereiche) | mittel | bestätigt ohne sichtbaren Druckdialog – dort zuerst prüfen |
| 154 | Abgleich: Ein Projekt gleicher Nummer mit anderer Kennung kommt ohne Hinweis ein zweites Mal hinzu. Mit Nr. 6 | 3 | mittel | niedrig | bestätigt |
| 155 | Chronik: Eine Änderung der freien Tage steht je Planlauf einmal da; eine Zeile mit der Zahl der Planläufe genügt | 2 | mittel | niedrig | bestätigt |
| 156 | Kleines an Sicherung und Export: „Zurücksetzen“ mit Zahl und Angebot zu sichern; Meldung nach dem Sichern (auch in der Rückfrage des Abgleichs); ein Doppelklick auf „Excel“ öffnet den Planlauf dahinter; ein Doppelklick auf „Speichern“ im Personendialog öffnet die Zeile dahinter | 2 | leicht | niedrig | bestätigt |
| 157 | Abgleich, Restpunkte: Viele Änderungen stehen in der Zeile als Fließtext – Liste mit Kürzung, Verlust zuerst; bei reiner Einordnung klingen „Ersetzt auch …“ und „eigener Planlauf: nein → ja“ nach Verlust; je Klick wird die Auswahl für jeden Kontakt kopiert (`folgeVon` in `components/Abgleich.tsx`); der Vergleichsteil von `domain/abgleich.ts` gehört in eine eigene Datei; wird ein Projekt als Kopie gewählt, bleibt seine Zeile bei „alt → neu“ stehen | 2 | leicht | niedrig | Abnahme Runde 17 |
| 158 | Abgleich: Unterscheidet sich ein Lauf nur in Verzugszuordnung oder Ursache der Nacharbeit eines früheren Durchlaufs, gilt er als gleich; die Angabe der Sicherung lässt sich nicht übernehmen, obwohl sie den Terminnachweis verändert | 2 | mittel | mittel | Abnahme Runde 17 |
| 159 | Abgleich: Ein selbst geänderter Text einer E-Mail-Vorlage wird ohne Rückfrage ersetzt, wenn man sie wählt; Vorlagen haben keinen Änderungszeitpunkt | 2 | mittel | niedrig | aus Runde 17 |
| 160 | „Einspielen“ in Baubetriebsplanung und Projektsteuerung: Dateiname ohne Uhrzeit, der Dialog nennt weder entfallende noch geteilte Projekte (Sache dieser Bereiche, nur auf Wunsch) | 2 | leicht | niedrig | Abnahme Runde 18 |
| 161 | „Sicherung einspielen“: Entfällt eine Kopie, stehen dort nur Nummer und Name – welches der gleichnamigen Projekte gemeint ist, sieht man nicht; bei nicht lesbarem Register fehlt der Hinweis auf geteilte Projekte | 1 | leicht | niedrig | Abnahme Runde 18 |
| 162 | „Als Kopie übernehmen“ bei anderer angemeldeter Person: Die bisherige eigene Person eines nicht markierten Projekts wird gewöhnliche Person und steht damit samt Kontaktdaten im Projektregister – der Dialog sagt es nicht (ein Satz in `kopieHinweise`) | 1 | leicht | niedrig | Abnahme Runde 19 |
| 163 | „Als Kopie übernehmen“ eines markierten Projekts: Verweise auf die eigene Person an erledigten Schritten, in früheren Durchläufen und an E-Mails entfallen (der Name bleibt), ein ihr von Hand zugewiesener Schritt fällt an die Besetzung zurück (`projektKopieren` in `domain/abgleich.ts`) | 2 | leicht bis mittel | niedrig | Abnahme Runde 19 |
| 164 | Terminmatrix: Stehen gleichnamige Schritte nacheinander (nur in eigenen Workflows), gilt der letzte – ein überfälliger erster steht nicht rot, in der Kurzfassung schon (`geltenderTermin`) | 1 | leicht | niedrig | Abnahme Runde 19 |
| 170 | Nimmt eine Änderung aus der Projektsteuerung offenen Schritten die Person, sagt es das Planlaufmanagement nicht – Kurzmeldung beim Übernehmen aus dem Register (`store/store.tsx`, `neuOhnePerson`). Siehe Frage 25 | 3 | mittel | mittel | bestätigt |
| 171 | Pflichtfelder sind nicht gekennzeichnet, der Fehler steht nur in der Kurzmeldung. Meldung am Feld und Fokus dorthin wie in „Schritt anpassen“ (`pages/Projekte.tsx`, `RollenFunktionen.tsx`, `Plaene.tsx`). Mit Nr. 9 und 10. Ebenso „Neuer Index“ und „Planlauf abbrechen“ | 3 | mittel | niedrig | bestätigt |
| 172 | Einstellungen → Funktionen: Wird nur ein Gewerk umbenannt, behalten die Workflows die alte Bezeichnung, neue Projekte haben eine Lücke – keine Meldung. Neue Funktionen bekommen dort weiter das Kürzel aus den Buchstaben (`pages/Funktionen.tsx`, `kuerzelFuerNeue`) | 3 | leicht bis mittel | niedrig | bestätigt |
| 173 | „Angemeldet als“: Ein leerer Name wird still zum Vorgabenamen (`src/gemeinsam/benutzer.ts`, alle Bereiche) | 2 | leicht (gemeinsam) | niedrig | bestätigt |
| 174 | Auswahlfelder: Suchtext nicht in die neue Funktion übernommen; „PL“ mit Enter trifft nicht das Kürzel; Personen unsortiert, „Gerd Neumann ()“ ohne Firma in „Schritt anpassen“; „Personen ohne Funktion“ ohne Telefon, bei 400 px quer zu rollen | 2 | leicht | niedrig | bestätigt |
| 175 | Projektsuche findet die G-Nummer nicht und „Nummer Name“ nur in einer Reihenfolge (`pages/Projekte.tsx`) | 2 | leicht | niedrig | bestätigt |
| 176 | Terminmatrix führt erledigte Nacharbeit nach einem Rücksprung nicht und sagt es nicht – ein Satz in A2 und README (`domain/terminmatrix.ts`); eigene Spalten änderten die Regel | 2 | leicht | niedrig | bestätigt |
| 177 | Namen beginnen ohne Codierung bzw. Projektnummer mit „· “ (Planlaufkopf, Übersicht, Fristenliste, Export) | 2 | leicht | niedrig | bestätigt |
| 178 | Tastaturfokus liegt nach „Person löschen“, „Besetzung aufheben“, der ersten besetzten Funktion, „Projekt löschen“ und „Zur Planliste“ am Seitenanfang; ebenso nach „Neuen Planlauf starten“, „Neu starten“, „Planlauf abbrechen“ und dem Löschen eines Laufs | 2 | leicht | niedrig | bestätigt |
| 179 | „Alle Bearbeiter sehen alle Projekte.“ führt in die Irre (`pages/Projekte.tsx`, README); das Demoprojekt ist nicht gekennzeichnet | 1 | leicht | niedrig | bestätigt |
| 180 | Funktionen-Import: Namensvetter ohne E-Mail legt eine weitere Person an und verdrängt die richtige; die Vorschau sagt es, bietet aber keine Auswahl. Mit Nr. 82 | 2 | mittel | mittel | bestätigt, selten |
| 181 | Texte: „für den Planlauf „Planlauf …““ und „Ihre Rolle“ in den E-Mail-Vorlagen (braucht eine neue `DATEN_VERSION`, gesammelt ändern); Import „kein Workflow nennt „Auftragnehmer“ – meinten Sie „Auftragnehmer“?“ bei fremdem Gewerk; Dialog „Erinnern“ „1 anstehende Schritt“ | 1 | leicht | niedrig | bestätigt |
| 182 | Projekt zurückholen, Restpunkte: Ist ein Teil schon da, fehlt „Ganzes Projekt wiederherstellen“, und der Rest steht einzeln da; „8 Einträge“ dort und 10 im Löschdialog (Pläne im Verzeichnis zählen verschieden); übergreifende Workflows, die inzwischen gelöscht sind, kommen ohne Hinweis nicht mit; erledigte Schritte der eigenen Person verlieren den Verweis auf ihren Kontakt (mit Nr. 163) | 2 | mittel | niedrig | Abnahme Runde 20 |
| 183 | Wechselt eine Besetzung, wechselt auch an übersprungenen Schritten die Person (`zustaendigkeitenNachziehen` nimmt nur erledigte aus) | 1 | leicht | mittel | Abnahme Runde 20, schon vorher so |
| 184 | Hinweis auf eine schon vergebene Projektnummer („Projekt bearbeiten“) nennt bei mehreren Treffern nur einen und schweigt, wenn allein zwei Projekte im Planlaufmanagement dieselbe Nummer tragen (`NummerVergebenHinweis` in `pages/Projekte.tsx`). Mit Nr. 6 | 1 | leicht | niedrig | bestätigt |
| 194 | Abbruchdialog sagt nicht, dass ein ersatzloser Abbruch endgültig ist – ein Satz (Zurücknehmen: Nr. 17) | 3 | leicht | niedrig | bestätigt |
| 195 | Abgeschlossener Lauf: Weg zum Berichtigen von Ist oder Freigabe-Nr. nennen (letzten Schritt als Korrektur öffnen) – ein Satz | 2 | leicht | niedrig | bestätigt |
| 196 | Langfassung: Zwischenschritte eines Rücksprungs zwischen die Durchläufe statt ans Ende (`langSchritte`, bisher so gewollt) | 2 | mittel | mittel | Wunsch |
| 197 | Erneute Bearbeitung zählt ohne Wahl beim Planer: im README nennen; Ursache wählbar machen erst nach Frage 29 | 3 | leicht (Satz), mittel (Wahl) | mittel | bestätigt |
| 198 | Nachlesen: eingefügte und wieder geöffnete Schritte in der Chronik, Freigabe-Nr. in „Indexstände“, neuer Index eines mitlaufenden Plans im Protokoll des Verzeichnislaufs | 2 | leicht bis mittel | niedrig | Wunsch |
| 199 | Kleines: Reihenfolge der Marken im Terminnachweis (nur Ausgabe, nicht `verzugVerteilen`); Planname in der Fristenliste öffnet den Planlauf; „+1“ auch bei derselben Person; „Beendet den Zweig“ und „Zweig beenden“ nebeneinander | 1 | leicht | niedrig | bestätigt |
| 200 | Rückfrage „Eingang der Nachfolger ebenfalls anpassen?“: Doppeltes oder gehaltenes Enter auf „Speichern“ antwortet „Nein“; Fokus und `event.repeat` regeln, dazu die offene Rückfrage zurücksetzen, wenn die Folgen entfallen (`SchrittDialog`) | 3 | leicht | niedrig | Abnahme Runde 22, schon vorher so |
| 201 | Wiedereingang geht noch auf zwei Wegen verloren: nach „Workflow ändern …“ mit übernommenen Schritten (der neue Lauf hat keine Historie) und an einem danach eingefügten Schritt, wenn der Schritt davor als Korrektur geöffnet wird | 3 | mittel | mittel | Abnahme Runde 22, schon vorher so |
| 202 | Erledigte Schritte, bei denen vor Runde 22 eine Person gewählt wurde: Der Schritt nennt weiter die alte, und dieselbe noch einmal zu wählen gilt nicht als Änderung (Umweg über „– laut Funktion –“). Dazu „folgt wieder der Besetzung: …“ im Protokoll, obwohl die Funktion unbesetzt ist. Mit Nr. 183 | 2 | leicht | niedrig | Abnahme Runde 22 |
| 203 | „Workflow ändern …“ nennt allein geänderten Nachweis oder allein geändertes Anliegen nicht, ebenso einen eingefügten Schritt, der dem folgenden gleicht (`domain/neustart.ts`); der Schlusssatz des Hinweises erwähnt Art, Nachweis und Anliegen nicht | 1 | mittel | niedrig | Abnahme Runde 22 |
| 206 | Terminnachweis, Randfälle mit Rest „Nicht erklärt“: Block am Anfang des Laufs und geänderte freie Tage (etwa 1 von 1.000 Zufallsläufen). Ein halb erledigter, zurückgesetzter Block gilt als „früher fertig als geplant“ (dadurch verliert auch eine Zuordnung von Hand ihre Wirkung) | 2 | schwer | hoch | Abnahme Runde 23, schon vorher so |
| 210 | „Aktueller Stand“: Liegen Eingang PLM, Rücksprung und erneute Vorlage am selben Tag und wird dann ein Schritt übersprungen, steht bis zum nächsten erledigten Schritt wieder „Eingang PLM“ | 1 | mittel | mittel | Abnahme Runde 24, schon vorher so |
| 213 | „Schritte erledigen …“ für beide Zweige zugleich: Beide tragen denselben Zeitpunkt, „Aktueller Stand“ nennt dann den Zweig weiter hinten („Prüfstatik“) – ein „Nein“ im anderen bleibt verdeckt (`domain/uebersicht.ts`) | 2 | leicht | mittel | Abnahme Runde 25 |
| 214 | Workflow-Editor, Kleinigkeiten: Die Ablehnung beim Verschieben nennt weder den Block noch einen Ausweg; bei 400 px verdeckt die Kurzmeldung die Verschiebeknöpfe, gleiche Meldungen stapeln sich | 2 | leicht | niedrig | Abnahme Runde 25 |
| 216 | „Aktueller Stand“, Randfälle im parallelen Block: Ein Durchlauf aus einem früheren Blockdurchgang gilt nach einem rückdatierten Nachtrag im anderen Zweig wieder als Stand (Ist vor dem eigenen Eingang; in den Standard-Workflows nicht aufgetreten); bei drei Zweigen mit zwei „Nein“ am selben Tag der falsche der beiden (`wiedereingangsStand` in `domain/uebersicht.ts`) | 1 | mittel | mittel | Abnahme Runde 25 |
| 217 | Workflow-Editor: Zielt ein Ausstieg auf einen Schritt mitten im folgenden Block, führt er am dazwischen eingeschobenen Schritt still vorbei; ebenso fällt der erste Schritt eines Zweigs heraus, wenn der erste Schritt des Workflows hinter diesen Block geschoben wird (`hinterBlockSetzen` in `domain/workflowGraph.ts`). Der Hinweis zum Anschluss kann auch wegen eines unerreichbaren Blocks erscheinen; Verschieben wird bei Block und Schleife im Standardverlauf manchmal abgelehnt, obwohl es die Schleife lösen würde | 2 | schwer | mittel | Abnahme Runde 25, schon vorher so |
| 218 | Planlaufliste: Der Pfeil an einem abgebrochenen Verzeichnislauf klappt auch das aktuelle Verzeichnis weiter oben auf (und umgekehrt), die Liste verschiebt sich – je Zeile getrennt merken | 2 | leicht | niedrig | Abnahme Runde 26, schon vorher so |
| 219 | Terminnachweis, Kleinigkeiten: Ein Doppelklick auf „Zuordnen …“ öffnet und schließt den Dialog sofort wieder (`klickDanebenSchliesst`); „Ursache der Nacharbeit“ und das Protokoll im PDF nennen gleichnamige Schritte beider Zweige ohne Funktion | 2 | leicht | niedrig | Abnahme Runde 26, schon vorher so |
| 220 | Neuer Index, Kleinigkeiten: Ein leeres Feld meldet „Bitte Index angeben.“ noch als Kurzmeldung statt am Feld; unter der Meldung „gilt schon“ steht weiter „Der Eintrag erhält …“ | 1 | leicht | niedrig | Abnahme Runde 26 |
| 222 | Hinweis „Geändert: …“ kürzt nach fünf Angaben, der Rest ist nirgends nachzulesen; Fristen fallen als Erste heraus. Alle nennen (aufklappbar) oder Fristen nach vorn | 2 | leicht | niedrig | Abnahme Runde 27 |
| 223 | `PlanRun.workflowStand` steht an jedem Lauf (2,4 bis 4,7 KB, im Schnitt 16 % mehr): gleiche Stände gemeinsam ablegen. Braucht eine neue `DATEN_VERSION` und den Abgleich | 2 | schwer | mittel | Abnahme Runde 27 |
| 224 | Abweichung vom Workflow, Randfälle: Beim Anlegen allein geänderte Antworten, Ziele oder Nachweise gelten nicht als Abweichung; ein zurückbenannter Schritt behält das Kennzeichen (für `vorlageMitProjektnamen` nötig); fällt ein Schritt durch ein umgelenktes Ziel aus dem Verlauf, trägt keiner das Kennzeichen; wird einer von zwei Zweigen herausgelöst, trägt es auch der unveränderte Nachbar | 1 | mittel | mittel | Abnahme Runde 27, schon vorher so |
| 225 | Terminnachweis: Bei Frist 0 und einem Eingang an einem arbeitsfreien Tag stehen 1 Tag Übergabelücke und 1 Tag Zeitgewinn nebeneinander | 2 | mittel | mittel | Runde 28, schon vorher so |
| 226 | „Abgeschlossen am“ in den Index-Ständen und in der Planliste ist das späteste Ist, im Kopf des Planlaufs das Ende laut Terminnachweis – verschieden, wenn der Eingang des letzten Schritts nach allen Ist liegt (nur mit einem Eingang von Hand). Eine gemeinsame Funktion | 1 | leicht | niedrig | Runde 28 |
| 227 | Ist vor dem Eingang: Planlauf und Langfassung zählen „… vor dem Soll“ ab dem Ist, der Terminnachweis ab dem Eingang (etwa −12 und −10 Arbeitstage) – ein Halbsatz in der Langfassung oder dieselbe Zählung | 2 | leicht | niedrig | Abnahme Runde 28 |
| 228 | Soll von Hand vor dem Eingang: Mit einem Ist vor dem Eingang zählt das Soll frühestens am Eingang, mit einem Ist am Eingang nicht – die Fristüberschreitung springt von 0 auf alle Tage. Für erledigte Schritte dieselbe Regel wie für offene; am ersten Schritt trägt die Anhebung kaum, er wartet auf keinen Vorgänger | 2 | mittel | mittel | Abnahme Runde 28 |
| 229 | „Workflow ändern …“ nennt einen beim Anlegen entfernten Schritt nicht, wenn der Workflow ihn inzwischen umbenannt hat – `workflowAenderungen` kennt den neuen Namen | 1 | leicht | niedrig | Abnahme Runde 28 |
| 230 | Terminnachweis: Beginnt ein Lauf mit einem parallelen Block und wurde das Eingang Soll nachträglich geändert, bleibt teils ein Rest „Nicht erklärt“ (33 von 1.500 Zufallsläufen, −1 bis 6 Arbeitstage) | 3 | schwer | mittel | Runde 28, schon vorher so |
| 231 | Kopf des Planlaufs, Zusatz „ · „…“ Ist …“ unter „Abgeschlossen am“ fehlt auch, wenn der Vorgänger sein Ist am Ende hat: nur unterdrücken, wenn das andere Ist zu einem parallelen letzten Schritt gehört (`endeZusatz`) | 1 | leicht | niedrig | Abnahme Runde 28 |
| 232 | „Eingang vor dem Abschluss von „…““ nennt in zwei seltenen Fällen den falschen Vorgänger: erster Schritt eines Blocks am Laufbeginn, der nach seinem Folgeschritt endet; im abgebrochenen Lauf einen nie ausgeführten Schritt mit „voraussichtlich“ (`vorAbschlussText`) | 1 | mittel | niedrig | Abnahme Runde 28 |

Weitere Ideen aus einer früheren Durchsicht stehen in `docs/OPTIMIERUNG.md` (nicht neu geprüft).

## Verworfen

Nicht erneut melden.

* „Besetzte Funktionen“: Der Stift öffnet die Funktion, ein Klick auf die Zeile die Besetzung – so gewollt und im README beschrieben (Runde 20).

## Schwerpunkte

Reihum, der am längsten zurückliegende zuerst. „Zuletzt“ nennt die Runde.

| Schwerpunkt | Zuletzt |
| --- | --- |
| Planlauf bearbeiten: Schritte, Rücksprung, neuer Index | 22 |
| Pläne und Planverzeichnisse: Listen, Import, Sammelaktionen | 3 |
| Übersicht, Fristen und Erinnerungen, E-Mails | 5 |
| Projekt anlegen, Funktionen und Beteiligte | 20 |
| Terminnachweis, Terminrechner, Prognose | 9 |
| Workflows und Workflow-Editor | 14 |
| Pflichtenheft und Plancodierung | 16 |
| Export, Druck, Prüfbericht, Sicherung und Abgleich | 17 |
