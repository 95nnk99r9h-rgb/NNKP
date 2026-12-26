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

## Offen

Schwierigkeit und Risiko nach der Einstufung in Runde 1. Pfade ab `src/bereiche/planlauf/`.

| Nr. | Punkt | Nutzen | Schwierigkeit | Risiko | Stand |
| --- | --- | --- | --- | --- | --- |
| 1 | Neues Projekt: Leerzustand „Noch kein Planlauf“ bietet keinen Knopf zum Anlegen; der Umschalter „+ Pläne & Verzeichnisse“ daneben sieht wie einer aus. Knopf zur Planliste, Umschalter ohne „+“ (`pages/projekt/Uebersicht.tsx`) | 3 | leicht | niedrig | bestätigt |
| 2 | Planlauf: Von „Person: nicht zugeordnet“ führt kein Weg zum Reiter „Funktion“. Nur ein Verweis im Planlauf, keine Hinweise in der Planlaufliste (auf Wunsch entfernt, N-4) | 2 | leicht | niedrig | bestätigt, nach Nr. 7 |
| 3 | Excel-Import: Personenwechsel gibt auch anstehende Schritte weiter, ohne Zahl und ohne den Haken „Anstehende Schritte bei … lassen“ (`pages/projekt/RollenImport.tsx`; braucht eine Store-Aktion mit einem `mutate`) | 4 | schwer | mittel | bestätigt, mit Nr. 4 |
| 4 | Excel-Import: gleicher Name mit neuer E-Mail legt ohne klaren Hinweis eine zweite Person an. Wahl „Neue Person“ (Vorgabe) oder „Dieselbe Person – E-Mail ersetzen“, je E-Mail gemerkt | 3 | mittel | mittel | bestätigt |
| 5 | Ungültige E-Mail-Adressen fallen nirgends auf. Hinweis ohne Sperre im Personendialog, im Import und in den E-Mail-Dialogen | 3 | mittel | niedrig | bestätigt |
| 6 | Zweites Projekt mit derselben Projektnummer ohne Hinweis (`pages/Projekte.tsx`); keine Sperre | 2 | leicht | niedrig | bestätigt |
| 7 | „Lücken der Zuständigkeit“ nennt bei Plänen ohne Gewerk nicht die Ursache und führt zum Anlegen einer übergreifenden Funktion. Hauptweg „Gewerk eintragen …“ (`pages/projekt/RollenFunktionen.tsx`); das Einspringen der übergreifenden Funktion bleibt | 3 | mittel | niedrig | bestätigt |
| 8 | Richtige Person, falsche Funktion: im Dialog der Zeile kein Weg zur Korrektur | 2 | leicht (Hinweis), mittel (Wechsel) | niedrig | bestätigt |
| 9 | Kurzmeldung verdeckt bei offenem Dialog die Knöpfe und fängt Klicks ab, bei 400 px „Speichern“ (`src/shared/global.css`, alle Bereiche) | 3 | schwer (gemeinsam) | mittel | bestätigt, mit Nr. 10 |
| 10 | Beschriftungen sind nicht mit ihren Feldern verbunden (`Field` in `src/shared/ui.tsx`, alle Bereiche); nicht pauschal in ein `<label>` hüllen | 3 | schwer (gemeinsam) | mittel | bestätigt |
| 11 | Enter in „Neues Projekt“ tut nichts (`beiEnter`) | 2 | leicht | niedrig | bestätigt |
| 12 | Neues Projekt: Unterzeile „0 Funktionen“ nach „die Funktionen wurden übernommen“ – besser „noch keine besetzt“ | 1 | leicht | niedrig | bestätigt |
| 13 | Umbenannte Funktion mit nur einem Schritt, dessen Frist im Lauf angepasst ist: Der Neustart setzt den alten Namen ohne Person (`gegenstueck` in `domain/bestand.ts`). Führt das Projekt den alten Namen nicht mehr, auch einen abweichenden Schritt als Beleg zulassen – entfällt, wenn Frage 2 bejaht wird | 2 | mittel | niedrig | aus der Code-Abnahme Runde 1 |
| 14 | SharePoint-Link: „Plan.pdf“ gilt als Webadresse; Leerzeichen im Pfad brechen den Link in der E-Mail ab (`domain/kontaktangaben.ts`) | 1 | leicht | niedrig | aus der Code-Abnahme Runde 1 |
| 15 | „E-Mail-Regeln in laufende Planläufe übernehmen“ lässt umbenannte Funktionen womöglich aus (`mailRegelnUebernehmen`) | – | – | – | zu prüfen |

Weitere Ideen aus einer früheren Durchsicht stehen in `docs/OPTIMIERUNG.md` (nicht neu geprüft).

## Verworfen

Nicht erneut melden.

## Schwerpunkte

Reihum, der am längsten zurückliegende zuerst. „Zuletzt“ nennt die Runde.

| Schwerpunkt | Zuletzt |
| --- | --- |
| Planlauf bearbeiten: Schritte, Rücksprung, neuer Index | – |
| Pläne und Planverzeichnisse: Listen, Import, Sammelaktionen | – |
| Übersicht, Fristen und Erinnerungen, E-Mails | – |
| Projekt anlegen, Funktionen und Beteiligte | 1 |
| Terminnachweis, Terminrechner, Prognose | – |
| Workflows und Workflow-Editor | – |
| Pflichtenheft und Plancodierung | – |
| Export, Druck, Prüfbericht, Sicherung und Abgleich | – |
