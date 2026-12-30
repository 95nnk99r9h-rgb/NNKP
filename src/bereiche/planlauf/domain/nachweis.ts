/**
 * Terminnachweis eines Planlaufs: Wer hat wie viele Tage Verzug verursacht?
 *
 * Grundlage sind alle Ausführungen des Laufs – frühere Durchläufe (Historie),
 * der laufende Durchlauf und bei laufenden Läufen die Prognose bis zum Ende
 * (simulation.prognose). Gegenüber dem Basisplan (`run.basis`, beim Start
 * festgehalten) entsteht der Gesamtverzug = tage(Basis-Ende, Ende). Er wird in
 * Posten zerlegt – Fristüberschreitung, Nacharbeit, Planänderung, Soll von
 * Hand, Übergabelücke, Zeitgewinn –, jeder mit einer vorbelegten Seite, die
 * sich von Hand umordnen lässt (`verzugZuordnung`).
 *
 * Gezählt wird entlang der terminbestimmenden Kette: die Ausführungen in der
 * Reihenfolge ihrer Abschlüsse, jede vom Abschluss der vorigen bis zu ihrem
 * eigenen (so geht die Summe immer auf). Ein paralleler Block zählt als Ganzes
 * (je Block und Blockdurchgang): nur sein Blockverzug gegenüber dem längsten
 * Zweig des Basisplans, verteilt auf genau
 * einen maßgeblichen Zweig – von dessen spätester Ausführung rückwärts. Was
 * darüber hinausgeht, hat der Puffer des Blocks aufgefangen (angezeigt, nicht
 * gezählt). Wird ein Schritt des Blocks erneut bearbeitet, nachdem es dahinter
 * schon weiterging, ist das ein eigener Nachlauf (`nachlaeufe`) nach den damals
 * erledigten Schritten: im Basisplan ohne Dauer, gezählt entlang des Wegs, der
 * ihn bestimmt hat (`wegImNachlauf`) – der Block davor behält sein Ende und seine
 * Posten. Ein Schritt des Regelwegs, an dem der Lauf vorbeiführt (Antwort
 * ohne Nacharbeit, Ausstieg nach vorn), wird nie ausgeführt: Seine Frist aus
 * dem Basisplan ist ein Zeitgewinn. So gilt Gesamtverzug = Σ Seiten + Seite
 * fehlt − Zeitgewinn; der Rest `nichtErklaert` ist im Regelfall 0.
 *
 * „Kalender geändert“ ist die Verschiebung, weil sich die freien Tage des
 * Projekts seit dem Basisplan geändert haben – sie zählt zum Auftraggeber, ein
 * negativer Wert (freie Tage entfallen) als Zeitgewinn. Erklärt wird sie mit
 * dem Ende des Basisplans, mit den heutigen freien Tagen nachgerechnet, und
 * dem Soll erledigter Ausführungen, das mit den damaligen freien Tagen
 * festgehalten ist (RunStep.sollFest, frühere Durchläufe). Beides hebt sich
 * auf, soweit eine Änderung nur Erledigtes betrifft – übrig bleibt, was sie an
 * offenen Schritten verschiebt (`kalenderLauf`; im parallelen Block ein Posten
 * der Art `kalender` an der Ausführung). Bei einem Lauf aus der Zeit vor
 * Fassung 20 in Kalendertagen steckt darin auch der Unterschied der Zählweise.
 *
 * Freie Tage zwischen Ist und Soll eines vor dem Soll erledigten Schritts hat
 * niemand gebraucht. Er wird deshalb an dem Abstand zum Soll gemessen, der beim
 * Erledigen galt (RunStep.vorSollFest): Sein Zeitgewinn bleibt, wenn sich die
 * freien Tage danach ändern, und „Kalender geändert“ zählt nur die bis zu
 * seinem Ist. Ein Soll von Hand und das Eingang Soll des ersten Schritts sind
 * feste Daten, die mit den freien Tagen nicht wandern – sie buchen keinen
 * geänderten Kalender, und ihr Abstand zählt mit den heutigen freien Tagen.
 *
 * Ein erledigter oder übersprungener Schritt gilt frühestens an seinem Eingang
 * als fertig, wie in der Fristenrechnung (recalcSollDaten): Liegt sein Ist davor,
 * zählt er hier überall bis zum Eingang – Dauer, Abweichung, Übergabe an den
 * nächsten, Ende von Zweig, Block und Lauf. Sonst stünden eine Übergabelücke ab dem
 * Ist und ein ebenso erfundener Zeitgewinn nebeneinander. Angezeigt wird das Ist,
 * wie es eingetragen ist, mit dem Kennzeichen `istVorEingang`.
 *
 * Die „heutigen“ freien Tage sind die des Projekts nur, solange der Lauf läuft.
 * Ein beendeter zählt überall mit denen, die beim Beenden galten
 * (`zeitrahmenDesLaufs`, PlanRun.freieTageFest): Sein Nachweis ändert sich nicht
 * mehr, wenn später Feiertage oder freie Zeiträume hinzukommen oder entfallen.
 *
 * Ein abgebrochener Lauf hat kein Ende und keinen Gesamtverzug; seine Posten
 * zeigen den Verzug bis zum Abbruch. Gerechnet wird wie beim laufenden Lauf,
 * mit dem Tag des Abbruchs statt heute (der Verzug wächst danach nicht mehr) –
 * dann entfällt alles Künftige: Es bleiben die abgeschlossenen Ausführungen und
 * die, deren Soll beim Abbruch überschritten war (`offen_bei_abbruch`). Ohne
 * Ende gibt es auch kein nachgerechnetes Ende des Basisplans, mit dem sich das
 * festgehaltene Soll verrechnen ließe – „Kalender geändert“ für den Lauf als
 * Ganzes entfällt (`kalenderLauf` 0).
 */
import { addDays, formatDate, naechsterArbeitstag, today } from '../../../shared/dates';
import { abweichungVomSoll, tage, zeitrahmenDesLaufs, type Zeitrahmen } from './zaehlweise';
import { aktuelleSchritte, ersteSchritte, istErledigt, nachfolger, strukturVon, verfolgen, type Struktur } from './ablauf';
import { kontaktName, seiteFuerSchritt } from './engine';
import { basisplanEnde, eingangSollDesBasisplans, planEndeImRegelweg, prognose, zielDesEingefuegten } from './simulation';
import {
  eingangSollDesLaufs,
  SEITE_LABEL,
  type AppData,
  type Contact,
  type ID,
  type ISODate,
  type Parallel,
  type PlanDocument,
  type PlanRun,
  type Project,
  type Role,
  type RunStep,
  type SchrittDurchlauf,
  type Seite,
  type VerzugAnteil,
  type VorSollFest,
} from './types';

/**
 * Vorbelegte Seite des Postens „Soll von Hand“: die Seite, auf deren Wunsch das
 * Soll gesetzt wurde, sonst die Seite der Funktion des Schritts.
 */
function sollHandSeite(a: Pick<NachweisAusfuehrung, 'sollSeite' | 'seite'>): Seite | null {
  return a.sollSeite ?? a.seite;
}

/** Text des Postens „Soll von Hand“ – mit dem angegebenen Grund. */
function sollHandText(a: Pick<NachweisAusfuehrung, 'sollGrund'>): string {
  return a.sollGrund.trim()
    ? `Soll von Hand gesetzt – ${a.sollGrund.trim()}`
    : 'Soll von Hand gesetzt (vereinbarte Fristverlängerung)';
}

/** Zeitgewinn nach dem Nachlauf eines Blocks: eingegangen, bevor der letzte Schritt davor (`vor`) abgeschlossen war. */
function ueberschneidungText(vor: Pick<NachweisAusfuehrung, 'name' | 'ist' | 'eingang' | 'istVorEingang'> | null): string {
  const gezaehlt = vor?.istVorEingang ? `, gezählt ab dem Eingang am ${formatDate(vor.eingang)}` : '';
  return `Überschneidung mit „${vor?.name}“ (abgeschlossen am ${formatDate(vor?.ist)}${gezaehlt}), gemeinsame Tage nur einmal gezählt`;
}

/**
 * Zeitgewinn aus einer negativen Übergabe: Der Eingang liegt vor dem Abschluss der Ausführung davor (`vor`).
 * Zählt sie wegen eines Ist vor ihrem Eingang erst ab diesem, steht beides da – sie selbst hat dann oft keinen Posten.
 */
function vorAbschlussText(vor: Pick<NachweisAusfuehrung, 'name' | 'ist' | 'eingang' | 'zustand' | 'istVorEingang'> | null): string {
  const stand = !vor
    ? ''
    : vor.istVorEingang
      ? ` (Ist ${formatDate(vor.ist)}, gezählt ab dem Eingang am ${formatDate(vor.eingang)})`
      : vor.zustand === 'laufend' || vor.zustand === 'prognose'
        ? ` (voraussichtlich ${formatDate(vor.ist)})`
        : ` (${ausfuehrungsStand(vor)})`;
  return `vor dem Abschluss ${vor ? `von „${vor.name}“` : 'des Vorgängers'}${stand}`;
}

/** Soll nach der Fristregel: Eingang + Frist in Arbeitstagen, mindestens der nächste Arbeitstag. */
function fristSoll(eingang: ISODate, frist: number, rahmen: Zeitrahmen): ISODate {
  return naechsterArbeitstag(addDays(eingang, frist, true, rahmen.feiertage), rahmen.feiertage);
}

/* ------------------------------------------------------------------ */
/* Ergebnis                                                            */
/* ------------------------------------------------------------------ */

/**
 * Art einer Ausführung: `regel` – im Basisplan, erster Durchlauf, auf dem
 * Regelweg; `nacharbeit` – nach einer Nacharbeit-Antwort erreicht oder ein
 * weiterer Durchlauf; `planaenderung` – Schritt nicht im Basisplan.
 */
export type AusfuehrungsArt = 'regel' | 'nacharbeit' | 'planaenderung';

export const AUSFUEHRUNGS_ART_LABEL: Record<AusfuehrungsArt, string> = {
  regel: 'Regelablauf',
  nacharbeit: 'Nacharbeit',
  planaenderung: 'Planänderung',
};

/**
 * `laufend`: steht an, Ende voraussichtlich; `prognose`: künftige Ausführung laut
 * Prognose; `offen_bei_abbruch`: stand beim Abbruch des Laufs an, das Soll war
 * überschritten – ohne Ist und ohne Dauer, die Abweichung reicht bis zum Abbruch.
 */
export type AusfuehrungsZustand = 'erledigt' | 'uebersprungen' | 'laufend' | 'prognose' | 'offen_bei_abbruch';

export interface NachweisAusfuehrung {
  /** Schlüssel der Ausführung: `<stepId>#<durchlauf>` (Grundlage der Zuordnung von Hand). */
  schluessel: string;
  stepId: ID;
  durchlauf: number;
  blockDurchgang: number;
  name: string;
  roleName: string;
  /** Seite der Funktion (abgeschlossen: Momentaufnahme; offen: aktuelle Funktion). */
  seite: Seite | null;
  kontaktName: string;
  parallel: Parallel | null;
  zustand: AusfuehrungsZustand;
  eingang: ISODate | null;
  eingangGeschaetzt: boolean;
  soll: ISODate | null;
  sollManuell: boolean;
  /** Grund des Solls von Hand (leer ohne Angabe, siehe RunStep.sollGrund). */
  sollGrund: string;
  /** Auf Wunsch welcher Seite das Soll von Hand gesetzt wurde (siehe RunStep.sollSeite). */
  sollSeite: Seite | null;
  /** Ist bzw. bei laufenden und künftigen Ausführungen das voraussichtliche Ende; null, wenn beim Abbruch offen. */
  ist: ISODate | null;
  /** Nur erledigt oder übersprungen: Das Ist liegt vor dem Eingang – gezählt ist die Ausführung ab dem Eingang. Fehlt sonst. */
  istVorEingang?: true;
  frist: number;
  /** Frist laut Basisplan; null = Schritt nicht im Basisplan. */
  basisFrist: number | null;
  /** tage(Eingang, Ist), mindestens 0 (`istVorEingang`); null beim ersten Schritt mit Eingang Soll (keine Dauer) und ohne Ist. */
  dauer: number | null;
  /**
   * tage(Soll, Ist) – vor dem Soll erledigt mit den freien Tagen von damals
   * (`abweichungVomSoll`), bei einem Ist vor dem Eingang gezählt bis zum Eingang
   * (ein Überschreiten nur gegenüber dem Eingang Soll), bei laufenden Ausführungen
   * nur ein Überschreiten, beim Abbruch offene bis zum Abbruch.
   */
  abweichung: number;
  art: AusfuehrungsArt;
  antwort: string | null;
  antwortNacharbeit: boolean;
  /** Nur Entscheidungen mit Nacharbeit-Antwort: Ursache der Nacharbeit. */
  nacharbeitSeite: Seite | null;
  /** Bei Nacharbeit: die auslösende Entscheidung. */
  ausloeser: { schluessel: string; name: string; antwort: string | null } | null;
  verzugZuordnung: VerzugAnteil[];
  /** Liegt auf der terminbestimmenden Kette (im Block: im maßgeblichen Zweig). */
  terminwirksam: boolean;
}

export type PostenArt =
  | 'frist'
  | 'nacharbeit'
  | 'planaenderung'
  | 'soll_hand'
  | 'uebergabe'
  | 'erster_termin'
  | 'block_nacharbeit'
  | 'zeitgewinn'
  | 'kalender';

export const POSTEN_ART_LABEL: Record<PostenArt, string> = {
  frist: 'Fristüberschreitung',
  nacharbeit: 'Nacharbeit',
  planaenderung: 'Planänderung',
  soll_hand: 'Soll von Hand',
  uebergabe: 'Übergabelücke',
  erster_termin: 'Erster Termin verschoben',
  block_nacharbeit: 'Nacharbeit (paralleler Block)',
  zeitgewinn: 'Zeitgewinn',
  kalender: 'Kalender geändert',
};

/** Text der Zeile „Kalender geändert“ für den Lauf als Ganzes (`Terminnachweis.kalenderLauf`). */
export const KALENDER_LAUF_TEXT = 'Freie Tage des Projekts seit dem Basisplan geändert';

/**
 * Person, wie der Terminnachweis sie nennt: der Name und dahinter in Klammern
 * die Firma – für eine Behinderungsanzeige zählt die Firma; eine eigene Spalte
 * gibt es nicht. Die Firma kommt aus dem heutigen Kontakt, und nur, wenn er
 * noch den genannten Namen trägt (der Name abgeschlossener Ausführungen und
 * Erinnerungen ist eine Momentaufnahme). Ohne Firma, ohne Namen oder wenn der
 * Name schon die Firma ist (Kontakt ohne Namen), bleibt der Name.
 */
export function personMitFirma(name: string, kontakt: Pick<Contact, 'vorname' | 'nachname' | 'firma'> | undefined): string {
  const firma = kontakt?.firma.trim() ?? '';
  if (!name || !firma || name === firma || kontaktName(kontakt) !== name) return name;
  return `${name} (${firma})`;
}

/** Woran eine Ausführung zeitlich zu erkennen ist: ihr Ist bzw. dass sie noch offen ist oder beim Abbruch war. */
export function ausfuehrungsStand(a: Pick<NachweisAusfuehrung, 'zustand' | 'ist'>): string {
  if (a.zustand === 'offen_bei_abbruch') return 'beim Abbruch offen';
  if (a.zustand !== 'erledigt' && a.zustand !== 'uebersprungen') return 'noch offen';
  return a.ist ? `Ist ${formatDate(a.ist)}` : '';
}

/**
 * Was eine Ausführung von einer gleichnamigen im selben Durchlauf unterscheidet („Prüfung der
 * Nachreichung“ gibt es in beiden Zweigen der Prüfung): ihre Funktion, bei gleicher Funktion dazu
 * ihr Stand; leer, wenn der Name genügt – die einzige Regel dafür, in Karte, PDF, Excel und Warnung.
 */
export function unterscheidungBeiGleichemNamen<
  T extends Pick<NachweisAusfuehrung, 'name' | 'durchlauf' | 'roleName' | 'zustand' | 'ist'>,
>(ausfuehrungen: readonly T[], a: T): string {
  const gleiche = ausfuehrungen.filter((x) => x !== a && x.name === a.name && x.durchlauf === a.durchlauf);
  if (gleiche.length === 0) return '';
  const stand = gleiche.some((x) => x.roleName === a.roleName) ? ausfuehrungsStand(a) : '';
  return [a.roleName || 'ohne Funktion', stand].filter(Boolean).join(', ');
}

export interface NachweisPosten {
  art: PostenArt;
  /** Ausführung, der der Posten zugeordnet ist (siehe NachweisAusfuehrung.schluessel). */
  schluessel: string;
  text: string;
  /** Wert in Tagen (> 0; beim Zeitgewinn der gewonnene Betrag). */
  tage: number;
  /** Davon terminwirksam gezählt – der Rest ist durch Puffer aufgefangen bzw. nicht terminwirksam (`restGrund`). */
  gezaehlt: number;
  /**
   * Nur im Nachlauf eines Blocks (siehe nachlaeufe) – er hat keinen Puffer: warum ein Teil nicht
   * zählt. `parallel` – er lief neben anderem; `zeitgewinn` – ein Zeitgewinn derselben Ausführung
   * gleicht ihn aus (am Zeitgewinn selbst: er ist damit verrechnet); `kalender` – die Tage sind
   * inzwischen frei; `ohne_wirkung` – mehreres zugleich oder nicht zu belegen. Fehlt = durch den
   * Puffer des Blocks aufgefangen.
   */
  restGrund?: 'parallel' | 'zeitgewinn' | 'kalender' | 'ohne_wirkung';
  /** Vorbelegte Seite (Zeitgewinn: keine; „Kalender geändert“: Auftraggeber). */
  seite: Seite | null;
  /** Stammt aus der Prognose (noch nicht angefallen). */
  prognose: boolean;
}

/** Bilanz eines parallelen Blocks je Blockdurchgang – ohne seine Nachläufe (`nachlaeufe`). */
export interface BlockBilanz {
  block: ID;
  blockDurchgang: number;
  art: 'regel' | 'nacharbeit';
  eingang: ISODate;
  /** Dauer des längsten Zweigs im Basisplan. */
  geplanteDauer: number;
  /** Eingang + geplante Dauer; im ersten Block mit Eingang Soll das Blockende laut Basisplan (Zweiganfänge am Eingang Soll). */
  geplantesEnde: ISODate;
  ende: ISODate;
  /** tage(geplantes Ende, Ende); negativ = Zeitgewinn des Blocks. */
  verzug: number;
  massgeblicherZweig: number;
  terminwirksam: boolean;
  prognose: boolean;
}

/** Verteilung der gezählten Tage einer Ausführung auf die Seiten. */
export interface Verteilung {
  schluessel: string;
  seite: Seite | null;
  tage: number;
  /** Von Hand zugeordnet (sonst Vorbelegung). */
  hand: boolean;
  grund?: string;
  prognose: boolean;
}

export interface Terminnachweis {
  ausfuehrungen: NachweisAusfuehrung[];
  posten: NachweisPosten[];
  bloecke: BlockBilanz[];
  verteilung: Verteilung[];
  /** Gezählte Tage je Seite (nach Zuordnung von Hand; beim Auftraggeber samt `kalenderLauf`). */
  summen: Record<Seite, number>;
  /** Gezählte Tage ohne Seite („Seite fehlt“). */
  seiteFehlt: number;
  /** Gezählter Zeitgewinn (samt einem negativen `kalenderLauf`). */
  zeitgewinn: number;
  /** Ursprünglich geplantes Ende (Basisplan). */
  basisEnde: ISODate | null;
  /** Ende: Ist bzw. bei laufenden Läufen die Prognose; null bei abgebrochenen Läufen. */
  ende: ISODate | null;
  endeIstPrognose: boolean;
  /** tage(Basis-Ende, Ende); null ohne Basisplan bzw. Ende (auch bei abgebrochenen Läufen). */
  gesamtverzug: number | null;
  /**
   * „Kalender geändert“ für den Lauf als Ganzes, keiner Ausführung zugeordnet:
   * das mit den heutigen freien Tagen nachgerechnete Ende des Basisplans,
   * verrechnet mit dem festgehaltenen Soll erledigter Ausführungen außerhalb
   * paralleler Blöcke – vorzeichenbehaftet, 0 ohne Änderung. Mehr Tage zählen
   * zum Auftraggeber (in `summen`), weniger als Zeitgewinn; umordnen lässt er
   * sich nicht. Im Block steht die Verschiebung als Posten der Art `kalender`.
   * Bei abgebrochenen Läufen stets 0.
   */
  kalenderLauf: number;
  /** Gesamtverzug − (Σ Seiten + Seite fehlt − Zeitgewinn); soll 0 sein. */
  nichtErklaert: number | null;
  warnungen: string[];
  /** Davon die zu einer Zuordnung von Hand über den Verzug hinaus, mit ihrer Ausführung – die Karte hebt sie dort auf. */
  zuordnungsWarnungen: { schluessel: string; text: string }[];
}

/* ------------------------------------------------------------------ */
/* Struktur: Regelweg und geplante Blockdauer                          */
/* ------------------------------------------------------------------ */

/**
 * Schritte, die vom Beginn aus ohne Nacharbeit-Antwort erreichbar sind (über
 * Nachfolger und Antworten ohne Nacharbeit, Blöcke als Ganzes). Eine
 * Ausführung eines anderen Schritts im ersten Durchlauf ist Nacharbeit.
 */
function regelErreichbar(steps: RunStep[], st: Struktur): Set<ID> {
  const erreicht = new Set<number>();
  const stapel: number[] = [];
  const hinein = (i: number, von: number | null) => {
    if (i < 0 || i >= steps.length) return;
    const lage = st.lage[i];
    const vonLage = von === null ? null : st.lage[von];
    const ziele = lage && lage.block !== vonLage?.block ? lage.block.zweige.map((z) => z[0]) : [i];
    for (const k of ziele) {
      if (erreicht.has(k)) continue;
      erreicht.add(k);
      stapel.push(k);
    }
  };
  if (steps.length > 0) hinein(0, null);
  while (stapel.length > 0) {
    const i = stapel.pop()!;
    const s = steps[i];
    const ziele =
      s.typ === 'entscheidung' && s.antworten.length > 0
        ? s.antworten.filter((a) => !a.nacharbeit).map((a) => a.ziel)
        : [s.naechster];
    for (const z of ziele) {
      const f = nachfolger(steps, i, z, st);
      if (f.art === 'schritt' || f.art === 'ausstieg') hinein(f.index, i);
      else if (f.art === 'zweigende') hinein(st.lage[i]!.block.ende, i);
    }
  }
  return new Set([...erreicht].map((i) => steps[i].id));
}

/**
 * Geplante Dauer eines Blocks: der längste Zweig im Regelweg (erste Antworten)
 * mit den Fristen des Basisplans. Dazu je Zweig die Schritte dieses Wegs.
 */
function blockPlan(
  steps: RunStep[],
  st: Struktur,
  blockId: ID,
  basisFrist: (id: ID) => number | null,
): { dauer: number; regelweg: Set<ID>; zweige: { erster: ID; dauer: number }[] } {
  const block = st.bloecke.get(blockId);
  const regelweg = new Set<ID>();
  const zweige: { erster: ID; dauer: number }[] = [];
  if (!block) return { dauer: 0, regelweg, zweige };
  let dauer = 0;
  for (const zweig of block.zweige) {
    let summe = 0;
    const besucht = new Set<number>();
    let i: number | undefined = zweig[0];
    while (i !== undefined && !besucht.has(i)) {
      besucht.add(i);
      const s = steps[i];
      const b = basisFrist(s.id);
      if (b !== null) {
        summe += b;
        regelweg.add(s.id);
      }
      const ziel = b === null ? zielDesEingefuegten(steps, i, st) : s.typ === 'entscheidung' && s.antworten.length > 0 ? s.antworten[0].ziel : s.naechster;
      const f = nachfolger(steps, i, ziel, st);
      i = f.art === 'schritt' ? f.index : undefined;
    }
    dauer = Math.max(dauer, summe);
    zweige.push({ erster: steps[zweig[0]].id, dauer: summe });
  }
  return { dauer, regelweg, zweige };
}

/* ------------------------------------------------------------------ */
/* Ausführungen sammeln                                                */
/* ------------------------------------------------------------------ */

interface Roh extends NachweisAusfuehrung {
  /** Reihenfolge bei gleichen Daten (Historie, laufender Durchlauf, Prognose). */
  seq: number;
  /** Rechengrößen: Eingang und Abschluss ohne Lücken – der Abschluss ist das Ist, bei einem Ist vor dem Eingang der Eingang. */
  e: ISODate;
  i: ISODate;
  /** Ende für die Kette (= `i`). */
  ende: ISODate;
  /** Abschluss für die Reihenfolge: auch bei offenen Ausführungen frühestens der Eingang. */
  fertig: ISODate;
  /**
   * Soll, an dem gemessen wird: das Soll, bei einer Ausführung, die noch nicht
   * begonnen hat, frühestens ihr Eingang – ein Soll von Hand davor ist nicht zu
   * halten und keine Fristüberschreitung. Ebenso bei einem Ist vor dem Eingang: Wer
   * vor dem Soll fertig war, überschritte es sonst bis zum Eingang – nicht beim
   * Eingang Soll des ersten Schritts, einem festen Datum. Angezeigt wird `soll`.
   */
  sollGezaehlt: ISODate | null;
  /** Abstand vom gezählten Soll zum Abschluss `i` (siehe `abweichungVomSoll`), 0 ohne Soll. */
  abw: number;
  /** Erster Schritt im ersten Durchlauf mit Eingang Soll des Eintrags. */
  mitEingangSoll: boolean;
  /** Erster Schritt des Laufs im ersten Durchlauf. */
  anfang: boolean;
  /** Position in der Abschlussreihenfolge. */
  pos: number;
  /** Vor dem Soll erledigt: der Abstand zum Soll beim Erledigen (RunStep.vorSollFest). */
  vorSollFest?: VorSollFest;
  /** Nur frühere Durchläufe (Historie): wodurch die Ausführung ihre Geltung verlor. */
  endeGrund?: SchrittDurchlauf['grund'];
  /** Nur frühere Durchläufe: wann sie ihre Geltung verlor (Zeitstempel). */
  beendetAm?: string;
  /** Wann der Durchlauf davor seine Geltung verlor, dieser also begann (Zeitstempel). */
  begonnenAm?: string;
  /** Wieder geöffnet und im selben Blockdurchgang weitergelaufen. */
  erneutImBlock?: boolean;
}

const spaeter = (a: ISODate, b: ISODate) => (a > b ? a : b);

/** Sortierschlüssel der Abschlussreihenfolge. */
interface Folge {
  fertig: ISODate;
  e: ISODate;
  i: ISODate;
  /** Erste Ausführung des Laufs (erster Schritt im ersten Durchlauf) – bei gleichen Daten vorn. */
  anfang: boolean;
  durchlauf: number;
  seq: number;
}

/**
 * Abschlussreihenfolge: die erste Ausführung des Laufs vorn (an ihr hängt der
 * Vergleich mit dem Basisplan), sonst nach Abschluss (Ist, mindestens
 * Eingang) und Eingang; bei gleichen Daten der frühere Durchlauf, dann
 * Historie vor laufendem Durchlauf vor Prognose. Die Summe der Posten hängt
 * von der Reihenfolge gleichzeitiger Ausführungen nicht ab.
 */
function vergleich(a: Folge, b: Folge): number {
  if (a.anfang !== b.anfang) return a.anfang ? -1 : 1;
  if (a.fertig !== b.fertig) return a.fertig < b.fertig ? -1 : 1;
  if (a.e !== b.e) return a.e < b.e ? -1 : 1;
  if (a.durchlauf !== b.durchlauf) return a.durchlauf - b.durchlauf;
  return a.seq - b.seq;
}

/* ------------------------------------------------------------------ */
/* Nachlauf eines parallelen Blocks                                    */
/* ------------------------------------------------------------------ */

/** Nachlauf eines Blocks: was nach dem Blockende in seinen Zweigen erneut bearbeitet wird. */
interface Nachlauf {
  /** Im Blockdurchgang fortlaufend, ab 1. */
  nummer: number;
  /** Was hinter dem Block schon erledigt war und durch das Wieder Öffnen seine Geltung verlor. */
  dahinter: Roh[];
}

/**
 * Welche Ausführungen eines Blocks zu einem Nachlauf gehören. Er beginnt mit
 * „Wieder öffnen“ und erneuter Bearbeitung in einem Zweig, als hinter dem Block
 * schon etwas erledigt war – zurückgesetzt damit oder kurz davor, wenn zuerst
 * der Schritt dahinter wieder geöffnet wurde. „Dahinter“ heißt: seit der Block
 * begann, außerhalb des Blocks – was vor seinem Beginn zurückgesetzt wurde
 * (etwa eine Nacharbeit vor dem Block), zählt nicht, wo immer es in der Liste
 * steht. Das gilt nur im selben Blockdurchgang: Beginnt der ganze Block neu,
 * laufen seine Zweige wieder nebeneinander.
 *
 * Zum Nachlauf gehört, was mit dem Öffnen oder danach begann, was noch offen ist
 * und was erst fertig wurde, nachdem es hinter dem Block weiterging (ein als
 * Korrektur wieder geöffneter Schritt behält seinen Durchlauf).
 */
function nachlaeufe(roh: Roh[], steps: RunStep[], st: Struktur, verlaufIndex: Map<ID, number>): Map<Roh, Nachlauf> {
  const beginne = new Map<string, { am: string; weiterAm: ISODate; dahinter: Roh[] }[]>();
  const schluessel = (a: Roh) => `${a.parallel?.block}#${a.blockDurchgang}`;
  for (const a of roh.filter((x) => x.erneutImBlock).sort((x, y) => x.beendetAm!.localeCompare(y.beendetAm!))) {
    const block = a.parallel!.block;
    const am = a.beendetAm!;
    const bisher = beginne.get(schluessel(a)) ?? [];
    // Vor dem Block liegt, was im Verlauf vor ihm kommt – was dort fehlt, nach dem Platz im Workflow
    const ersterZweig = st.bloecke.get(block)!.start;
    const ortDesBlocks = Math.min(...steps.filter((s) => s.parallel?.block === block).map((s) => verlaufIndex.get(s.id) ?? Infinity));
    const davor = (s: RunStep) => (verlaufIndex.get(s.id) ?? (st.index.get(s.id)! < ersterZweig ? -1 : Infinity)) < ortDesBlocks;
    // Der Block begann, nachdem zuletzt ein Schritt vor ihm oder er selbst als Ganzes neu begonnen hatte
    const neuBegonnen = steps.flatMap((s) =>
      (s.historie ?? [])
        .filter((h) => h.beendetAm < am && (davor(s) || (s.parallel?.block === block && (h.blockDurchgang ?? 1) < a.blockDurchgang)))
        .map((h) => h.beendetAm),
    );
    const seit = [...neuBegonnen, bisher.at(-1)?.am ?? ''].sort().at(-1)!;
    const dahinter = roh.filter((x) => x.parallel?.block !== block && x.beendetAm && x.beendetAm > seit && x.beendetAm <= am);
    if (dahinter.length === 0) continue;
    const weiterAm = (dahinter.find((x) => x.fertig >= a.fertig) ?? dahinter.at(-1)!).fertig;
    beginne.set(schluessel(a), [...bisher, { am, weiterAm, dahinter }]);
  }
  const ergebnis = new Map<Roh, Nachlauf>();
  for (const a of roh) {
    const offen = a.zustand !== 'erledigt' && a.zustand !== 'uebersprungen';
    const begonnen = (beginne.get(schluessel(a)) ?? []).filter(
      (x) => (!a.beendetAm || x.am < a.beendetAm) && (offen || (a.begonnenAm ?? '') >= x.am || a.fertig > x.weiterAm),
    );
    if (begonnen.length > 0) ergebnis.set(a, { nummer: begonnen.length, dahinter: begonnen.at(-1)!.dahinter });
  }
  return ergebnis;
}

/** Eine Ausführung auf dem Weg, der das Ende eines Nachlaufs bestimmt: Sie zählt von `ab` bis `bis`. */
interface WegStueck {
  ab: ISODate;
  bis: ISODate;
  /** Ausführung davor auf dem Weg; null = der letzte Abschluss vor dem Nachlauf. */
  vor: Roh | null;
}

/**
 * Der Weg, der das Ende eines Nachlaufs bestimmt hat – von seiner spätesten
 * Ausführung zurück bis `beginn`, dem letzten Abschluss davor. Vor jeder steht
 * die, die ihrem Eingang am nächsten endet, zuerst die im eigenen Zweig:
 * Nacheinander wieder geöffnete Zweige füllen dieselbe Zeit. Was neben dem Weg
 * lief oder vor `beginn` fertig war, verschiebt das Ende nicht.
 */
function wegImNachlauf(ausf: Roh[], beginn: ISODate, ende: ISODate): Map<Roh, WegStueck> {
  const weg = new Map<Roh, WegStueck>();
  let a: Roh | null = ausf.reduce((x, y) => (y.i >= x.i ? y : x));
  let bis = ende;
  while (a) {
    const nach: Roh = a;
    const bisEingang = (x: Roh) => (x.i < nach.e ? x.i : nach.e);
    const eigen = (x: Roh) => x.parallel!.zweig === nach.parallel!.zweig;
    const vor: Roh | null = ausf
      .filter((x) => !weg.has(x) && x !== nach && (x.e < nach.e || x.i <= nach.e))
      .reduce<Roh | null>((x, y) => (!x || bisEingang(y) > bisEingang(x) || (bisEingang(y) === bisEingang(x) && (eigen(y) || !eigen(x))) ? y : x), null);
    const ab: ISODate = vor && bisEingang(vor) > beginn ? (bisEingang(vor) < bis ? bisEingang(vor) : bis) : beginn;
    a = ab > beginn ? vor : null;
    weg.set(nach, { ab, bis, vor: a });
    bis = ab;
  }
  return weg;
}

/**
 * Verteilt die gezählten Tage einer Ausführung auf die Seiten – die einzige
 * Stelle dafür, auch für die Vorschau in „Verzug zuordnen“. Von Hand
 * Zugeordnetes gilt zuerst, höchstens bis zum gezählten Verzug (was darüber
 * liegt, steht in `ueberschuss`); abgezogen wird es vom letzten Posten her,
 * der Rest bleibt bei den vorbelegten Seiten. Ohne Zuordnung ist das Ergebnis
 * die Vorbelegung.
 */
export function verzugVerteilen(
  posten: NachweisPosten[],
  a: { schluessel: string; verzugZuordnung: Pick<VerzugAnteil, 'seite' | 'tage' | 'grund'>[] },
  prognose: boolean,
): { anteile: Verteilung[]; ueberschuss: { seite: Seite; tage: number }[] } {
  const anteile: Verteilung[] = [];
  const ueberschuss: { seite: Seite; tage: number }[] = [];
  const eigene = posten.filter((p) => p.schluessel === a.schluessel && p.art !== 'zeitgewinn' && p.gezaehlt > 0);
  const kapazitaet = eigene.reduce((s, p) => s + p.gezaehlt, 0);
  let rest = kapazitaet;
  for (const anteil of a.verzugZuordnung ?? []) {
    if (!(anteil.tage > 0)) continue;
    const n = Math.min(anteil.tage, rest);
    if (anteil.tage > rest) ueberschuss.push({ seite: anteil.seite, tage: anteil.tage - rest });
    if (n > 0) anteile.push({ schluessel: a.schluessel, seite: anteil.seite, tage: n, hand: true, grund: anteil.grund, prognose });
    rest -= n;
  }
  let abzug = kapazitaet - rest;
  for (let k = eigene.length - 1; k >= 0; k--) {
    const p = eigene[k];
    const weg = Math.min(p.gezaehlt, abzug);
    abzug -= weg;
    const bleibt = p.gezaehlt - weg;
    if (bleibt > 0) anteile.push({ schluessel: a.schluessel, seite: p.seite, tage: bleibt, hand: false, prognose: p.prognose });
  }
  return { anteile, ueberschuss };
}

/* ------------------------------------------------------------------ */
/* Terminnachweis                                                      */
/* ------------------------------------------------------------------ */

/**
 * Terminnachweis eines Laufs (reine Funktion). `rollen` und `kontakte` sind
 * die des Projekts (Seite und Person offener Ausführungen), `doc` ist der
 * Eintrag des Laufs (Eingang Soll, Gewerk).
 */
export function terminnachweis(
  run: PlanRun,
  project: Pick<Project, 'settings'> | undefined,
  rollen: Role[],
  kontakte: Contact[],
  doc: Pick<PlanDocument, 'eingangSoll' | 'gewerk'> | undefined,
  heute: ISODate = today(),
): Terminnachweis {
  const rahmen = zeitrahmenDesLaufs(run, project);
  const t = (a: ISODate, b: ISODate) => tage(a, b, rahmen);
  const gewerk = doc?.gewerk ?? '';
  const warnungen: string[] = [];
  const basis = run.basis;
  if (!basis) warnungen.push('Für diesen Planlauf ist kein Basisplan festgelegt – der Gesamtverzug lässt sich nicht bestimmen.');
  else if (!basis.planEnde) warnungen.push('Das geplante Ende des Basisplans ließ sich nicht berechnen (der Regelweg endet nicht).');
  const basisFrist = (id: ID): number | null => (basis ? (basis.fristen[id] ?? null) : null);
  const steps = run.steps;
  const st = strukturVon(steps);
  const regel = regelErreichbar(steps, st);
  const schrittVon = new Map(steps.map((s) => [s.id, s]));
  const verlauf = verfolgen(steps);
  const verlaufIndex = new Map(verlauf.schritte.map((s, i) => [s.id, i]));
  const anfang = ersteSchritte(steps, st);
  // Nach einem Abbruch oder neuen Index gilt das Eingang Soll von damals (eingangSollFest)
  const eingangSoll = eingangSollDesLaufs(run, doc);
  const seiteOffen = (s: Pick<RunStep, 'roleName'>) => seiteFuerSchritt(s.roleName, rollen, gewerk);
  /** Person mit Firma (personMitFirma) – Momentaufnahme `name`, sonst der heutige Name. */
  const person = (contactId: ID | null, name?: string) => {
    const kontakt = contactId ? kontakte.find((c) => c.id === contactId) : undefined;
    return personMitFirma(name ?? kontaktName(kontakt), kontakt);
  };

  /** Art der ersten abgeschlossenen Ausführung eines Schritts (spätere sind Nacharbeit, siehe unten). */
  const artVon = (stepId: ID): AusfuehrungsArt => {
    if (basis && basisFrist(stepId) === null) return 'planaenderung';
    return regel.has(stepId) ? 'regel' : 'nacharbeit';
  };

  const roh: Roh[] = [];
  const hinzu = (
    a: Omit<Roh, 'schluessel' | 'art' | 'basisFrist' | 'istVorEingang' | 'dauer' | 'abweichung' | 'e' | 'i' | 'ende' | 'fertig' | 'sollGezaehlt' | 'abw' | 'mitEingangSoll' | 'anfang' | 'pos' | 'ausloeser' | 'terminwirksam'>,
  ) => {
    const ist = a.ist ?? a.soll ?? a.eingang;
    if (!ist) return;
    const e = a.eingang ?? a.soll ?? ist;
    const istAnfang = anfang.has(a.stepId) && a.durchlauf === 1 && a.blockDurchgang === 1;
    const mitEingangSoll = istAnfang && eingangSoll !== null;
    const offen = a.zustand !== 'erledigt' && a.zustand !== 'uebersprungen';
    // Steht der Schritt mit festem Eingang schon an, zählt sein Soll wie in den Listen („überfällig“)
    const beginntErst = a.zustand === 'prognose' || (a.zustand === 'laufend' && e > heute);
    // Abgeschlossen ist sie frühestens an ihrem Eingang (wie in recalcSollDaten) – offene zählen, wie sie sind
    const abschluss = !offen && a.eingang ? spaeter(ist, a.eingang) : ist;
    const istVorEingang = abschluss > ist;
    // Das Eingang Soll ist ein festes Datum – an ihm wird immer gemessen, auch wenn es vor dem Eingang liegt
    const amEingangSoll = mitEingangSoll && !a.sollManuell;
    const sollGezaehlt = a.soll && (beginntErst || (istVorEingang && !amEingangSoll)) ? spaeter(a.soll, e) : a.soll;
    // Der festgehaltene Abstand zum Soll gilt ab dem Ist. Vom Eingang bis zum Soll war es damals die Frist (Frist 0
    // an einem arbeitsfreien Tag: 1) – mit den heutigen freien Tagen gezählt, wanderte der Vorsprung mit ihnen
    const abstandDamals = istVorEingang && a.vorSollFest && !a.sollManuell && !mitEingangSoll;
    const abw = !sollGezaehlt
      ? 0
      : abstandDamals
        ? sollGezaehlt > abschluss
          ? -Math.max(1, a.frist)
          : 0
        : abweichungVomSoll(sollGezaehlt, abschluss, a.vorSollFest, rahmen);
    roh.push({
      ...a,
      ist,
      ...(istVorEingang ? { istVorEingang } : {}),
      schluessel: `${a.stepId}#${a.durchlauf}`,
      art: artVon(a.stepId),
      basisFrist: basis ? basisFrist(a.stepId) : a.frist,
      dauer: mitEingangSoll ? null : t(e, abschluss),
      abweichung: offen ? Math.max(0, abw) : abw,
      e,
      i: abschluss,
      ende: abschluss,
      fertig: spaeter(abschluss, e),
      sollGezaehlt,
      abw,
      mitEingangSoll,
      anfang: istAnfang,
      pos: 0,
      ausloeser: null,
      terminwirksam: false,
    });
  };

  // Frühere Durchläufe
  steps.forEach((s, k) => {
    for (const [n, h] of (s.historie ?? []).entries()) {
      if (!h.ist || (h.status !== 'erledigt' && h.status !== 'uebersprungen')) continue;
      hinzu({
        stepId: s.id,
        durchlauf: h.durchlauf,
        blockDurchgang: h.blockDurchgang ?? 1,
        name: h.name,
        roleName: h.roleName,
        seite: h.seite,
        kontaktName: person(h.contactId, h.kontaktName),
        parallel: s.parallel ?? null,
        zustand: h.status === 'erledigt' ? 'erledigt' : 'uebersprungen',
        eingang: h.eingang,
        eingangGeschaetzt: h.eingangGeschaetzt,
        soll: h.soll,
        sollManuell: h.sollManuell,
        sollGrund: h.sollManuell ? (h.sollGrund ?? '') : '',
        sollSeite: h.sollManuell ? (h.sollSeite ?? null) : null,
        vorSollFest: h.vorSollFest,
        ist: h.ist,
        frist: h.fristTage,
        antwort: h.antwort,
        antwortNacharbeit: h.antwortNacharbeit,
        // Nicht festgelegt zählt (und heißt) Planer, wie in ursacheVon
        nacharbeitSeite: h.antwortNacharbeit ? (h.nacharbeitSeite ?? 'planer') : null,
        verzugZuordnung: h.verzugZuordnung ?? [],
        seq: (Date.parse(h.beendetAm) || 0) / 1000 + k / 1000 - 1e12,
        endeGrund: h.grund,
        beendetAm: h.beendetAm,
        begonnenAm: s.historie![n - 1]?.beendetAm,
        erneutImBlock:
          Boolean(h.beendetAm) &&
          h.grund === 'wieder_geoeffnet' &&
          Boolean(s.parallel && st.bloecke.has(s.parallel.block)) &&
          ((s.historie![n + 1] ?? s).blockDurchgang ?? 1) === (h.blockDurchgang ?? 1),
      });
    }
  });
  // Laufender Durchlauf: abgeschlossene Schritte
  steps.forEach((s, k) => {
    if (!istErledigt(s) || !s.istDatum) return;
    const antwort = s.typ === 'entscheidung' ? (s.antworten.find((a) => a.id === s.gewaehlteAntwortId) ?? s.antworten[0]) : undefined;
    hinzu({
      stepId: s.id,
      durchlauf: s.durchlauf ?? 1,
      blockDurchgang: s.blockDurchgang ?? 1,
      name: s.name,
      roleName: s.abschlussInfo?.roleName ?? s.roleName,
      seite: s.abschlussInfo ? s.abschlussInfo.seite : seiteOffen(s),
      kontaktName: person(s.contactId, s.abschlussInfo?.kontaktName),
      parallel: s.parallel ?? null,
      zustand: s.status === 'erledigt' ? 'erledigt' : 'uebersprungen',
      eingang: s.eingangIst ?? s.eingangDatum,
      eingangGeschaetzt: s.eingangGeschaetzt ?? false,
      soll: s.sollDatum,
      sollManuell: s.sollManuell,
      sollGrund: s.sollManuell ? (s.sollGrund ?? '') : '',
      sollSeite: s.sollManuell ? (s.sollSeite ?? null) : null,
      vorSollFest: s.vorSollFest,
      ist: s.istDatum,
      frist: s.fristTage,
      antwort: antwort?.text ?? null,
      antwortNacharbeit: antwort?.nacharbeit ?? false,
      nacharbeitSeite: antwort?.nacharbeit ? (s.nacharbeitSeite ?? 'planer') : null,
      verzugZuordnung: s.verzugZuordnung ?? [],
      seq: (verlaufIndex.get(s.id) ?? steps.length + k) + 1e6,
      begonnenAm: s.historie?.at(-1)?.beendetAm,
    });
  });
  // Laufende und künftige Ausführungen laut Prognose – bei einem abgebrochenen Lauf
  // mit dem Stand am Tag des Abbruchs; was dann nicht überschritten war, entfällt unten
  const laufend = run.status === 'laufend';
  const abgebrochen = run.status === 'abgebrochen';
  const stichtag = laufend ? heute : abgebrochen ? run.abbruchDatum : null;
  /** Die Prognose reicht nicht bis zum Ende – was noch kommt, ist dann unbekannt. */
  let prognoseOffen = false;
  /** Der Verzug der beim Abbruch offenen Schritte lässt sich nicht bestimmen. */
  let offeneFehlen = abgebrochen && !stichtag;
  if (stichtag) {
    // Mit dem Abbruch gab es keine Antwort mehr: Eine nur vorgemerkte lenkt den Weg nicht und zählt nicht
    const stand = abgebrochen
      ? { ...run, steps: steps.map((s) => (istErledigt(s) || !s.gewaehlteAntwortId ? s : { ...s, gewaehlteAntwortId: null })) }
      : run;
    const pg = prognose(stand, project, { eingangSoll }, stichtag);
    if (pg.fehler && laufend) {
      prognoseOffen = true;
      warnungen.push('Die Prognose endet nicht (Schleife bzw. zu viele Schritte) – das Ende ist unsicher.');
    }
    const anstehend = new Set(aktuelleSchritte(run).map((s) => s.id));
    // Bricht die Prognose vorher ab (Schleife), kann ein überschrittener Schritt darin fehlen
    offeneFehlen =
      abgebrochen &&
      aktuelleSchritte(run).some(
        (s) => s.sollDatum && s.sollDatum < stichtag && !pg.ausfuehrungen.some((a) => a.stepId === s.id && a.durchlauf === (s.durchlauf ?? 1)),
      );
    pg.ausfuehrungen.forEach((a, k) => {
      const s = schrittVon.get(a.stepId);
      const imDurchlauf = Boolean(s && (s.durchlauf ?? 1) === a.durchlauf);
      const jetzt = imDurchlauf && anstehend.has(a.stepId);
      // Ein Soll von Hand gilt im laufenden Durchlauf des Schritts – auch an einem
      // Schritt, der noch nicht ansteht (die Prognose erledigt ihn an diesem Soll, frühestens am Eingang)
      const vonHand = imDurchlauf && Boolean(s?.sollManuell && s.sollDatum);
      const zustand = !jetzt ? 'prognose' : laufend ? 'laufend' : a.soll < stichtag ? 'offen_bei_abbruch' : 'prognose';
      hinzu({
        stepId: a.stepId,
        durchlauf: a.durchlauf,
        blockDurchgang: a.blockDurchgang,
        name: a.name,
        roleName: a.roleName,
        seite: seiteOffen(a),
        kontaktName: s ? person(s.contactId) : '',
        parallel: a.parallel ?? s?.parallel ?? null,
        zustand,
        eingang: a.eingang,
        eingangGeschaetzt: jetzt ? (s?.eingangGeschaetzt ?? false) : false,
        soll: a.soll,
        sollManuell: vonHand,
        sollGrund: vonHand ? (s?.sollGrund ?? '') : '',
        sollSeite: vonHand ? (s?.sollSeite ?? null) : null,
        // Beim Abbruch überschritten: gezählt bis zum Abbruch, auch bei einem späteren Eingang
        ist: zustand === 'offen_bei_abbruch' ? stichtag : a.ist,
        frist: a.frist,
        antwort: laufend ? a.antwort : null,
        antwortNacharbeit: laufend && a.antwortNacharbeit,
        nacharbeitSeite: laufend && a.antwortNacharbeit ? 'planer' : null,
        verzugZuordnung: jetzt ? (s?.verzugZuordnung ?? []) : [],
        seq: k + 2e6,
      });
    });
  }

  roh.sort(vergleich);
  roh.forEach((a, k) => (a.pos = k));
  const nachSchluessel = new Map(roh.map((a) => [a.schluessel, a]));

  /*
   * Eine weitere Ausführung eines Schritts ist Nacharbeit – aber nur, wenn es
   * eine frühere abgeschlossene Ausführung gibt. Ein Durchlauf, der begonnen,
   * aber nie abgeschlossen wurde (etwa der anstehende Nachfolger beim Wieder
   * öffnen), hinterlässt einen Historieneintrag ohne Ist und erhöht den
   * Durchlauf; die erste tatsächliche Ausführung zählt dann wie im ersten
   * Durchlauf gegen den Basisplan.
   */
  const vorherVon = new Map<Roh, Roh>();
  for (const a of roh) {
    let vorher: Roh | null = null;
    for (const b of roh) {
      if (b.stepId === a.stepId && b.durchlauf < a.durchlauf && (!vorher || b.durchlauf > vorher.durchlauf)) vorher = b;
    }
    if (vorher) {
      vorherVon.set(a, vorher);
      a.art = 'nacharbeit';
    }
  }

  /**
   * Auslösende Entscheidung einer Nacharbeit: die zuletzt davor mit
   * Nacharbeit-Antwort beendete (im Block bevorzugt im selben Zweig), frühestens
   * mit dem Abschluss der Ausführung, die die Nacharbeit wiederholt (`ab`).
   */
  const ausloeserVon = (
    pos: number,
    eingang: ISODate,
    lage: { parallel: Parallel | null; blockDurchgang: number } | null,
    ab: ISODate | null,
  ): Roh | null => {
    let gefunden: Roh | null = null;
    let imZweig: Roh | null = null;
    for (const d of roh) {
      if (d.pos >= pos || !d.antwortNacharbeit || d.fertig > eingang || (ab !== null && d.fertig < ab)) continue;
      if (!gefunden || d.pos > gefunden.pos) gefunden = d;
      if (
        lage?.parallel &&
        d.parallel?.block === lage.parallel.block &&
        d.parallel.zweig === lage.parallel.zweig &&
        d.blockDurchgang === lage.blockDurchgang &&
        (!imZweig || d.pos > imZweig.pos)
      )
        imZweig = d;
    }
    return imZweig ?? gefunden;
  };
  const ursacheVon = (d: Roh | null): Seite => d?.nacharbeitSeite ?? 'planer';
  for (const a of roh) {
    if (a.art !== 'nacharbeit') continue;
    const vorher = vorherVon.get(a);
    // Erneute Bearbeitung nach „Wieder öffnen“: keine Entscheidung hat sie ausgelöst (Vorgabe Planer)
    if (vorher?.endeGrund === 'wieder_geoeffnet') continue;
    const d = ausloeserVon(a.pos, a.e, a, vorher ? vorher.fertig : null);
    if (d) a.ausloeser = { schluessel: d.schluessel, name: d.name, antwort: d.antwort };
  }

  /* -------- Einheiten: Einzelausführungen, Blockdurchgänge und ihre Nachläufe -------- */

  interface Einheit extends Folge {
    art: 'einzel' | 'block';
    ausf: Roh[];
    block: ID | null;
    blockDurchgang: number;
    /** 0 = Einzelausführung bzw. der Block selbst, ab 1 ein Nachlauf (siehe nachlaeufe). */
    nachlauf: number;
    ende: ISODate;
    pos: number;
  }
  const einheiten: Einheit[] = [];
  const bloeckeNachSchluessel = new Map<string, Einheit>();
  const nachlaufVon = nachlaeufe(roh, steps, st, verlaufIndex);
  for (const a of roh) {
    if (!a.parallel || !st.bloecke.has(a.parallel.block)) {
      einheiten.push({
        art: 'einzel', ausf: [a], block: null, blockDurchgang: 1, nachlauf: 0, e: a.e, i: a.i, ende: a.i, fertig: a.fertig,
        anfang: a.anfang, durchlauf: a.durchlauf, seq: a.seq, pos: 0,
      });
      continue;
    }
    const nachlauf = nachlaufVon.get(a)?.nummer ?? 0;
    const k = `${a.parallel.block}#${a.blockDurchgang}#${nachlauf}`;
    const vorhanden = bloeckeNachSchluessel.get(k);
    if (vorhanden) {
      vorhanden.ausf.push(a);
      if (a.e < vorhanden.e) vorhanden.e = a.e;
      vorhanden.ende = spaeter(vorhanden.ende, a.i);
      vorhanden.i = vorhanden.ende;
      vorhanden.fertig = spaeter(vorhanden.fertig, a.fertig);
      vorhanden.anfang = vorhanden.anfang || a.anfang;
      vorhanden.durchlauf = Math.min(vorhanden.durchlauf, a.durchlauf);
      vorhanden.seq = Math.min(vorhanden.seq, a.seq);
    } else {
      const neu: Einheit = {
        art: 'block',
        ausf: [a],
        block: a.parallel.block,
        blockDurchgang: a.blockDurchgang,
        nachlauf,
        e: a.e,
        i: a.i,
        ende: a.i,
        fertig: a.fertig,
        anfang: a.anfang,
        durchlauf: a.durchlauf,
        seq: a.seq,
        pos: 0,
      };
      bloeckeNachSchluessel.set(k, neu);
      einheiten.push(neu);
    }
  }
  /** Ausführungen eines Blocks je Zweig, in Abschlussreihenfolge. */
  const zweigeVon = (u: Einheit) => {
    const nummern = [...new Set(u.ausf.map((a) => a.parallel!.zweig))].sort((x, y) => x - y);
    return nummern.map((zweig) => ({ zweig, ausf: u.ausf.filter((a) => a.parallel!.zweig === zweig) }));
  };
  // Ein Block endet mit dem Abschluss seines spätesten Zweigs
  for (const u of einheiten) {
    if (u.art === 'block') u.ende = zweigeVon(u).reduce((x, z) => spaeter(x, z.ausf[z.ausf.length - 1].i), u.e);
  }
  /*
   * Terminbestimmende Kette: Auf oberster Ebene und in jedem Zweig folgen die
   * Ausführungen in Abschlussreihenfolge aufeinander – jede beginnt mit dem
   * Abschluss der vorigen (`i`, frühestens ihr Eingang). Liegt ein Eingang vor dem
   * Abschluss der vorigen (etwa nach einem später berichtigten Ist), ergibt sich eine
   * negative Übergabe, also ein Zeitgewinn; die Summe bleibt so stets genau.
   */
  // Ein Nachlauf steht hinter allem, was mit ihm seine Geltung verlor – auch wenn sein Eingang davor
  // liegt –, bei gleichen Daten vor dem, was nach ihm kommt
  for (const u of einheiten.filter((x) => x.nachlauf > 0).sort((x, y) => x.nachlauf - y.nachlauf)) {
    Object.assign(u, { anfang: false, durchlauf: 1 });
    const { dahinter } = nachlaufVon.get(u.ausf[0])!;
    for (const x of einheiten.filter((y) => y.ausf.some((a) => dahinter.includes(a)))) {
      if (vergleich(x, u) >= 0) Object.assign(u, { fertig: x.fertig, e: spaeter(u.e, x.e), durchlauf: x.durchlauf, seq: x.seq });
    }
  }
  einheiten.sort((a, b) => vergleich(a, b) || a.nachlauf - b.nachlauf);
  einheiten.forEach((u, k) => {
    u.pos = k;
    // War ein Nachlauf vor dem letzten Abschluss davor fertig, verschiebt er nichts
    if (u.nachlauf > 0 && k > 0) u.ende = spaeter(u.ende, einheiten[k - 1].ende);
  });
  const ende = einheiten.length > 0 ? einheiten[einheiten.length - 1].ende : null;

  /* -------- Posten -------- */

  const posten: NachweisPosten[] = [];
  const bloecke: BlockBilanz[] = [];
  const prognoseVon = (a: Roh) => a.zustand === 'laufend' || a.zustand === 'prognose';
  const neuerPosten = (
    liste: NachweisPosten[],
    a: Roh,
    art: PostenArt,
    wert: number,
    seite: Seite | null,
    text: string,
  ) => {
    if (wert === 0) return;
    if (wert < 0) {
      liste.push({ art: 'zeitgewinn', schluessel: a.schluessel, text, tage: -wert, gezaehlt: 0, seite: null, prognose: prognoseVon(a) });
      return;
    }
    liste.push({ art, schluessel: a.schluessel, text, tage: wert, gezaehlt: 0, seite, prognose: prognoseVon(a) });
  };

  /** Bei einem abgebrochenen Lauf entfallen die Ausführungen, zu denen es nicht mehr kam. */
  const entfaellt = (a: Roh) => abgebrochen && a.zustand === 'prognose';
  /** Beim Abbruch war der Block nicht fertig – ein Zeitgewinn aus seinem Ende wäre nur erwartet. */
  const unfertig = (u: Einheit) => abgebrochen && u.ausf.some((a) => a.zustand === 'prognose' || a.zustand === 'offen_bei_abbruch');

  /** Summe der Kalender-Abweichungen außerhalb paralleler Blöcke (geht in `kalenderLauf` ein). */
  let kalenderAusfuehrungen = 0;
  /**
   * Soll ohne Eingriff von Hand, das von Eingang + Frist mit den heutigen
   * freien Tagen abweicht: Es ist mit den damaligen festgehalten (erledigt,
   * frühere Durchläufe) – „Kalender geändert“, Vorgabe Auftraggeber. An einer
   * vor dem Soll erledigten Ausführung zählen nur die freien Tage bis zum Ist.
   * Außerhalb eines Blocks geht der Betrag in `kalenderLauf` ein (dort
   * verrechnet mit dem nachgerechneten Ende des Basisplans); im Block zählt er
   * wie die übrigen Posten nur bis zum Blockverzug (ein früheres Soll steckt
   * dort schon im Blockverzug).
   */
  const kalenderVerschoben = (liste: NachweisPosten[], a: Roh, wert: number, imBlock: boolean) => {
    if (wert === 0) return;
    if (!imBlock) {
      kalenderAusfuehrungen += wert;
      return;
    }
    if (wert > 0) {
      liste.push({
        art: 'kalender',
        schluessel: a.schluessel,
        text: 'Soll mit den damaligen freien Tagen festgehalten',
        tage: wert,
        gezaehlt: 0,
        seite: 'auftraggeber',
        prognose: prognoseVon(a),
      });
    }
  };

  /**
   * Posten einer Ausführung (ohne die Übergabe davor): Soll von Hand bzw.
   * verschobenes Soll, und – je nachdem, ob ihre Frist geplant war (`geplant`)
   * – Friständerung + Abweichung oder Nacharbeit/Planänderung + Überschreitung.
   * `lage`: im Nachlauf eines Blocks (siehe nachlaeufe) als Fortsetzung im Zweig
   * (`nachlauf`) oder neu begonnen (`nachlauf_beginn`), bzw. als erste Ausführung
   * danach (`nach_nachlauf`).
   */
  const postenVon = (
    a: Roh,
    geplant: boolean,
    uebergabe: number,
    vor: Roh | null,
    imBlock: boolean,
    lage?: 'nachlauf_beginn' | 'nachlauf' | 'nach_nachlauf',
  ): NachweisPosten[] => {
    const liste: NachweisPosten[] = [];
    const fs = fristSoll(a.e, a.frist, rahmen);
    const rundung = t(a.e, fs) - a.frist; // Frist 0 an einem arbeitsfreien Tag
    const ueb = uebergabe + rundung;
    neuerPosten(
      liste,
      a,
      'uebergabe',
      ueb,
      a.eingangGeschaetzt ? null : (vor?.seite ?? null),
      a.eingangGeschaetzt
        ? `Eingang bei der Umstellung geschätzt (Altbestand) – ${ueb < 0 ? vorAbschlussText(vor) : 'Zeit seit dem Vorgänger'}`
        : lage === 'nachlauf_beginn' && uebergabe > 0
          ? `Zeit zwischen dem Abschluss von „${vor?.name}“ und der erneuten Bearbeitung im Block`
          : lage === 'nach_nachlauf' && ueb < 0
            ? ueberschneidungText(vor)
            : ueb < 0
              ? `Eingang ${vorAbschlussText(vor)}`
              : 'Eingang später als der Abschluss des Vorgängers',
    );
    // Was von Eingang + Frist bis zum Ist nicht Abweichung vom Soll ist – t(fs, Soll), außer
    // vor dem Soll erledigt mit festgehaltenem Abstand (freie Tage zwischen Ist und Soll zählen nicht)
    const abw = a.abw;
    const sollVerschoben = a.sollGezaehlt ? t(fs, a.i) - abw : 0;
    if (a.sollManuell) neuerPosten(liste, a, 'soll_hand', sollVerschoben, sollHandSeite(a), sollHandText(a));
    else kalenderVerschoben(liste, a, sollVerschoben, imBlock);
    if (geplant) {
      const b = a.basisFrist ?? a.frist;
      neuerPosten(liste, a, 'planaenderung', a.frist - b, 'auftraggeber', `Frist gegenüber dem Basisplan geändert (${b} → ${a.frist})`);
      neuerPosten(liste, a, 'frist', abw, a.seite, abw >= 0 ? 'Frist überschritten' : 'Vor dem Soll erledigt');
    } else {
      const zusatz = a.frist + Math.min(0, abw);
      if (a.art === 'planaenderung') {
        neuerPosten(liste, a, 'planaenderung', zusatz, 'auftraggeber', 'Zusätzlicher Schritt (nicht im Basisplan)');
      } else {
        const ausloeser = a.ausloeser ? nachSchluessel.get(a.ausloeser.schluessel) ?? null : null;
        neuerPosten(
          liste,
          a,
          'nacharbeit',
          zusatz,
          ursacheVon(ausloeser),
          ausloeser
            ? `Nacharbeit nach „${ausloeser.name}“${ausloeser.antwort ? ` (${ausloeser.antwort})` : ''}`
            : lage === 'nachlauf_beginn' || lage === 'nachlauf'
              ? `Nacharbeit nach Abschluss des Blocks (${vorherVon.has(a) ? 'erneute Bearbeitung' : 'erst danach abgeschlossen'})`
              : 'Nacharbeit (erneute Bearbeitung)',
        );
      }
      if (abw > 0) neuerPosten(liste, a, 'frist', abw, a.seite, 'Frist überschritten');
    }
    return liste;
  };

  /** Die zuletzt fertige Ausführung einer Einheit – ihre Seite gilt für die Übergabe danach. */
  const letzteAusfuehrung = (u: Einheit | null): Roh | null => {
    if (!u) return null;
    let letzte = u.ausf[0];
    for (const a of u.ausf) if (a.i > letzte.i || (a.i === letzte.i && a.pos > letzte.pos)) letzte = a;
    // Ein Nachlauf, der schon vor dem letzten Abschluss davor fertig war, bestimmt nichts
    if (u.nachlauf > 0 && u.pos > 0 && letzte.i < u.ende) return letzteAusfuehrung(einheiten[u.pos - 1]);
    return letzte;
  };

  const zaehlen = (liste: NachweisPosten[]) => {
    for (const p of liste) p.gezaehlt = p.tage;
  };
  /**
   * Zählt vom letzten Posten rückwärts, bis `tageGesamt` erreicht ist – ein
   * Zeitgewinn darunter zählt nicht für sich. Zählt nur ein Stück der Ausführung
   * (WegStueck), gilt die Zeit darin: `luecke` Tage der Übergabe vorn, und die
   * letzten `danach` Tage liegen hinter dem Stück.
   */
  const zaehlenBis = (liste: NachweisPosten[], tageGesamt: number, luecke = 0, danach = 0) => {
    if (luecke > 0) liste[0].gezaehlt = luecke;
    let rest = tageGesamt - luecke;
    for (let k = liste.length - 1; k >= 0 && rest > 0; k--) {
      const p = liste[k];
      if (p.art === 'zeitgewinn') continue;
      const frei = p.tage - p.gezaehlt;
      const n = Math.min(Math.max(0, frei - danach), rest);
      danach = Math.max(0, danach - frei);
      p.gezaehlt += n;
      rest -= n;
    }
  };

  /**
   * Liegt der geplante Abschluss des ersten Schritts (etwa das Eingang Soll)
   * auf einem arbeitsfreien Tag, rollt im Basisplan eine folgende Frist 0 auf
   * den nächsten Arbeitstag – ein Tag, den der Lauf nicht braucht, wenn der
   * erste Schritt an einem Arbeitstag endet. Nur dort kann der Basisplan so
   * runden; alle späteren Termine des Basisplans liegen auf Arbeitstagen.
   */
  const planRundung = (stepId: ID, geplant: ISODate): number => {
    let i = st.index.get(stepId);
    if (i === undefined || st.lage[i]) return 0;
    // Nachfolger im Regelweg – eingefügte Schritte (nicht im Basisplan) gab es damals nicht
    let f: ReturnType<typeof nachfolger> | null = null;
    for (let n = 0; n < steps.length; n++) {
      const s = steps[i];
      const ziel = basis && basisFrist(s.id) === null ? zielDesEingefuegten(steps, i, st) : s.typ === 'entscheidung' && s.antworten.length > 0 ? s.antworten[0].ziel : s.naechster;
      f = nachfolger(steps, i, ziel, st);
      if (f.art !== 'schritt' || st.lage[f.index] || !basis || basisFrist(steps[f.index].id) !== null) break;
      i = f.index;
    }
    if (!f || f.art !== 'schritt') return 0;
    const frist = (id: ID) => (basis ? basisFrist(id) : null) ?? schrittVon.get(id)?.fristTage ?? 0;
    const rundung = (id: ID) => t(geplant, fristSoll(geplant, frist(id), rahmen)) - frist(id);
    const lage = st.lage[f.index];
    if (!lage) return rundung(steps[f.index].id);
    const plan = blockPlan(steps, st, lage.block.id, (id) => (basis ? basisFrist(id) : (schrittVon.get(id)?.fristTage ?? null)));
    return plan.zweige.reduce((m, z) => Math.max(m, z.dauer + rundung(z.erster)), 0) - plan.dauer;
  };

  /**
   * Geplantes Soll eines ersten Schritts (Frist `frist` im Basisplan) laut
   * Basisplan: das Eingang Soll – auch vor dem Start des Laufs, der Basisplan
   * rechnet immer ab dort (basisplanFestlegen) –, sonst Anker + Frist.
   */
  const basisErsterSoll = (frist: number): ISODate | null => {
    if (!basis) return null;
    const mitSoll = eingangSollDesBasisplans(basis, run);
    return mitSoll ? mitSoll : fristSoll(basis.anker, frist, rahmen);
  };

  /**
   * Posten eines ersten Schritts – des ersten Einzelschritts bzw. eines
   * Zweiganfangs mit Eingang Soll, wenn der Lauf mit einem Block beginnt. Er
   * wird nicht an Eingang + Frist gemessen, sondern an seinem geplanten Soll
   * laut Basisplan: Verschiebung des Termins, Soll von Hand, Abweichung vom Soll.
   */
  const postenErster = (a: Roh, imBlock: boolean): NachweisPosten[] => {
    const liste: NachweisPosten[] = [];
    const geplant = basisErsterSoll(a.basisFrist ?? a.frist);
    // Das Soll ohne Eingriff von Hand – mit Eingang Soll dieses selbst
    const ohneHand = a.sollManuell
      ? a.mitEingangSoll && eingangSoll
        ? eingangSoll
        : fristSoll(a.e, a.frist, rahmen)
      : (a.sollGezaehlt ?? a.i);
    // Ohne Eingang Soll: Eingang + Frist mit den heutigen freien Tagen – ein davon
    // abweichendes, beim Erledigen festgehaltenes Soll ist „Kalender geändert“
    const regelSoll = !a.sollManuell && !a.mitEingangSoll && a.soll ? fristSoll(a.e, a.frist, rahmen) : ohneHand;
    if (geplant) {
      neuerPosten(
        liste,
        a,
        'erster_termin',
        t(geplant, regelSoll),
        'auftraggeber',
        a.mitEingangSoll ? 'Eingang Soll gegenüber dem Basisplan verschoben' : 'Termin des ersten Schritts gegenüber dem Basisplan verschoben',
      );
    }
    // Gemessen wird am Soll von Hand, sonst am Soll ohne Eingriff – die drei Posten ergeben zusammen geplant → Ist
    const abw = a.abw;
    if (!a.sollManuell) kalenderVerschoben(liste, a, t(regelSoll, a.i) - abw, imBlock);
    else if (a.sollGezaehlt) neuerPosten(liste, a, 'soll_hand', t(ohneHand, a.sollGezaehlt), sollHandSeite(a), sollHandText(a));
    neuerPosten(liste, a, 'frist', abw, a.seite, abw >= 0 ? (a.mitEingangSoll ? 'Eingang nach dem Eingang Soll' : 'Frist überschritten') : 'Vor dem Soll erledigt');
    return liste;
  };

  /**
   * Beginn laut Basisplan (Anker), wenn der Lauf mit einem Schritt beginnt, der
   * erst später vor dem ersten eingefügt wurde – sonst null. Nur ohne Eingang
   * Soll: Mit einem gilt es für den eingefügten Schritt, er zählt dann wie ein erster –
   * ebenso, wenn schon der Beginn des Basisplans als Nacharbeit zählt (sonst stünde
   * derselbe Verzug zweimal da).
   */
  const vornEingefuegt = (a: Roh): ISODate | null =>
    basis && a.basisFrist === null && !a.mitEingangSoll && !eingangSollDesBasisplans(basis, run) && !beginnIstNacharbeit(a.stepId)
      ? basis.anker
      : null;

  /** Führt der vorn eingefügte Schritt nur über eine Nacharbeit-Antwort zum ersten Schritt des Basisplans? */
  const beginnIstNacharbeit = (stepId: ID): boolean => {
    let i = st.index.get(stepId);
    for (let n = 0; n < steps.length && i !== undefined; n++) {
      if (basisFrist(steps[i].id) !== null) return !regel.has(steps[i].id);
      const f = nachfolger(steps, i, zielDesEingefuegten(steps, i, st), st);
      i = f.art === 'schritt' ? f.index : undefined;
    }
    return false;
  };

  /**
   * Posten eines vor dem ersten eingefügten Schritts: Im Basisplan begann der
   * Lauf am Anker mit dem Schritt danach – der eingefügte zählt wie an jeder
   * anderen Stelle als zusätzlicher Schritt. Ein verschobener Beginn und eine
   * Frist 0 an einem arbeitsfreien Tag stehen davor.
   */
  const postenVorn = (a: Roh, anker: ISODate): NachweisPosten[] => {
    const liste: NachweisPosten[] = [];
    const rundung = t(a.e, fristSoll(a.e, a.frist, rahmen)) - a.frist;
    neuerPosten(liste, a, 'erster_termin', t(anker, a.e) + rundung, 'auftraggeber', 'Beginn gegenüber dem Basisplan verschoben');
    return [...liste, ...postenVon(a, false, -rundung, null, false)];
  };

  /**
   * Warum im Nachlauf ein Teil der Posten nicht zählt (`restGrund`). Der ungezählte Rest setzt sich
   * zusammen aus der verstrichenen, aber nicht gezählten Zeit (`daneben` – sie lief neben dem Weg),
   * dem Zeitgewinn der Ausführung und den Tagen, um die ihr festgehaltenes Soll vor Eingang + Frist
   * mit den heutigen freien Tagen (`fs`) liegt (kein Posten, siehe kalenderVerschoben). Genannt wird
   * ein Grund nur, wenn er den ganzen Rest erklärt.
   */
  const restBegruenden = (liste: NachweisPosten[], daneben: number, a: Roh, fs: ISODate) => {
    const summe = (gewinn: boolean, wert: (p: NachweisPosten) => number) =>
      liste.filter((p) => (p.art === 'zeitgewinn') === gewinn).reduce((n, p) => n + wert(p), 0);
    const rest = summe(false, (p) => p.tage - p.gezaehlt);
    const gewinn = summe(true, (p) => p.tage);
    const entfallen = a.sollGezaehlt && !a.sollManuell ? Math.max(0, a.abw - t(fs, a.i)) : 0;
    const grund: NachweisPosten['restGrund'] =
      daneben > 0 && rest === daneben
        ? 'parallel'
        : daneben <= 0 && gewinn > 0 && entfallen === 0
          ? 'zeitgewinn'
          : daneben <= 0 && gewinn === 0 && entfallen > 0
            ? 'kalender'
            : 'ohne_wirkung';
    for (const p of liste) {
      if (p.gezaehlt >= p.tage) continue;
      p.restGrund = p.art !== 'zeitgewinn' || (grund === 'zeitgewinn' && rest === gewinn) ? grund : 'ohne_wirkung';
    }
  };

  /**
   * Nachlauf eines Blocks: Im Basisplan hat er keine Dauer – jeder Tag seit dem
   * letzten Abschluss davor (`pred`) zählt, verteilt entlang des Wegs, der sein
   * Ende bestimmt hat (wegImNachlauf). Was daneben lief oder sich mit den
   * Schritten davor überschnitt, ist aufgefangen, kein Zeitgewinn.
   */
  const nachlaufRechnen = (u: Einheit, pred: Einheit | null) => {
    const eingang = u.ausf.reduce((x, a) => (a.e < x ? a.e : x), u.ausf[0].e);
    const beginn = pred ? pred.ende : eingang;
    const weg = wegImNachlauf(u.ausf, beginn, u.ende);
    for (const { zweig, ausf } of zweigeVon(u)) {
      ausf.forEach((a, k) => {
        const w = weg.get(a);
        const vor = w ? w.vor : k > 0 ? ausf[k - 1] : null;
        // Ein Eingang Soll galt für den Block selbst – hier zählt Eingang + Frist
        const fs = fristSoll(a.e, a.frist, rahmen);
        const gemessen = a.mitEingangSoll && !a.sollManuell ? { ...a, sollGezaehlt: fs, abw: t(fs, a.i) } : a;
        const luecke = w ? Math.max(0, t(w.ab, a.e < w.bis ? a.e : w.bis)) : vor ? Math.max(0, t(vor.i, a.e)) : 0;
        const eigen = vor?.parallel?.zweig === zweig;
        const liste = postenVon(gemessen, false, luecke, vor ?? letzteAusfuehrung(pred), true, eigen ? 'nachlauf' : 'nachlauf_beginn');
        if (w) {
          a.terminwirksam = true;
          zaehlenBis(liste, t(w.ab, w.bis), luecke, t(w.bis, a.i));
        }
        restBegruenden(liste, luecke + t(a.e, a.i) - (w ? t(w.ab, w.bis) : 0), gemessen, fs);
        posten.push(...liste);
      });
    }
  };

  let vorige: Einheit | null = null;
  for (const u of einheiten) {
    const pred = vorige;
    vorige = u;
    const istErste = einheiten[0] === u;
    const uebergabe = pred ? t(pred.ende, u.e) : 0;
    const letzteDavor = letzteAusfuehrung(pred);

    if (u.art === 'einzel') {
      const a = u.ausf[0];
      a.terminwirksam = true;
      let liste: NachweisPosten[];
      if (istErste) {
        const vorn = vornEingefuegt(a);
        liste = vorn ? postenVorn(a, vorn) : postenErster(a, false);
        const geplant = vorn ?? basisErsterSoll(a.basisFrist ?? a.frist);
        if (geplant) {
          neuerPosten(liste, a, 'zeitgewinn', -planRundung(a.stepId, geplant), null, 'Basisplan: Frist 0 nach einem arbeitsfreien Tag eingeplant');
        }
      } else {
        liste = postenVon(a, a.art === 'regel', uebergabe, letzteDavor, false, pred?.nachlauf ? 'nach_nachlauf' : undefined);
      }
      zaehlen(liste);
      posten.push(...liste);
      continue;
    }

    if (u.nachlauf > 0) {
      nachlaufRechnen(u, pred);
      continue;
    }

    // Paralleler Block
    const blockId = u.block!;
    const plan = blockPlan(steps, st, blockId, (id) => (basis ? basisFrist(id) : (schrittVon.get(id)?.fristTage ?? null)));
    const blockStart = st.bloecke.get(blockId)!.start;
    // Erneuter Blockdurchgang: Nacharbeit nur, wenn ein früherer Durchgang dieses Blocks ausgeführt wurde
    let frueher: Einheit | null = null;
    for (const x of einheiten) {
      // Bei gleichem Durchgang die spätere Einheit: der letzte Nachlauf dieses Durchgangs
      if (x.block === blockId && x.blockDurchgang < u.blockDurchgang && (!frueher || x.blockDurchgang >= frueher.blockDurchgang)) frueher = x;
    }
    const blockArt: 'regel' | 'nacharbeit' = frueher || !regel.has(steps[blockStart].id) ? 'nacharbeit' : 'regel';
    const ersteAusf = u.ausf.reduce((x, a) => (a.e < x.e || (a.e === x.e && a.pos < x.pos) ? a : x), u.ausf[0]);
    const blockListe: NachweisPosten[] = [];
    /*
     * Beginnt der Lauf mit diesem Block und hat der Eintrag ein Eingang Soll,
     * haben die Zweiganfänge keine Frist, sondern genau dieses Datum (siehe
     * recalcSollDaten) – so rechnet auch der Basisplan. Dann wird jeder
     * Zweiganfang wie ein erster Einzelschritt an seinem geplanten Soll
     * gemessen und der Block an seinem geplanten Ende laut Basisplan, nicht an
     * Beginn + Dauer.
     */
    const anfangMitEingangSoll = istErste && Boolean(basis) && u.ausf.some((a) => a.mitEingangSoll);
    if (istErste && basis && !anfangMitEingangSoll) {
      neuerPosten(blockListe, ersteAusf, 'erster_termin', t(basis.anker, u.e), 'auftraggeber', 'Beginn gegenüber dem Basisplan verschoben');
    }
    neuerPosten(
      blockListe,
      ersteAusf,
      'uebergabe',
      uebergabe,
      ersteAusf.eingangGeschaetzt ? null : (letzteDavor?.seite ?? null),
      uebergabe >= 0
        ? 'Eingang des Blocks später als der Abschluss des Vorgängers'
        : pred?.nachlauf
          ? ueberschneidungText(letzteDavor)
          : `Eingang des Blocks ${vorAbschlussText(letzteDavor)}`,
    );
    if (blockArt === 'nacharbeit') {
      // Wodurch der frühere Durchgang endete: Grund der zuletzt abgeschlossenen Ausführung darin
      const letzte = frueher ? frueher.ausf.reduce((x, a) => (a.pos > x.pos ? a : x), frueher.ausf[0]) : null;
      const ab = frueher ? frueher.ausf.reduce((x, a) => (a.fertig < x ? a.fertig : x), frueher.ausf[0].fertig) : null;
      const d = letzte?.endeGrund === 'wieder_geoeffnet' ? null : ausloeserVon(ersteAusf.pos, u.e, null, ab);
      neuerPosten(
        blockListe,
        ersteAusf,
        'block_nacharbeit',
        plan.dauer,
        ursacheVon(d),
        d ? `Block erneut durchlaufen nach „${d.name}“${d.antwort ? ` (${d.antwort})` : ''}` : 'Block erneut durchlaufen',
      );
    }

    // Zweige: je Zweig seine Ausführungen in Abschlussreihenfolge; die erste
    // Ausführung eines Schritts auf dem Regelweg des Zweigs ist geplant (bzw.
    // im erneuten Durchgang durch die Nacharbeit des Blocks abgedeckt)
    const zweige = zweigeVon(u).map(({ zweig, ausf }) => {
      const gesehen = new Set<ID>();
      const liste: NachweisPosten[] = [];
      let vor: Roh | null = null;
      for (const a of ausf) {
        const grund = plan.regelweg.has(a.stepId) && !gesehen.has(a.stepId);
        gesehen.add(a.stepId);
        if (anfangMitEingangSoll && a.mitEingangSoll) liste.push(...postenErster(a, true));
        else liste.push(...postenVon(a, grund, t(vor ? vor.i : u.e, a.e), vor ?? letzteDavor, true));
        vor = a;
      }
      const eigene = liste.reduce((s, p) => s + (p.art === 'zeitgewinn' ? -p.tage : p.tage), 0);
      return { zweig, ausf, liste, ende: vor ? vor.i : u.e, eigene };
    });
    let massgeblich = zweige[0];
    for (const z of zweige) {
      if (z.ende > massgeblich.ende || (z.ende === massgeblich.ende && z.eigene > massgeblich.eigene)) massgeblich = z;
    }
    const plusTage = (d: ISODate, n: number) => addDays(d, n, true, rahmen.feiertage);
    // Mit Eingang Soll: je Zweig das geplante Soll des Zweiganfangs + die Fristen der übrigen Schritte, davon das späteste
    const geplantesEnde = anfangMitEingangSoll
      ? plan.zweige.reduce<ISODate>((spaetestes, z) => {
          const fristErster = basisFrist(z.erster);
          const soll = basisErsterSoll(fristErster ?? schrittVon.get(z.erster)?.fristTage ?? 0) ?? u.e;
          return spaeter(spaetestes, plusTage(soll, z.dauer - (fristErster ?? 0)));
        }, '')
      : plusTage(u.e, plan.dauer);
    const verzug = t(geplantesEnde, u.ende);
    for (const z of zweige) for (const a of z.ausf) a.terminwirksam = z === massgeblich;
    zaehlen(blockListe);
    if (verzug >= 0) {
      // Von der spätesten Ausführung des maßgeblichen Zweigs rückwärts, bis der
      // Blockverzug erreicht ist; der Rest ist durch den Puffer aufgefangen
      zaehlenBis(massgeblich.liste, verzug);
    } else if (!unfertig(u)) {
      blockListe.push({
        art: 'zeitgewinn',
        schluessel: ersteAusf.schluessel,
        text: 'Block früher fertig als geplant',
        tage: -verzug,
        gezaehlt: -verzug,
        seite: null,
        prognose: prognoseVon(ersteAusf),
      });
    }
    posten.push(...blockListe, ...zweige.flatMap((z) => z.liste));
    bloecke.push({
      block: blockId,
      blockDurchgang: u.blockDurchgang,
      art: blockArt,
      eingang: u.e,
      geplanteDauer: plan.dauer,
      geplantesEnde,
      ende: u.ende,
      verzug,
      massgeblicherZweig: massgeblich.zweig,
      terminwirksam: true,
      prognose: u.ausf.some(prognoseVon),
    });
  }

  /* -------- Entfallene Schritte des Basisplans -------- */

  /*
   * Das Plan-Ende des Basisplans enthält die Fristen aller Schritte des
   * Regelwegs (jede Entscheidung mit ihrer ersten Antwort). Führt der Lauf an
   * einem solchen Schritt vorbei – Antwort ohne Nacharbeit, Ausstieg aus einem
   * Block nach vorn –, gibt es keine Ausführung und damit keinen Posten; seine
   * Frist bliebe als „Nicht erklärt“ stehen. Sie ist ein Zeitgewinn, angehängt
   * an die letzte Ausführung des Regelwegs davor (meist die Entscheidung). In
   * einem Block zählt der Blockverzug schon als Ganzes; ein ganz ausgelassener
   * Block entfällt mit seiner geplanten Dauer. Nicht bei abgebrochenen Läufen
   * und nicht, solange die Prognose das Ende nicht erreicht – dort fehlt der
   * Rest des Wegs, er entfällt nicht.
   */
  if (basis?.planEnde && run.status !== 'abgebrochen' && !prognoseOffen) {
    const weg = planEndeImRegelweg(steps, {
      start: run.start,
      eingangSoll,
      feiertage: rahmen.feiertage,
    });
    const letzteVon = new Map<ID, Roh>();
    for (const a of roh) letzteVon.set(a.stepId, a);
    const bloeckeMitAusfuehrung = new Set(einheiten.map((u) => u.block));
    const entfallen = (bezug: Roh, wert: number, text: string) => {
      if (wert > 0) {
        posten.push({ art: 'zeitgewinn', schluessel: bezug.schluessel, text, tage: wert, gezaehlt: wert, seite: null, prognose: prognoseVon(bezug) });
      }
    };
    let bezug: Roh | null = null;
    const gemeldet = new Set<ID>();
    for (const w of weg.fehler ? [] : weg.ausfuehrungen) {
      const ausgefuehrt = letzteVon.get(w.stepId);
      if (ausgefuehrt) {
        if (!bezug || ausgefuehrt.pos > bezug.pos) bezug = ausgefuehrt;
        continue;
      }
      if (gemeldet.has(w.stepId)) continue;
      gemeldet.add(w.stepId);
      const s = schrittVon.get(w.stepId);
      // Ohne Bezug gibt es nichts anzuhängen; Durchläufe aus der Zeit vor der Umstellung sind nicht gespeichert (siehe Warnung unten)
      if (!bezug || !s || (s.durchlauf ?? 1) > (s.historie ?? []).length + 1) continue;
      const block = w.parallel && st.bloecke.has(w.parallel.block) ? w.parallel.block : null;
      if (block) {
        if (bloeckeMitAusfuehrung.has(block)) continue;
        bloeckeMitAusfuehrung.add(block);
        entfallen(bezug, blockPlan(steps, st, block, basisFrist).dauer, 'Paralleler Block des Basisplans entfällt');
      } else {
        entfallen(bezug, basisFrist(w.stepId) ?? 0, `Schritt „${w.name}“ des Basisplans entfällt`);
      }
    }
  }

  /* -------- Abgebrochener Lauf: Künftiges entfällt -------- */

  // Erst hier: Kette, Blockverzug und Puffer sind mit dem Stand am Tag des Abbruchs gerechnet
  const gefuehrt = roh.filter((a) => !entfaellt(a));
  const gefuehrteSchluessel = new Set(gefuehrt.map((a) => a.schluessel));
  const gefuehrtePosten = posten.filter((p) => gefuehrteSchluessel.has(p.schluessel));

  /* -------- Zuordnung von Hand und Summen -------- */

  const verteilung: Verteilung[] = [];
  const zuordnungsWarnungen: Terminnachweis['zuordnungsWarnungen'] = [];
  for (const a of gefuehrt) {
    const { anteile, ueberschuss } = verzugVerteilen(gefuehrtePosten, a, prognoseVon(a));
    verteilung.push(...anteile);
    for (const u of ueberschuss) {
      const zusatz = unterscheidungBeiGleichemNamen(gefuehrt, a);
      const text = `Zuordnung von Hand bei „${a.name}“ (${zusatz ? `${zusatz}, ` : ''}Durchlauf ${a.durchlauf}) übersteigt den Verzug um ${u.tage} AT (${SEITE_LABEL[u.seite]}).`;
      warnungen.push(text);
      zuordnungsWarnungen.push({ schluessel: a.schluessel, text });
    }
  }

  const basisEnde = basis?.planEnde ?? null;
  // Ein abgebrochener Lauf hat kein Ende: Die Posten zeigen den Verzug bis zum Abbruch, ein Gesamtverzug fehlt
  if (abgebrochen) {
    warnungen.push(
      `Der Planlauf wurde abgebrochen${run.abbruchDatum ? ` (${formatDate(run.abbruchDatum)})` : ''} – er hat kein Ende; die Posten zeigen den Verzug bis zum Abbruch, ein Gesamtverzug lässt sich nicht bestimmen.`,
    );
    if (offeneFehlen) {
      warnungen.push(
        `Der Verzug der beim Abbruch offenen Schritte fehlt${run.abbruchDatum ? '' : ' – das Abbruchdatum ist nicht gespeichert'}.`,
      );
    }
  }
  // Altbestand: Durchläufe vor der Umstellung (ohne Historie) fehlen in der Kette
  if (steps.some((s) => (s.durchlauf ?? 1) > (s.historie ?? []).length + 1)) {
    warnungen.push(
      'Frühere Durchläufe einzelner Schritte stammen aus der Zeit vor der Umstellung und sind nicht gespeichert – ihre Zeit erscheint als Übergabelücke, ein Rest ist möglich.',
    );
  }
  const gesamtverzug = basisEnde && ende && !abgebrochen ? t(basisEnde, ende) : null;
  /*
   * Kalender geändert: Das Ende des Basisplans ist mit den freien Tagen von
   * damals gerechnet. Mit den heutigen nachgerechnet – Anker, Eingang Soll und
   * Fristen des Basisplans, ohne die später eingefügten Schritte – liegt es
   * um so viele Tage anders, wie freie Tage in seiner Spanne hinzukamen bzw.
   * entfielen. Entfiel seither ein Schritt des Basisplans, lässt sich das
   * nicht mehr trennen; der Unterschied bleibt dann „Nicht erklärt“.
   */
  let kalenderBasis = 0;
  if (basis?.planEnde && !abgebrochen) {
    // Derselbe Beginn wie beim Festlegen: am Eingang Soll des Basisplans, sonst am Anker
    const heutigeFreieTage = basisplanEnde(basis, run, eingangSollDesBasisplans(basis, run), rahmen.feiertage);
    if (heutigeFreieTage) kalenderBasis = t(basis.planEnde, heutigeFreieTage);
  }
  // Abgebrochen: Ohne Ende fehlt das Gegenstück aus dem Basisplan – das festgehaltene Soll allein
  // ergäbe einen erfundenen Zeitgewinn (bzw. Verzug)
  const kalenderLauf = abgebrochen ? 0 : kalenderBasis + kalenderAusfuehrungen;

  const summen: Record<Seite, number> = { planer: 0, pruefer: 0, auftraggeber: 0, plm: 0 };
  let seiteFehlt = 0;
  for (const v of verteilung) {
    if (v.seite) summen[v.seite] += v.tage;
    else seiteFehlt += v.tage;
  }
  // „Kalender geändert“ des Laufs zählt zum Auftraggeber, weniger Tage (freie Tage entfallen) als Zeitgewinn
  if (kalenderLauf > 0) summen.auftraggeber += kalenderLauf;
  const zeitgewinn =
    gefuehrtePosten.filter((p) => p.art === 'zeitgewinn').reduce((s, p) => s + p.gezaehlt, 0) + Math.max(0, -kalenderLauf);
  const erklaert = Object.values(summen).reduce((s, n) => s + n, 0) + seiteFehlt - zeitgewinn;
  const nichtErklaert = gesamtverzug === null ? null : gesamtverzug - erklaert;

  const ausfuehrungen: NachweisAusfuehrung[] = gefuehrt.map((a) => {
    const { seq: _s, e: _e, i: _i, ende: _en, fertig: _f, sollGezaehlt: _sg, abw: _ab, vorSollFest: _v, mitEingangSoll: _m, anfang: _a, pos: _p, endeGrund: _g, beendetAm: _b, begonnenAm: _ba, erneutImBlock: _eb, ...rest } = a;
    // Der Tag des Abbruchs ist kein Ist
    return a.zustand === 'offen_bei_abbruch' ? { ...rest, ist: null, dauer: null } : rest;
  });

  return {
    ausfuehrungen,
    posten: gefuehrtePosten,
    bloecke: bloecke.filter((b) => gefuehrt.some((a) => a.parallel?.block === b.block && a.blockDurchgang === b.blockDurchgang)),
    verteilung,
    summen,
    seiteFehlt,
    zeitgewinn,
    kalenderLauf,
    basisEnde,
    ende: abgebrochen ? null : ende,
    endeIstPrognose: laufend,
    gesamtverzug,
    nichtErklaert,
    warnungen,
    zuordnungsWarnungen,
  };
}

/* ------------------------------------------------------------------ */
/* Zwischenspeicher je Lauf                                            */
/* ------------------------------------------------------------------ */

/**
 * Was der Terminnachweis aus Projekt und Eintrag liest – nur das entscheidet,
 * ob ein gemerkter Nachweis noch gilt: die freien Tage des Projekts bzw. des
 * beendeten Laufs (`zeitrahmenDesLaufs`, auch in der Prognose), Eingang Soll und Gewerk des
 * Eintrags und der Tag. Andere Einstellungen (Absender, Vorlaufzeit) und
 * andere Felder des Eintrags (Bemerkung, Titel) rechnen ihn nicht neu.
 */
interface Eingaben {
  /** Das Feld selbst (nicht zeitrahmenDesLaufs, das ohne Feld eine neue leere Liste liefert). */
  feiertage: ISODate[] | undefined;
  eingangSoll: ISODate | null | undefined;
  gewerk: string | undefined;
  heute: ISODate;
}

function eingabenVon(
  run: Pick<PlanRun, 'freieTageFest'>,
  project: Pick<Project, 'settings'> | undefined,
  doc: Pick<PlanDocument, 'eingangSoll' | 'gewerk'> | undefined,
  heute: ISODate,
): Eingaben {
  return {
    feiertage: run.freieTageFest ?? project?.settings.feiertage,
    eingangSoll: doc?.eingangSoll,
    gewerk: doc?.gewerk,
    heute,
  };
}

function gleicheEingaben(a: Eingaben, b: Eingaben): boolean {
  return (
    a.feiertage === b.feiertage &&
    a.eingangSoll === b.eingangSoll &&
    a.gewerk === b.gewerk &&
    a.heute === b.heute
  );
}

/**
 * Was der Nachweis von Funktionen und Kontakten liest, als Zeichenkette: je
 * Funktion Bezeichnung, Gewerk und Seite (`seiteFuerSchritt`), je Kontakt
 * Kennung und Name (`kontaktName`). Eine geänderte Telefonnummer oder Notiz
 * rechnet so keinen Nachweis neu. Je Liste einmal gebildet (Listen werden je
 * Aufruf einmal gefiltert und für alle Läufe weitergereicht).
 */
const rollenSignaturen = new WeakMap<readonly Role[], string>();
const kontaktSignaturen = new WeakMap<readonly Contact[], string>();
const TRENNER = '\u0001';
function rollenSignatur(rollen: readonly Role[]): string {
  let s = rollenSignaturen.get(rollen);
  if (s === undefined) {
    // null (keine Seite) und undefined (Seite aus der Bezeichnung) sind verschieden
    s = rollen.map((r) => [r.name, r.gewerk ?? '\u0002', r.seite === undefined ? '\u0003' : (r.seite ?? '\u0004')].join(TRENNER)).join('\u0000');
    rollenSignaturen.set(rollen, s);
  }
  return s;
}
function kontaktSignatur(kontakte: readonly Contact[]): string {
  let s = kontaktSignaturen.get(kontakte);
  if (s === undefined) {
    s = kontakte.map((c) => [c.id, c.vorname, c.nachname, c.firma].join(TRENNER)).join('\u0000');
    kontaktSignaturen.set(kontakte, s);
  }
  return s;
}

/** Eingaben, mit denen ein gemerkter Nachweis entstand. */
interface Gemerkt {
  eingaben: Eingaben;
  rollen: string;
  kontakte: string;
  nw: Terminnachweis;
}

const nachweisSpeicher = new WeakMap<PlanRun, Gemerkt>();

/**
 * Terminnachweis eines Laufs, je Lauf-Objekt zwischengespeichert – für
 * Listen, die ihn für viele Läufe zugleich brauchen (Kurzfassung des Exports
 * mit Terminen). Er gilt, solange der Lauf dasselbe
 * Objekt ist (jede Änderung im Store erzeugt ein neues) und sich nichts
 * geändert hat, was der Nachweis liest (`Eingaben`, `rollenSignatur`,
 * `kontaktSignatur`). Gerechnet wird allein mit `terminnachweis` – es gibt
 * keine zweite Regel.
 */
export function terminnachweisGemerkt(
  run: PlanRun,
  project: Pick<Project, 'settings'> | undefined,
  rollen: Role[],
  kontakte: Contact[],
  doc: Pick<PlanDocument, 'eingangSoll' | 'gewerk'> | undefined,
  heute: ISODate = today(),
): Terminnachweis {
  const eingaben = eingabenVon(run, project, doc, heute);
  const rs = rollenSignatur(rollen);
  const ks = kontaktSignatur(kontakte);
  const alt = nachweisSpeicher.get(run);
  if (alt && gleicheEingaben(alt.eingaben, eingaben) && alt.rollen === rs && alt.kontakte === ks) return alt.nw;
  const nw = terminnachweis(run, project, rollen, kontakte, doc, heute);
  nachweisSpeicher.set(run, { eingaben, rollen: rs, kontakte: ks, nw });
  return nw;
}

/* ------------------------------------------------------------------ */
/* Termine eines Laufs für Listen: Freigabe, Ende, Verzug              */
/* ------------------------------------------------------------------ */

/** Freigabe eines Laufs: Abschluss des Freigabeschritts (siehe freigabeVon). */
export interface Freigabe {
  /**
   * Tag der Freigabe: das Freigabedatum von Hand (RunStep.freigabeDatum), sonst
   * das Ist bzw. das voraussichtliche Ende laut Prognose.
   */
  datum: ISODate;
  /** Ist bzw. voraussichtliches Ende des Schritts – weicht vom Datum ab, wenn es von Hand stammt. */
  ist: ISODate;
  /** Schon erteilt (Schritt erledigt) – sonst voraussichtlich. */
  erteilt: boolean;
  /** Bezeichnung des Schritts. */
  name: string;
}

/** Hat der Lauf einen Schritt mit Nachweis „Freigabe-Nr.“ – den Kandidaten für freigabeVon? */
export function hatFreigabeschritt(run: Pick<PlanRun, 'steps'>): boolean {
  return run.steps.some((s) => s.nachweis === 'freigabe');
}

/**
 * Freigabe eines Laufs – die einzige Stelle, die den Freigabeschritt
 * bestimmt, ohne eigenes Kennzeichen: die letzte Ausführung auf dem Weg des
 * Laufs (erledigt, laufend oder laut Prognose) eines Schritts mit Nachweis
 * „Freigabe-Nr.“ (`nachweis === 'freigabe'`, hatFreigabeschritt), die nicht
 * übersprungen wurde und nicht mit einer Nacharbeit-Antwort endete (ein
 * „Nein“ oder eine verlangte Nachreichung ist keine Freigabe) – auch kein beim
 * Abbruch offener Schritt (ohne Ist). null, wenn der
 * Workflow keinen solchen Schritt hat – oder der Lauf ihn nicht erreicht: Die
 * Prognose eines laufenden führt nicht hin, ein beendeter erledigte ihn nicht
 * (abgebrochen, übersprungen).
 */
export function freigabeVon(run: Pick<PlanRun, 'steps'>, nw: Terminnachweis): Freigabe | null {
  if (!hatFreigabeschritt(run)) return null;
  const mitFreigabe = new Set(run.steps.filter((s) => s.nachweis === 'freigabe').map((s) => s.id));
  for (let k = nw.ausfuehrungen.length - 1; k >= 0; k--) {
    const a = nw.ausfuehrungen[k];
    if (!mitFreigabe.has(a.stepId) || a.zustand === 'uebersprungen' || a.antwortNacharbeit || !a.ist) continue;
    const erteilt = a.zustand === 'erledigt';
    const vonHand = erteilt ? freigabeDatumDerAusfuehrung(run, a.stepId, a.durchlauf) : undefined;
    return { datum: vonHand ?? a.ist, ist: a.ist, erteilt, name: a.name };
  }
  return null;
}

/**
 * Freigabedatum von Hand einer erledigten Ausführung (`stepId`, `durchlauf`):
 * am Schritt selbst, wenn es sein laufender Durchlauf ist, sonst in seiner
 * Historie. Ohne Angabe undefined – dann gilt das Ist.
 */
function freigabeDatumDerAusfuehrung(run: Pick<PlanRun, 'steps'>, stepId: ID, durchlauf: number): ISODate | undefined {
  const step = run.steps.find((s) => s.id === stepId);
  if (!step) return undefined;
  if ((step.durchlauf ?? 1) === durchlauf) return step.freigabeDatum;
  return (step.historie ?? []).find((h) => h.durchlauf === durchlauf)?.freigabeDatum;
}

/** Termine eines Laufs, wie sie Kopf des Laufs und Kurzfassung des Exports zeigen. */
export interface LaufTermine {
  freigabe: Freigabe | null;
  /** Der Lauf hat einen Schritt mit Freigabe-Nr. (hatFreigabeschritt) – ohne Freigabe hat er ihn dann nicht erreicht. */
  freigabeschritt: boolean;
  /** Ende: Ist bzw. Prognose (Terminnachweis); null bei abgebrochenen Läufen. */
  ende: ISODate | null;
  endeIstPrognose: boolean;
  basisEnde: ISODate | null;
  /** Gesamtverzug gegenüber dem Basisplan; null ohne Basisplan bzw. Ende. */
  verzug: number | null;
}

/** Termine eines Laufs aus seinem Terminnachweis. */
export function laufTermineAus(run: Pick<PlanRun, 'steps'>, nw: Terminnachweis): LaufTermine {
  return {
    freigabe: freigabeVon(run, nw),
    freigabeschritt: hatFreigabeschritt(run),
    ende: nw.ende,
    endeIstPrognose: nw.endeIstPrognose,
    basisEnde: nw.basisEnde,
    verzug: nw.gesamtverzug,
  };
}

/**
 * Gemerkte Termine je Lauf-Objekt. Freigabe, Ende und Verzug hängen nicht an
 * Funktionen und Kontakten (die bestimmen im Nachweis nur Seite und Person
 * offener Ausführungen) – eine geänderte Besetzung rechnet sie deshalb nicht
 * neu; ändert sie Zuständigkeiten, ist der Lauf ohnehin ein neues Objekt.
 */
const termineSpeicher = new WeakMap<PlanRun, { eingaben: Eingaben; t: LaufTermine }>();

/**
 * Termine der Läufe eines Projekts – Projekt, Funktionen, Kontakte und
 * Einträge werden einmal bestimmt, die Termine je Lauf zwischengespeichert
 * (über terminnachweisGemerkt). Für Listen über viele Läufe.
 */
export function laufTermineImProjekt(
  data: Pick<AppData, 'projects' | 'roles' | 'contacts' | 'documents'>,
  projectId: ID,
  heute: ISODate = today(),
): (run: PlanRun) => LaufTermine {
  const project = data.projects.find((p) => p.id === projectId);
  let rollen: Role[] | null = null;
  let kontakte: Contact[] | null = null;
  const docs = new Map(data.documents.filter((d) => d.projectId === projectId).map((d) => [d.id, d]));
  return (run) => {
    const doc = docs.get(run.documentId);
    const eingaben = eingabenVon(run, project, doc, heute);
    const alt = termineSpeicher.get(run);
    if (alt && gleicheEingaben(alt.eingaben, eingaben)) return alt.t;
    rollen ??= data.roles.filter((r) => r.projectId === projectId);
    kontakte ??= data.contacts.filter((c) => c.projectId === projectId);
    const t = laufTermineAus(run, terminnachweisGemerkt(run, project, rollen, kontakte, doc, heute));
    termineSpeicher.set(run, { eingaben, t });
    return t;
  };
}
