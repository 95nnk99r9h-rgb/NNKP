# Verbesserungen im Planlaufmanagement – Protokoll der Runden

Neueste Runde oben. Je Runde: Datum, Schwerpunkt, Befunde (gemeldet / bestätigt), umgesetzte Punkte
mit den Noten der beiden Abnahmen, Zurückgenommenes mit Grund, Pull Request.

## Runde 28 – 30.12.2026

**Schwerpunkt:** Terminnachweis bei einem Ist vor dem Eingang. Keine neuen Tests – umgesetzt sind Nr. 39 und 221.

| Umgesetzt | Code | Nutzer |
| --- | --- | --- |
| Terminnachweis: Liegt das Ist eines erledigten Schritts vor seinem Eingang, zählt er ab dem Eingang – kein erfundener Verzug mit gleich großem Zeitgewinn daneben, der Planlauf endet frühestens am Eingang des letzten Schritts. Ein Eingang vor dem Abschluss davor heißt jetzt auch so (bisher „später“) | 4 | 4 |
| „Workflow ändern …“ und „Auf aktuelle Fassung umstellen …“ nennen beim Anlegen entfernte Schritte, die wieder im Ablauf stehen | 5 | 5 |

**Nachgebessert:** einmal (zuerst Code 3, zwei sperrende Mängel): Die Verspätung gegenüber einem nachgetragenen Eingang Soll
verschwand, und der falsche Satz „Eingang später als …“ kam an neue Stellen.

**Folge:** Zahlen je Seite ändern sich nur an Planläufen mit einem Ist vor dem Eingang; ihr Gesamtverzug nur, wenn ein solcher
Schritt das Ende bestimmt.

**Zurückgenommen:** nichts. **Offen:** Backlog Nr. 225 bis 232 neu.

## Runde 27 – 30.12.2026

**Schwerpunkt:** Abweichungen vom Workflow. Keine neuen Tests – umgesetzt sind Nr. 19, 113 und 193.

| Umgesetzt | Code | Nutzer |
| --- | --- | --- |
| „Der Workflow wurde … geändert“ erscheint nur noch, wenn das stimmt, und nennt die Änderung, auch geänderte Fristen: Ein Planlauf hält beim Start fest, wie sein Workflow lautete. Gezählt werden nur wirklich abweichende Schritte, entfernte stehen beim Namen | 5 | 5 |
| „Schritt einfügen“ kennzeichnet den Schritt davor nicht mehr als Abweichung; Hinweis, wenn ohne Funktion niemand zuständig ist | 5 | 5 |

**Nachgebessert:** einmal (zuerst Code 3, sperrend): Ein beim Anlegen aus dem parallelen Block in den Standardverlauf geholter
Schritt blieb ohne Kennzeichen, obwohl er das geplante Ende verschiebt.

**Grenze:** Vor dieser Runde begonnene Planläufe haben keinen festgehaltenen Workflow. Dort meldet KaPlan nur, was der Lauf selbst
belegt – kein falscher Alarm mehr, dafür bleibt manche Änderung unerwähnt.

**Zurückgenommen:** nichts. **Offen:** Backlog Nr. 221 bis 224 neu.

## Runde 26 – 30.12.2026

**Schwerpunkt:** kleine Verbesserungen. Keine neuen Tests – umgesetzt sind vier Punkte aus Runde 23 bis 25.

| Umgesetzt | Code | Nutzer |
| --- | --- | --- |
| Terminnachweis: „Verzug zuordnen“ nennt die Reihenfolge, in der abgezogen wird; bei erneuter Bearbeitung nach einem parallelen Block steht der wahre Grund, warum Tage nicht zählen, statt „durch Puffer aufgefangen“; gleichnamige Schritte beider Zweige tragen ihre Funktion | 5 | 5 |
| Planlaufliste unter „Abgebrochen“: Ein herausgelöster Plan ist als heutiger Stand gekennzeichnet und führt zu seinem eigenen Planlauf; frühere Läufe aufgeteilter Verzeichnisse stehen jetzt dort | 5 | 5 |
| Neuer Index: „gilt schon“ steht am Feld und verdeckt den Startknopf nicht mehr; Hinweis am mitlaufenden Plan, Beispiel ohne bisherigen Index | 5 | 5 |

**Nachgebessert:** der Terminnachweis einmal (zuerst Code 3, sperrend): „lief parallel“ stand in seltenen Fällen auch da, wo nichts
parallel lief, etwa nach nachträglich eingetragenen freien Tagen. Dazu Texte im Export-Dialog, die der Liste widersprachen.

**Zurückgenommen:** nichts. **Offen:** Backlog Nr. 218 bis 220 neu.

## Runde 25 – 30.12.2026

**Schwerpunkt:** parallele Blöcke. Keine neuen Tests – umgesetzt sind drei Punkte aus Runde 23 und 24.

| Umgesetzt | Code | Nutzer |
| --- | --- | --- |
| Workflow-Editor: Wird ein Schritt direkt hinter einem parallelen Block verschoben oder entfernt, geht es dahinter mit dem richtigen Schritt weiter. Bisher rutschten Nacharbeitsschritte still in den Regelablauf (62 → 72 Arbeitstage) oder Schritte fielen heraus. Geht es nicht, sagt der Editor es | 4 | 5 |
| Terminnachweis: „Zuordnung aufheben“ an der Warnung, wenn ein Schritt keinen Verzug mehr zählt und die Zuordnung von Hand damit ohne Wirkung ist | 4 | 5 |
| „Aktueller Stand“ im parallelen Block: Am selben Tag gilt der zuletzt als erledigt eingetragene Schritt – ein „Nein“ in der Fachprüfung bleibt nicht mehr hinter der Prüfstatik verdeckt | 4 | 5 |

**Nachgebessert:** alle drei einmal (zuerst Code 3, sperrend). Ein mit früherem Ist nachgetragener Schritt verdrängte den neueren
Stand des anderen Zweigs; eine gehaltene Eingabetaste hob mehrere Zuordnungen auf, und an offenen Schritten stand das
voraussichtliche Ende als „Ist“; der Editor lehnte auch in Workflows ohne Block mit einer Schleife ab.

**Zurückgenommen:** nichts. **Offen:** Backlog Nr. 213 bis 217 neu.

## Runde 24 – 30.12.2026

**Schwerpunkt:** „Aktueller Stand“ und neuer Index. Keine neuen Tests – umgesetzt sind vier Punkte aus Runde 22 und 23.

| Umgesetzt | Code | Nutzer |
| --- | --- | --- |
| „Aktueller Stand“ nennt eine Antwort, die zu Nacharbeit führt („BVB-Freigabe: Nein“) – in Planlaufliste, Kurz- und Langfassung | 4 | 4 |
| „Aktueller Stand“ bei Ablehnung und erneuter Vorlage am selben Tag: „Erneute Vorlage von Planer“ statt „Eingang PLM“ | 5 | 4 |
| Abgelöster Lauf eines Planverzeichnisses: Index und Lauf der Pläne sind als heutiger Stand gekennzeichnet, dazu steht dort, welche Pläne zur damaligen Ausgabe gehörten | 5 | 4 |
| Neuer Index: Derselbe Index in anderer Schreibweise („b“ statt „B“) startet keinen neuen Planlauf mehr, im Eintragsdialog gilt er als Berichtigung; ein niedrigerer bekommt einen Hinweis, das Feld ein passendes Beispiel | 5 | 5 |

**Nachgebessert:** „Aktueller Stand“ zweimal (zuerst Code 3, dann noch einmal 3, beide sperrend): Nach einem übersprungenen
Schritt stand ein Schritt aus dem Durchlauf vor der Ablehnung dort, in sehr seltenen Fällen auch ein „Nein“, das längst durch
ein „Ja“ überholt war.

**Zurückgenommen:** nichts. **Offen:** Backlog Nr. 209 bis 212 neu.

## Runde 23 – 30.12.2026

**Schwerpunkt:** erneute Bearbeitung nach dem Blockende. Keine neuen Tests – umgesetzt sind zwei Punkte aus Runde 22.

| Umgesetzt | Code | Nutzer |
| --- | --- | --- |
| Terminnachweis: Wird ein Schritt eines parallelen Blocks erneut bearbeitet, nachdem es dahinter schon weiterging, stehen die Verzugstage bei der richtigen Seite, und es entsteht kein scheinbarer Zeitgewinn mehr. Der Gesamtverzug ändert sich nicht | 4 | 4 |
| „Aktueller Stand“ nennt nach einer erneuten Bearbeitung keinen Schritt mehr, der hinter dem anstehenden liegt | 5 | 5 |

**Nachgebessert:** Der Terminnachweis einmal (zuerst Code 3 und Nutzer 3, beide sperrend): Eine Nacharbeit vor dem Block, die
in der Liste dahinter steht, galt am selben Tag als Fortschritt hinter dem Block; und bei zwei kurz nacheinander wieder
geöffneten Zweigen verschwand die Wartezeit davor und zählte beim Planer.

**Hinweis:** Vorhandene Terminnachweise solcher Planläufe zeigen jetzt andere Tage je Seite als vorher.

**Zurückgenommen:** nichts. **Offen:** Backlog Nr. 204 bis 208 neu.

## Runde 22 – 29.12.2026

**Schwerpunkt:** Planlauf bearbeiten – Schritte, Rücksprung, neuer Index.

**Befunde:** 27 gemeldet, mehrere davon doppelt. Keiner ganz verworfen: zwei stimmen nur teilweise, fünf betreffen
dokumentiertes oder gewolltes Verhalten, die übrigen sind bestätigt.

| Umgesetzt | Code | Nutzer |
| --- | --- | --- |
| „Wieder öffnen“: Eine Korrektur ist nicht mehr möglich, wenn ein nachfolgender Schritt nach einem Rücksprung neu eingegangen ist – sein Eingang ging sonst verloren, und der Planlauf zeigte falschen Verzug | 4 | 5 |
| „Schritt anpassen“: Ein berichtigtes Ist oder ein berichtigter Eingang zieht nach Rückfrage alle Eingänge nach, die sich danach richten, auch über mehrere Schritte und parallele Zweige | 5 | 5 |
| „Schritt anpassen“: Eine andere Person oder Funktion an einem erledigten Schritt steht jetzt auch in Planlauf, Export und Terminnachweis | 4 | 4 |
| „Workflow ändern …“ nennt vorher, welche eigenen Anpassungen der neue Planlauf nicht übernimmt | 4 | 5 |

**Nachgebessert:** Person und Funktion am erledigten Schritt einmal (zuerst Code 2, sperrend): „Schritt anpassen“ schrieb an
offenen Schritten überzählige Werte in den Bestand. Beim Neustart kamen Art, Nachweis und Anliegen dazu (zuerst Nutzer 4).

**Zurückgenommen:** nichts. **Offen:** Backlog Nr. 188 bis 203 neu, Fragen 29 und 30 neu.

## Runde 21 – 29.12.2026

**Schwerpunkt:** bestätigte Punkte aus dem Backlog. Keine neuen Tests – umgesetzt sind drei Punkte aus Runde 20.

| Umgesetzt | Code | Nutzer |
| --- | --- | --- |
| Importe: Die Vorschau nennt Zeilen ohne Namen bzw. ohne Codierung und Titel mit Zeilennummer und Angabe, statt sie still wegzulassen | 5 | 5 |
| Fristenliste: Die letzte E-Mail nennt ihren Empfänger, wenn sie nicht an die Person ging, bei der der Schritt jetzt liegt | 4 | 5 |
| „Projekt bearbeiten“ weist darauf hin, dass die Projektnummer schon zu einem Projekt eines anderen Bereichs gehört | 4 | 4 |

**Nachgebessert:** Die Fristenliste einmal (zuerst Code 3): Übergabe- und Freigabemails nannten den bisherigen
Empfänger zunächst nicht.

**Zurückgenommen:** nichts. **Offen:** Backlog Nr. 184 neu.

## Runde 20 – 29.12.2026

**Schwerpunkt:** Projekt anlegen, Funktionen und Beteiligte.

**Befunde:** 28 gemeldet, drei davon doppelt. Keiner ganz verworfen: vier sind gewolltes Verhalten, vier stimmen nur teilweise, die übrigen sind bestätigt.

| Umgesetzt | Code | Nutzer |
| --- | --- | --- |
| „Person ersetzen“ nennt von Hand zugewiesene offene Schritte und übergibt sie auf Wunsch; „Funktion löschen?“ und „Person löschen?“ nennen, wie viele Schritte betroffen sind und wer sie danach hat; Kürzel neuer Funktionen aus dem Katalog | 4 | 5 |
| Abgleich: „Ganzes Projekt wiederherstellen“ holt ein gelöschtes Projekt vollständig zurück, eine Teilauswahl nennt, was fehlt; „Projekt löschen?“ mit Zahlen und Sicherung | 4 | 5 |
| Leerzustand „Noch kein Planlauf“ führt in die Planliste | 5 | 4 |

**Nachgebessert:** nur Kleinigkeiten aus den Abnahmen – zwei missverständliche Sätze und das Kürzel, wenn man es an einer
selbst angelegten Funktion leert.

**Zurückgenommen:** nichts. **Offen:** Backlog Nr. 167 bis 183 neu, Fragen 24 bis 28 neu.

## Runde 19 – 29.12.2026

**Schwerpunkt:** Abgleich mit einer Sicherung, Terminmatrix und Kopie eines Projekts. Keine neuen Tests – umgesetzt sind drei bestätigte Punkte aus Runde 17.

| Umgesetzt | Code | Nutzer |
| --- | --- | --- |
| Abgleich: Umbenannte Funktionen und die Einträge, die sie nennen, weisen aufeinander hin; die Kurzmeldung zählt offene Schritte, die ihre Person verloren haben; „Nichts zu übernehmen“, wenn nur der Bestand mehr führt | 5 | 5 |
| Terminmatrix: Soll-Termine sind echte Excel-Daten, Überfälliges steht rot | 4 | 5 |
| Kopie eines Projekts: Das Pflichtenheft kennt die Workflows und Personen der Kopie und meldet keine falschen Änderungen; der eigene Kontakt eines nicht markierten Projekts geht mit | 5 | 5 |

**Nachgebessert:** Einmal. Die Kopie eines nicht markierten Projekts verlor den eigenen Kontakt (Noten nacheinander: Code
5, 5; Nutzer 3, 5); dazu ein Hinweistext, der beim Tausch zweier Namen nicht stimmte (Code 4, 5).

**Zurückgenommen:** nichts. **Offen:** Backlog Nr. 162 bis 164 neu.

## Runde 18 – 29.12.2026

**Schwerpunkt:** Sicherung einspielen und Prüfbericht. Keine neuen Tests – umgesetzt sind zwei bestätigte Punkte aus Runde 17.

| Umgesetzt | Code | Nutzer |
| --- | --- | --- |
| „Alles ersetzen“ stellt den Stand der Sicherung her, in allen drei Bereichen; für geteilte Projekte gilt weiter der gemeinsame Stand. Der Dialog nennt jüngste Änderung, entfallende und geteilte Projekte | 5 | 5 |
| Prüfbericht: Hinweise bei übersprungenen Prüfpunkten, bei einer erneuten Vorlage vor dem Prüftag und bei „0 von … mangelhaft“; „Ausgabe“ am Planverzeichnis | 5 | 4 |

**Nachgebessert:** Zweimal, nur der Dialog zu „Alles ersetzen“ (Noten nacheinander: Code 3, 3, 5; Nutzer 5, 3, 5). Zuerst
versprach er für geteilte Projekte zu viel; die Korrektur verschwieg dann ein entfallendes Projekt, wenn zwei dieselbe
Nummer tragen.

**Zurückgenommen:** nichts. **Offen:** Backlog Nr. 160 und 161 neu.

## Runde 17 – 29.12.2026

**Schwerpunkt:** Export, Druck, Prüfbericht, Sicherung und Abgleich (zum ersten Mal getestet).

**Befunde:** 26 gemeldet; 22 bestätigt, davon einer gewollt, drei nur teilweise, einer weitgehend verworfen.

| Umgesetzt | Code | Nutzer |
| --- | --- | --- |
| Abgleich mit einer Sicherung verliert nichts still: Jede Änderung ist genannt, vor einem Verlust fragt KaPlan nach; ein Pflichtenheft, das der Sicherung fehlt, bleibt; eine Funktion bekommt keine zweite Person | 4 | 5 |
| PDF: Logo auf Prüfbericht und Pflichtenheft auch ohne „Hintergrundgrafiken“, sprechende Dateinamen für Export und Terminrechner, richtige Fristregel im Fuß | 5 | 5 |

**Nachgebessert:** Einmal, der Abgleich (zuerst 3 und 3): Die Rückfrage nannte nur einen Teil dessen, was ersetzt
wird, und ein neues Verzeichnis überschrieb einen vorhandenen Plan ohne Angabe. Nach der zweiten Abnahme noch eine
Bedingung der Vorwahl ergänzt (Kleinigkeit der Code-Abnahme).

**Zurückgenommen:** nichts. **Offen:** Backlog Nr. 146 bis 159 neu, Fragen 22 und 23 neu. „Alles ersetzen“ (Nr. 146)
ist für Runde 18 vorgesehen.

## Runde 16 – 28.12.2026

**Schwerpunkt:** Pflichtenheft, zweiter Teil (aus dem Backlog, ohne neue Tests).

**Befunde:** keine neuen Tests; umgesetzt sind bestätigte Punkte aus Runde 15 (Nr. 126 bis 128).

| Umgesetzt | Code | Nutzer |
| --- | --- | --- |
| Umbenannte Funktion: Person, eigene Zeilenbezeichnung, „Freigegeben“ und der Platzhalter der Projektleitung bleiben; der Änderungsindex meldet sie nicht mehr als entfallen | 4 | 5 |
| Kapitel gehen beim Verschieben, Entfernen und Zurückholen mit ihren Unterkapiteln; die Rückfrage sagt, was mit ihnen geschieht und was verloren geht | 5 | 5 |
| Prüfliste nennt Kapitel ohne Text und verwendete Workflows, die in der Anlage fehlen | 5 | 5 |

**Nachgebessert:** Einmal, das Umbenennen (zuerst Code 3): Trug ein anderes Gewerk die neue Bezeichnung schon, kamen
dessen Personen mit ins Kapitel. Dazu das Zurückholen einzelner Kapitel und der Tastaturfokus nach dem Entfernen.

**Zurückgenommen:** nichts. **Offen:** Backlog Nr. 140 bis 143 neu.

## Runde 15 – 28.12.2026

**Schwerpunkt:** Pflichtenheft und Plancodierung.

**Befunde:** 30 gemeldet, zusammengefasst 25 Punkte; keiner ganz verworfen, vier nur teilweise bestätigt, drei
verhalten sich wie dokumentiert oder gewollt.

| Umgesetzt | Code | Nutzer |
| --- | --- | --- |
| Pflichtenheft: Sprünge aus der Prüfliste treffen ihr Ziel und schieben die Oberfläche nicht mehr weg; neue Kapitel und Ansprechpartner erscheinen im Bild und an der richtigen Stelle | 5 | 5 |
| Änderungsindex: Ist ein Kapitel umbenannt und sein Text geändert, stehen beide Änderungen darin; ein Klick neben den Dialog der Ausgabe verwirft nichts mehr | 5 | 5 |
| Vorschau nach Änderungen als „Entwurf“, oben die geltende Ausgabe mit der Zahl der Änderungen; „Aufgestellt“ nennt den Ersteller | 5 | 5 |
| Druckbild: Tabellenköpfe auf jeder Seite, Fettdruck über mehrere Zeilen, alle Strecken im Kopf der Anlagen; die Prüfliste meldet unbekannte Platzhalter | 5 | 5 |

**Nachgebessert:** Einmal, die Sprünge (zuerst Code 3): Mit einem offenen Kapitel darüber lag das Ziel weit außerhalb
des Bilds. Dazu Kleinigkeiten am Fettdruck.

**Zurückgenommen:** nichts. **Offen:** Backlog Nr. 126 bis 139 neu, Fragen 17 bis 21 neu, Frage 6 ergänzt.

## Runde 14 – 28.12.2026

**Schwerpunkt:** Workflow-Editor, Workflow eines laufenden Planlaufs ändern (aus dem Backlog, ohne neue Tests).

**Befunde:** keine neuen Tests; umgesetzt sind bestätigte Punkte aus Runde 13.

| Umgesetzt | Code | Nutzer |
| --- | --- | --- |
| Workflow-Editor: Das Menü „Schritt hinzufügen“ bleibt im Bild, Ablaufbild und Tastaturfokus folgen dem gewählten Schritt | 5 | 4 |
| „Workflow ändern …“: Der Dialog nennt bisheriges und neues geplantes Ende, sagt, wo verbleibender Verzug steht, und danach, welche Schritte niemanden haben | 5 | 5 |

**Nachgebessert:** Beide einmal: ein falscher Satz zum Verzug und ein Menü, das beim weichen Rollen gleich
wieder schloss.

**Zurückgenommen:** „zurück zu …“ beim Erledigen nur bei einem Weg, der wirklich zurückführt (Nr. 120): Nach zwei
Nachbesserungen kündigte der Dialog in „VVBau mit Prüfstatik“ einen Weg nach vorn als „zurück zu …“ an.

**Offen:** Backlog Nr. 124 und 125 neu, Nr. 120 mit neuem Ansatz.

## Runde 13 – 27.12.2026

**Schwerpunkt:** Workflows und Workflow-Editor.

**Befunde:** 26 gemeldet, 25 ganz oder teilweise bestätigt, einer nicht nachgestellt.

| Umgesetzt | Code | Nutzer |
| --- | --- | --- |
| Gleichnamige Projektvarianten: überall mit „(Projektvariante)“ gekennzeichnet; der Import der Planliste bleibt bei einem neuen Index beim Workflow des bisherigen Planlaufs, statt still zum übergreifenden zu wechseln | 5 | 4 |
| Workflow-Editor: Hinweise auf Wege, die meist ein Versehen sind – Nacharbeit ohne eigenes Ziel, übersprungene Schritte, E-Mail ohne Empfänger; sie sperren nichts | 4 | 5 |
| Workflow-Editor: „Zurück“ des Browsers und Neuladen verwerfen Änderungen nicht mehr ohne Rückfrage | 4 | 5 |

**Nachgebessert:** Die Hinweise einmal (zuerst Code 3): Zwei Ratschläge führten in bestimmten Fällen zum nächsten
Hinweis oder nannten ein Verschieben, das nicht geht.

**Von Hand zu prüfen:** die echte Zurück-Taste und die Wischgeste am Telefon, Firefox und Safari.

**Zurückgenommen:** nichts. **Offen:** Backlog Nr. 111 bis 123 neu, Fragen 15 und 16 neu, Frage 6 ergänzt.

## Runde 12 – 27.12.2026

**Schwerpunkt:** Terminmatrix, freie Tage, Planlauf (aus dem Backlog, ohne neue Tests).

**Befunde:** keine neuen Tests; umgesetzt sind drei bestätigte Punkte aus Runde 9.

| Umgesetzt | Code | Nutzer |
| --- | --- | --- |
| Terminmatrix: Von gleichnamigen Schritten in parallelen Zweigen steht der offene in der Zelle, nicht der erledigte (Nr. 92) | 5 | 5 |
| Einstellungen: Verschiebt das Kreuz an einem freien Eintrag Soll-Termine laufender Planläufe, fragt KaPlan nach und zeigt sie (Nr. 93) | 4 | 5 |
| Planlauf: Die Kennzahl „Verzug gegenüber Basis“ führt zum Terminnachweis (Nr. 99) | 5 | 5 |

**Nachgebessert:** nichts. **Zurückgenommen:** nichts. **Offen:** Backlog Nr. 109 und 110 neu.

## Runde 11 – 27.12.2026

**Schwerpunkt:** Terminnachweis (aus dem Backlog, ohne neue Tests).

**Befunde:** keine neuen gemeldet; umgesetzt sind zwei bestätigte Punkte aus Runde 9.

| Umgesetzt | Code | Nutzer |
| --- | --- | --- |
| Ein später eingefügter Schritt verschiebt den Basisplan nicht mehr: kein falsches „Kalender geändert“ und kein „Nicht erklärt“; vor dem ersten eingefügt zählt er als „Zusätzlicher Schritt“ beim Auftraggeber (Nr. 89) | 4 | 4 |
| Dialog „Verzug zuordnen“: richtige Vorbelegung, Vorschau „Danach: …“, Meldungen am Feld statt still umgerechneter oder verworfener Eingaben (Nr. 91) | 5 | 5 |

**Nachgebessert:** Beide Punkte einmal (Nr. 89 zuerst Code 3): Eine eingefügte Entscheidung, deren „Nein“ nach vorn
springt, rechnete schlechter als vorher. Der Dialog erklärt jetzt, dass eingetragene Tage bei der Seite hinzukommen.

**Wirkung auf vorhandene Planläufe:** Vor dem ersten Schritt eingefügte Schritte stehen nun beim Auftraggeber statt
unter „Nicht erklärt“, auch bei beendeten. Trug man in einer früheren Fassung nach dem Einfügen ein Eingang Soll an
einem freien Tag nach, bleibt das gespeicherte geplante Ende einen Tag zu spät – der Nachweis nennt dann „1
Arbeitstag gewonnen“ statt „Nicht erklärt −1“. Bewusst hingenommen.

**Zurückgenommen:** nichts. **Offen:** Backlog Nr. 106 bis 108 neu.

## Runde 10 – 27.12.2026

**Schwerpunkt:** Terminnachweis (aus dem Backlog, ohne neue Tests).

**Befunde:** keine neuen gemeldet; umgesetzt sind zwei bestätigte Punkte aus Runde 9.

| Umgesetzt | Code | Nutzer |
| --- | --- | --- |
| „Kalender geändert“ rechnet dem Auftraggeber keine freien Tage mehr zu, die zwischen Ist und Soll eines vorzeitig erledigten Schritts liegen; der Zeitgewinn bleibt, wie er beim Erledigen war. Gesamtverzug und Termine unverändert (Nr. 87) | 4 | 5 |
| Terminnachweis in Karte und PDF verständlicher: „… endet n Arbeitstage früher als geplant“, gezählte Zeitgewinne immer sichtbar, nicht gezählte grau und erklärt, Grund einer Zuordnung von Hand beim Posten (Nr. 90) | 5 | 5 |

**Nachgebessert:** Beide Punkte einmal (Nr. 87 zuerst Code 3): Ein früherer Durchlauf des ersten Schritts zeigte in
Planlauf und Langfassung eine andere Abweichung als im Terminnachweis. Bei Nr. 90 blieb ein gezählter Zeitgewinn
versteckt, wenn der Planlauf insgesamt im Verzug ist, und ein Zusatz stimmte nicht in jedem Fall.

**Nicht geheilt:** Was in vorhandenen Planläufen schon falsch zugerechnet ist, bleibt – die freien Tage beim Erledigen
sind dort nicht bekannt.

**Zurückgenommen:** nichts. **Offen:** Backlog Nr. 104 und 105 neu.

## Runde 9 – 27.12.2026

**Schwerpunkt:** Terminnachweis, Terminrechner, Prognose (erstmals getestet, alle drei Tester; Daten-Fassung 24).

**Befunde:** 27 gemeldet, zu 24 zusammengefasst; 21 bestätigt, 3 teilweise, keiner verworfen. Laufende Planläufe
rechnen bis auf Sonderfälle richtig, Planlauf, Nachweis, Exporte und Terminrechner stimmen überein.

| Umgesetzt | Code | Nutzer |
| --- | --- | --- |
| Terminnachweise abgeschlossener, ersetzter und abgebrochener Planläufe bleiben stehen, wenn später freie Tage eingetragen oder entfernt werden; bei abgebrochenen entfällt eine erfundene Zeile „Kalender geändert“ | 4 | 5 |
| „Zuordnen …“ im Terminnachweis nur noch, wo die Zuordnung auch zählt; sonst sagt die Karte, ab wann, und nennt schon Gespeichertes | 5 | 5 |

**Nachgebessert:** Der erste Punkt einmal (zuerst Nutzer 3): Der neue Hinweis im Dialog riet zum Wiederöffnen –
mit dem vorbelegten heutigen Ist hätte das den Nachweis verfälscht. Der Rat ist gestrichen.

**Nebenbei behoben:** Jede neue Daten-Fassung nahm an „Rückmeldung an Planer“ die Wahl „Vorlage automatisch wählen“ zurück.

**Zurückgenommen:** nichts. **Offen:** Backlog Nr. 87 bis 103 neu, dazu Frage 14 (Eingang Soll nach dem Eingang).

## Runde 8 – 27.12.2026

**Schwerpunkt:** E-Mail-Vorlagen (aus dem Backlog, ohne neue Tests; Daten-Fassung 23).

**Befunde:** keine neuen gemeldet; umgesetzt sind zwei bestätigte Punkte aus Runde 5.

| Umgesetzt | Code | Nutzer |
| --- | --- | --- |
| Erinnerung, Mahnung, „Freigabe erteilt“, „Versand / Übergabe“ und „Rückmeldung mit Prüfvermerken“ nennen den Plan mit Index bzw. Ausgabe; unveränderte Vorlagen vorhandener Bestände werden umgestellt, Betreff und Text je für sich (Nr. 66) | 5 | 5 |
| Neue Vorlage „Sammelmahnung“; beim gesammelten Erinnern je Person vorgewählt, wenn etwas überfällig ist; „unter 1 Arbeitstag“ statt „0 Arbeitstage“ (Nr. 64) | 4 | 5 |

**Nachgebessert:** Beide Punkte einmal (Nr. 66 zuerst Code 3, Nr. 64 zuerst Code 3 und Nutzer 3): Die Mahnung aus
Beständen bis Fassung 13 blieb beim alten Text; Schritte, die im Plan sind, standen nach einer
Sammelmahnung als „Mahnung“ im Vermerk und in der Chronik.

**Zurückgenommen:** nichts. **Offen:** Backlog Nr. 85 und 86 neu.

## Runde 7 – 27.12.2026

**Schwerpunkt:** Funktionen-Import, Übersicht, E-Mails (aus dem Backlog, ohne neue Tests).

**Befunde:** keine neuen gemeldet; umgesetzt sind drei bestätigte Punkte aus Runde 5.

| Umgesetzt | Code | Nutzer |
| --- | --- | --- |
| Funktionen-Import: Stimmt nur die E-Mail oder nur der Name, zeigt die Vorschau die Wahl zwischen bekannter und neuer Person, statt still zu überschreiben oder zu verdoppeln; volle Namen aus „Name“ werden nicht mehr zerlegt (Nr. 62) | 5 | 5 |
| Mehrere Pläne auf einmal erledigt: Eine Vorlage für einen Plan ergibt je Plan eine E-Mail; Hinweis, wenn man sie von Hand für mehrere wählt (Nr. 67) | 5 | 5 |
| Übersicht nennt „3 von 7 Projekten – nur markierte“, wenn Projekte fehlen (Nr. 69) | 5 | 5 |

**Nachgebessert:** Der zweite Punkt zweimal (zuerst Nutzer 3, dann Code 3): Die Liste „E-Mail senden“ sprang
nach jeder E-Mail an den Anfang; danach stand bei unbesetzten Funktionen ein falscher Plan vorn. Dazu Kleinigkeiten am Import (Text der Auswahl, „Planprüfung“ kürzt „Planprüfung
Süd“ nicht). Der eigene Kontakt behält beim Import Name und E-Mail jetzt auch in nicht markierten Projekten.

**Zurückgenommen:** nichts. **Offen:** Backlog Nr. 82 bis 84 neu.

## Runde 6 – 27.12.2026

**Schwerpunkt:** E-Mails und Funktionen-Import (aus dem Backlog, ohne neue Tests).

**Befunde:** keine neuen gemeldet; umgesetzt sind zwei bestätigte Punkte aus Runde 5.

| Umgesetzt | Code | Nutzer |
| --- | --- | --- |
| „Zuletzt erinnert“ zählt nur Erinnerungen und Mahnungen; Fristenliste, Planlauf, Protokoll und Chronik nennen die Art der E-Mail (Nr. 63) | 5 | 5 |
| Versandliste mit Index bzw. Ausgabe je Unterlage, beim Verzeichnis auch in `{{liste}}` „Ausgabe“ (Nr. 65) | 4 | 5 |

**Nachgebessert:** zwei Kleinigkeiten (Beispiel von `{{plan.index}}`, eine Stelle im Inventar).

**Zurückgenommen:** Funktionen-Import, Wahl „dieselbe oder neue Person“ (Nr. 62; Code 3, Nutzer 5). Nach
zwei Nachbesserungen teilte der Import volle Namen aus der Spalte „Name“ noch immer teils falsch in Vor-
und Nachname („Becker, Markus“, „Anna von Berg“). Der Import verhält sich wie vor der Runde; der Punkt
kommt mit einfacherem Ansatz als erster in Runde 7. **Offen:** Backlog Nr. 81 neu.

## Runde 5 – 27.12.2026

**Schwerpunkt:** Übersicht, Fristen und Erinnerungen, E-Mails.

**Befunde:** 20 gemeldet, zu 15 Punkten zusammengefasst: 13 ganz oder teilweise bestätigt (Backlog ab
Nr. 62), einer verworfen (Zählung „Angekündigt“ im Projekt ist beschriebene Absicht), einer ein Wunsch.
Gut: Alle nachgerechneten Fristen stimmen, Kacheln, Seitenleiste und Fristenliste zählen dasselbe.

| Umgesetzt | Code | Nutzer |
| --- | --- | --- |
| Datumsfelder: „20.01.27“ wird zu 2027 statt 1927, in allen drei Bereichen (Nr. 38) | 4 | 4 |
| „Schritt anpassen“ und „Schritt einfügen“ melden eine ungültige Frist sowie Ist und Eingang in der Zukunft am Feld (Nr. 20) | 4 | 5 |

**Nachgebessert:** Nach der Abnahme drei Kleinigkeiten, vom Chef im Browser nachgeprüft: Der erste Klick auf
einen noch gesperrten Knopf zählt, ein geleerter Eingang wird gemeldet, ein unverändertes Freigabedatum
in der Zukunft sperrt nicht.

**Zurückgenommen:** nichts. **Offen:** Backlog Nr. 62 bis 80 neu, Fragen 10 bis 13.

## Runde 4 – 27.12.2026

**Schwerpunkt:** Pläne und Planverzeichnisse – Import und Zuordnung (aus dem Backlog, ohne neue Tests).

**Befunde:** keine neuen gemeldet; umgesetzt sind drei bestätigte Punkte aus Runde 3 (Nr. 35 bis 37).

| Umgesetzt | Code | Nutzer |
| --- | --- | --- |
| Excel-Import: Derselbe Index in anderer Schreibweise („2“ statt „02“) gilt nicht mehr als neuer Index und bricht keinen Planlauf ab | 5 | 5 |
| Verzeichnis mit abgeschlossenem Planlauf: Ein neuer, zugeordneter oder importierter Plan gilt nicht mehr ungefragt als abgeschlossen – Hinweis und Wahl, eigener Planlauf vorgewählt | 4 | 5 |
| „– Einzelplan –“: Vor dem Speichern steht, dass der Stand des Verzeichnisses nicht mitgeht; dessen Workflow ist vorgewählt | 5 | 5 |

**Nachgebessert:** Der zweite Punkt einmal (zuerst Code 3): falscher Kasten bei Verzeichnissen ohne
Planlauf, „läuft mit“ an nicht gestarteten Plänen, langsamer Import bei langen Listen. Der dritte
einmal (zuerst Nutzer 3): Der Hinweis stand außerhalb des sichtbaren Bereichs. Nach der letzten
Abnahme noch eine Zeile geändert (der Dialog sprang beim Umschalten der Wahl), vom Chef im Browser
nachgeprüft.

**Zurückgenommen:** nichts. **Offen:** Backlog Nr. 57 bis 61 neu.

## Runde 3 – 27.12.2026

**Schwerpunkt:** Pläne und Planverzeichnisse – Listen, Import, Sammelaktionen.

**Befunde:** 20 gemeldet, zu 17 Punkten zusammengefasst; 11 bestätigt, 6 teilweise, keiner verworfen.
Umgesetzt sind zwei Punkte aus dem Backlog (Nr. 16 und 18), der zweite zusammen mit einem neuen Befund.
Beim Umsetzen kam ein weiterer dazu (Backlog Nr. 46).

| Umgesetzt | Code | Nutzer |
| --- | --- | --- |
| Soll von Hand vor dem Eingang: Der offene Schritt endet frühestens an seinem Eingang – Kopf, Schrittliste, Terminnachweis und Kurzfassung nennen dieselben Termine, keine erfundene „Übergabelücke“; ein Hinweis steht am Schritt | 4 | 5 |
| Suche und Filter finden in „Planläufe“ und in der Fristenliste auch Pläne in Planverzeichnissen und klappen sie auf; die Kachel „Überfällige Planläufe“ zeigt alle, die sie zählt | 5 | 4 |

**Nachgebessert:** Die Suche einmal (zuerst Code 3): Zusammen mit dem Gewerkfilter übersah sie Pläne
ohne eigenes Gewerk; treffen Suche und Filter nur abgebrochene Läufe, steht deren Gruppe jetzt offen.

**Entschieden:** Sobald ein Schritt ansteht, zählt ein Soll vor dem Eingang im Terminnachweis wie
eingetragen – so wie „überfällig“ in den Listen.

**Zurückgenommen:** nichts. **Offen:** Backlog Nr. 35 bis 56 und die Fragen 8 und 9.

## Runde 2 – 27.12.2026

**Schwerpunkt:** Planlauf bearbeiten – Schritte, Rücksprung, neuer Index.

**Befunde:** 18 gemeldet, zu 20 Punkten aufgeteilt; 16 bestätigt, 3 teilweise, einer beschriebenes
Verhalten und damit ein Wunsch, keiner verworfen. Beim Umsetzen kam ein weiterer dazu (Haken der Listen).

| Umgesetzt | Code | Nutzer |
| --- | --- | --- |
| Terminnachweis nach Abbruch, neuem Index und „Workflow ändern …“: Der bis dahin aufgelaufene Verzug bleibt stehen, kein falscher Zeitgewinn; offene Schritte zeigen „Entfällt (Planlauf abgebrochen)“ | 4 | 5 |
| Planlauf: Doppelklick und gehaltene Taste erledigen nur einen Schritt | 4 | 5 |
| Erledigt-Haken der Listen: Ein Doppelklick wählt nicht ungefragt einen Tag | 4 | 5 |

**Nachgebessert:** Der Terminnachweis einmal (zuerst Code 3): Nach einem ersatzlosen Abbruch änderte
ein neues Eingang Soll am Eintrag den Nachweis des alten Laufs; es wird jetzt bei jedem Abbruch
festgehalten. Die Sperre gegen Doppelklicks gilt nur noch an derselben Stelle – zügiges Abhaken
paralleler Zweige verlor sonst Klicks (nach der Code-Abnahme geändert, vom Chef durchgesehen und im
Browser nachgeprüft, zuvor Nutzer 4).

**Zurückgenommen:** nichts. **Offen:** Backlog Nr. 16 bis 34 und die Fragen 5 bis 7.

## Runde 1 – 26.12.2026

**Schwerpunkt:** Projekt anlegen, Funktionen und Beteiligte.

**Befunde:** 17 gemeldet, mit zwei Punkten aus dem Probelauf zu 16 Befunden und 2 Wünschen
zusammengefasst; 11 bestätigt, 5 teilweise, keiner verworfen.

| Umgesetzt | Code | Nutzer |
| --- | --- | --- |
| Eine im Projekt umbenannte Funktion gilt nicht mehr als geänderter Workflow; Neustart und „Workflow ändern …“ behalten Bezeichnung, Person und erledigte Schritte | 4 | 5 |
| SharePoint-Link ohne „https://“ öffnet die richtige Adresse; was kein Weblink ist, ist gekennzeichnet | 4 | 5 |
| Planlaufliste und PDF: „Einträge“ und „Pläne“ statt „laufende …“, wo auch abgeschlossene zählen | 5 | 5 |
| „Person löschen?“ nennt an beiden Stellen dieselbe, richtige Folge | 5 | 5 |

**Nachgebessert:** Die umbenannte Funktion zweimal (zuerst Code 3, dann Nutzer 3): Eine Umbenennung
wurde auch dort angenommen, wo keine war, und der Sammeldialog versprach zu viel.

**Zurückgenommen:** nichts. **Offen:** Backlog Nr. 1 bis 15 und vier Fragen an den Auftraggeber.
