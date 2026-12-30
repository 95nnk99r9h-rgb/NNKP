/**
 * Selektiver Abgleich mit einer Sicherung („Abgleichen und auswählen“).
 *
 * `abgleichErmitteln` vergleicht den Bestand mit einer gelesenen Sicherung und
 * liefert einen Baum aus wählbaren Elementen:
 *  - übergreifend: Gewerke, Funktionen, E-Mail-Vorlagen, Workflows,
 *  - je Projekt: Projektdaten, Funktionen, Kontakte, Projekt-Workflows und
 *    Eintragseinheiten (Einzelplan samt Läufen; Planverzeichnis samt Plänen und
 *    allen Läufen; Planpaket).
 * Zustände: neu, geändert, gleich, nur im Bestand (bleibt) und „im Bestand
 * gelöscht am …“ (Löschvermerk in `AppData.geloescht`). Verglichen werden nur
 * Eingabefelder – berechnete Termine, automatisch gesetzte Zuständigkeiten und
 * das Protokoll nicht. Fachliche Zuordnung: Funktionen über Projekt, Name und
 * Gewerk; eigene Kontakte (`eigen`) der Sicherung werden nie übernommen, ihre
 * Verweise zeigen auf den eigenen Kontakt im Bestand (Ausnahme: die Kopie eines
 * nicht markierten Projekts, `kontakteDerKopie`); Einträge gleicher
 * Codierung mit anderer Kennung gelten als „vermutlich dasselbe“.
 *
 * `abgleichAnwenden` übernimmt die gewählten Elemente samt Abhängigkeiten
 * (zentrale Tabelle `VERWEISFELDER`). Eine Eintragseinheit wird als Ganzes
 * übernommen: ihre Läufe kommen aus der Sicherung, Läufe gleicher Kennung
 * behalten Protokoll, frühere Durchläufe und Erinnerungen beider Seiten, nur im
 * Bestand vorhandene aktuelle Läufe (istAktuellerLauf) enden als „durch
 * Sicherung ersetzt“. Ein Pflichtenheft, das der Sicherung fehlt, bleibt. Danach
 * prüft eine Konsistenzprüfung den Stand; bei einem Verstoß wird nichts übernommen.
 *
 * Jedes Element nennt alles, was sich im Bestand änderte, und jede Änderung nur
 * einmal (`Vergleich`): was verloren ginge (`verlust`: Erledigtes, Nachweise,
 * höhere Durchläufe, freie Tage, Ausgaben und Kapiteltexte des Pflichtenhefts,
 * gefüllte Felder …) und das Übrige (`unterschiede`) – auch an Einträgen, die im
 * Bestand an anderer Stelle stehen. Ob etwas `geaendert` ist, entscheiden die
 * Vergleichsformen (`form…`), nicht diese Texte. Bei einem Verlust und wenn der
 * Bestand neuer ist (`bestandNeuer`), fragt der Dialog vor der Übernahme
 * (`rueckfrageElemente`). Schritte beider Seiten werden nicht gemischt – das
 * ergäbe Verläufe, die es nie gab.
 *
 * Eine Funktion hat genau eine Person: Nimmt eine Person der Sicherung jemandem
 * im Bestand die Funktion (`uebernimmt`), ist sie nicht vorgewählt; gewählt löst
 * sie die bisherige ab, nur mitgenommen kommt sie ohne die Funktion. Wer sie
 * behält, sagt allein `werBehaelt` – für die Übernahme (`besetzungKlaeren`) und
 * für die Anzeige zur jeweiligen Auswahl (`besetzungNachAuswahl`).
 *
 * Beide Funktionen sind rein; der Store übernimmt das Ergebnis über
 * `datenAbgleichen` (ohne Vergleichsprotokoll).
 */
import { artText } from '../../../gemeinsam/funktionskatalog';
import { formatDate } from '../../../shared/dates';
import { istErledigt } from './ablauf';
import { eigeneKontakteSichern, kontaktName, rolleFuerSchritt } from './engine';
import { eintragBeginn, freieTageGliedern } from './feiertage';
import { regelnVon } from './mailRegeln';
import { pflichtenheftAufbereiten } from './pflichtenheft';
import { vonAusserhalb } from './protokoll';
import { standUmbenennen } from './workflowStand';
import { tageText } from './zaehlweise';
import {
  DOCUMENT_KIND_LABEL,
  GESCHAEFTSBEREICHE,
  NACHWEIS_LABEL,
  STANDARD_BEARBEITER,
  PLANLAUF_MODUS_LABEL,
  RUN_STATUS_LABEL,
  SEITE_LABEL,
  STEP_STATUS_LABEL,
  STEP_TYPE_LABEL,
  VERSAND_ANLIEGEN_LABEL,
  funktionsName,
  hatEigenenPlanlauf,
  eingangSollDesLaufs,
  istAktuellerLauf,
  nachweisText,
  type Antwort,
  type AppData,
  type Contact,
  type EmailTemplate,
  type ID,
  type ISODate,
  type Loeschvermerk,
  type MailRegel,
  type Nachweis,
  type Pflichtenheft,
  type PlanDocument,
  type PlanRun,
  type ProcessTemplate,
  type Project,
  type ProtokollEintrag,
  type ProjektStammdaten,
  type Role,
  type RunStep,
  type StandardRolle,
} from './types';

/* ------------------------------------------------------------------ */
/* Ergebnis des Abgleichs                                              */
/* ------------------------------------------------------------------ */

export type AbgleichZustand = 'neu' | 'geaendert' | 'gleich' | 'nur_bestand' | 'geloescht';

export const ZUSTAND_LABEL: Record<AbgleichZustand, string> = {
  neu: 'neu',
  geaendert: 'geändert',
  gleich: 'gleich',
  nur_bestand: 'nur im Bestand',
  geloescht: 'im Bestand gelöscht',
};

export type ElementArt =
  | 'gewerk'
  | 'standardFunktion'
  | 'emailVorlage'
  | 'workflow'
  | 'projekt'
  | 'funktion'
  | 'kontakt'
  | 'eintrag';

/** Einträge gleicher Codierung mit verschiedener Kennung. */
export interface VermutlichDasselbe {
  /** Kennung des obersten Eintrags in der Sicherung. */
  sicherungId: ID;
  /** Kennung des Eintrags im Bestand. */
  bestandId: ID;
  /** Bezeichnung des Eintrags im Bestand. */
  bestandBezeichnung: string;
  /** true: getrennt übernehmen; false: mit dem Eintrag im Bestand zusammenführen. */
  getrennt: boolean;
}

export interface AbgleichElement {
  /** Eindeutiger Schlüssel, z. B. `eintrag:doc-1` – Grundlage der Auswahl. */
  schluessel: string;
  art: ElementArt;
  /** Kennung im Bestand (nach Zuordnung) bzw. bei neuen Elementen in der Sicherung; Gewerke: Name. */
  id: ID;
  projectId: ID | null;
  bezeichnung: string;
  /** Kurze Angabe zum Inhalt, z. B. „3 Pläne, 2 Planläufe“. */
  zusatz: string;
  zustand: AbgleichZustand;
  /** Löschvermerk im Bestand (Zustand `geloescht`). */
  geloescht: Loeschvermerk | null;
  /** Zuletzt geändert (ISO-Zeitstempel) – null: unbekannt. */
  zuletztBestand: string | null;
  zuletztSicherung: string | null;
  /** Was die Übernahme im Bestand ändert, ohne das unter `verlust` (Feldnamen mit Werten, kurze Sätze). */
  unterschiede: string[];
  /** Was im Bestand bei einer Übernahme verloren ginge (kurze Sätze); leer = nichts. */
  verlust: string[];
  /** Der Bestand ist neuer als die Sicherung – die Übernahme nähme spätere Änderungen zurück. */
  bestandNeuer: boolean;
  /** Nur Kontakte: Funktionen, die im Bestand eine andere Person hat und die für sich allein gewählt übergehen – für die ganze Auswahl `besetzungNachAuswahl`. */
  uebernimmt: { funktion: string; von: string }[];
  /** Hinweise zur Übernahme (Zuordnung, Folgen). */
  hinweise: string[];
  vermutlichDasselbe: VermutlichDasselbe | null;
  /** Lässt sich übernehmen (neu, geändert, im Bestand gelöscht). */
  waehlbar: boolean;
  /** Vorbelegung der Auswahl. */
  vorbelegt: boolean;
  /** Schlüssel der Elemente, die bei einer Übernahme mitgenommen werden müssen. */
  abhaengigkeiten: string[];
}

export interface AbgleichGruppe {
  titel: string;
  elemente: AbgleichElement[];
}

export interface AbgleichProjekt {
  projectId: ID;
  bezeichnung: string;
  /** Die Projektdaten selbst. */
  projekt: AbgleichElement;
  /** Gleiche Kennung, aber andere Projektnummer – vermutlich ein anderes Projekt. */
  andereNummer: { bestand: string; sicherung: string } | null;
  /** Was eine Übernahme als Kopie nicht unverändert mitnimmt (kurze Sätze). */
  kopieHinweise: string[];
  gruppen: AbgleichGruppe[];
}

export interface Abgleich {
  global: AbgleichGruppe[];
  projekte: AbgleichProjekt[];
  elemente: Record<string, AbgleichElement>;
  /** Anzahl der Elemente mit Unterschied (neu, geändert, im Bestand gelöscht). */
  unterschiede: number;
  /** Wer welche Funktion hat – für `besetzungNachAuswahl`. */
  besetzung: Besetzungen;
}

/** Was übernommen wird. */
export interface AbgleichAuswahl {
  /** Gewählte Elemente (Schlüssel); Abhängigkeiten ergänzt `abgleichAnwenden`. */
  elemente: string[];
  /** Projekte der Sicherung (Kennung), die samt Inhalt mit neuen Kennungen als Kopie übernommen werden. */
  kopien?: ID[];
  /** Einträge der Sicherung (Kennung des obersten Eintrags), die trotz gleicher Codierung getrennt übernommen werden. */
  getrennt?: ID[];
  /** Für Protokoll und Abbruchgrund, z. B. „Sicherung vom 12.10.2026“. */
  quelle: string;
  zeitpunkt: string;
  bearbeiter: string;
  heute: ISODate;
}

export type AbgleichErgebnis =
  | {
      ok: true;
      daten: AppData;
      /** Ausdrücklich gewählte Elemente. */
      uebernommen: number;
      /** Als Abhängigkeit mitgenommene Elemente. */
      mitgenommen: number;
      /** Als Kopie übernommene Projekte. */
      kopien: number;
      /** Läufe, die als „durch Sicherung ersetzt“ beendet wurden. */
      beendet: number;
    }
  | { ok: false; fehler: string[] };

/* ------------------------------------------------------------------ */
/* Zentrale Tabelle der Verweisfelder                                  */
/* ------------------------------------------------------------------ */

export type VerweisZiel = 'projekt' | 'funktion' | 'kontakt' | 'eintrag' | 'workflow' | 'emailVorlage' | 'gewerk';

/**
 * pflicht: Ziel wird mitgenommen, auch wenn es im Bestand gelöscht wurde.
 * mitnehmen: Ziel wird mitgenommen, wenn es neu ist; sonst wird der Verweis geleert.
 * leeren: fehlt das Ziel, wird der Verweis geleert (null).
 */
export type VerweisRegel = 'pflicht' | 'mitnehmen' | 'leeren';

/** Vorlagen, die die E-Mail-Regeln eines Schritts nennen – am Schritt und an seinen Antworten. */
const mailVorlagen = (s: { mails: MailRegel[]; antworten: Antwort[] }): (ID | null)[] =>
  regelnVon(s).map((o) => o.regel.vorlageId);

export interface Verweisfeld<T> {
  feld: string;
  ziel: VerweisZiel;
  regel: VerweisRegel;
  werte: (o: T) => (string | null | undefined)[];
}

/**
 * Alle Verweise zwischen den Objektarten – Grundlage der Abhängigkeiten im
 * Abgleich. Neue Verweisfelder hier nachtragen. (Verweise innerhalb einer
 * Eintragseinheit – parentId, documentId – gehören zur Einheit selbst.)
 */
export const VERWEISFELDER = {
  standardFunktion: [
    { feld: 'gewerk', ziel: 'gewerk', regel: 'pflicht', werte: (r) => [r.gewerk] },
  ] as Verweisfeld<StandardRolle>[],
  funktion: [
    { feld: 'projectId', ziel: 'projekt', regel: 'pflicht', werte: (r) => [r.projectId] },
    { feld: 'gewerk', ziel: 'gewerk', regel: 'pflicht', werte: (r) => [r.gewerk] },
  ] as Verweisfeld<Role>[],
  kontakt: [
    { feld: 'projectId', ziel: 'projekt', regel: 'pflicht', werte: (c) => [c.projectId] },
    { feld: 'zuordnungen.roleId', ziel: 'funktion', regel: 'pflicht', werte: (c) => c.zuordnungen.map((z) => z.roleId) },
    { feld: 'zuordnungen.gewerk', ziel: 'gewerk', regel: 'pflicht', werte: (c) => c.zuordnungen.map((z) => z.gewerk) },
  ] as Verweisfeld<Contact>[],
  workflow: [
    { feld: 'projectId', ziel: 'projekt', regel: 'pflicht', werte: (t) => [t.projectId] },
    { feld: 'steps.mails.vorlageId', ziel: 'emailVorlage', regel: 'leeren', werte: (t) => t.steps.flatMap(mailVorlagen) },
  ] as Verweisfeld<ProcessTemplate>[],
  eintrag: [
    { feld: 'projectId', ziel: 'projekt', regel: 'pflicht', werte: (d) => [d.projectId] },
    { feld: 'paketId', ziel: 'eintrag', regel: 'mitnehmen', werte: (d) => [d.paketId] },
    { feld: 'gewerk', ziel: 'gewerk', regel: 'pflicht', werte: (d) => [d.gewerk] },
  ] as Verweisfeld<PlanDocument>[],
  lauf: [
    { feld: 'projectId', ziel: 'projekt', regel: 'pflicht', werte: (r) => [r.projectId] },
    { feld: 'templateId', ziel: 'workflow', regel: 'mitnehmen', werte: (r) => [r.templateId] },
    { feld: 'steps.contactId', ziel: 'kontakt', regel: 'pflicht', werte: (r) => r.steps.map((s) => s.contactId) },
    {
      feld: 'steps.historie.contactId',
      ziel: 'kontakt',
      regel: 'pflicht',
      werte: (r) => r.steps.flatMap((s) => s.historie.map((h) => h.contactId)),
    },
    {
      feld: 'steps.erinnerungen.contactId',
      ziel: 'kontakt',
      regel: 'pflicht',
      werte: (r) => r.steps.flatMap((s) => s.erinnerungen.map((e) => e.contactId)),
    },
    { feld: 'steps.mails.vorlageId', ziel: 'emailVorlage', regel: 'leeren', werte: (r) => r.steps.flatMap(mailVorlagen) },
  ] as Verweisfeld<PlanRun>[],
};

/* ------------------------------------------------------------------ */
/* Hilfen                                                              */
/* ------------------------------------------------------------------ */

const norm = (s: string | null | undefined) => (s ?? '').trim().toLowerCase();

/** JSON mit sortierten Schlüsseln, ohne undefinierte Felder – für Vergleiche. */
function stabil(x: unknown): string {
  if (x === null || typeof x !== 'object') return JSON.stringify(x) ?? 'null';
  if (Array.isArray(x)) return `[${x.map(stabil).join(',')}]`;
  const o = x as Record<string, unknown>;
  return `{${Object.keys(o)
    .filter((k) => o[k] !== undefined)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${stabil(o[k])}`)
    .join(',')}}`;
}

function ohne(o: object, ...felder: string[]): Record<string, unknown> {
  return Object.fromEntries(Object.entries(o).filter(([k, v]) => v !== undefined && !felder.includes(k)));
}

const FELDNAMEN: Record<string, string> = {
  nummer: 'Nummer',
  name: 'Name',
  titel: 'Titel',
  index: 'Index',
  status: 'Status',
  beschreibung: 'Beschreibung',
  gNummer: 'G-Nummer',
  stammdaten: 'Stammdaten',
  pflichtenheft: 'Pflichtenheft',
  settings: 'Einstellungen',
  importSpalten: 'Spaltenzuordnung der Importe',
  kuerzel: 'Kürzel',
  farbe: 'Farbe',
  // Art der Funktion (StandardRolle.art, Role.art) – „Art“ allein meint hier die Art des Eintrags (`kind`)
  art: 'Art der Funktion',
  gewerk: 'Gewerk',
  seite: 'Seite',
  anrede: 'Anrede',
  vorname: 'Vorname',
  nachname: 'Nachname',
  firma: 'Firma',
  email: 'E-Mail',
  telefon: 'Telefon',
  mobil: 'Mobil',
  oe: 'Organisationseinheit',
  anschrift: 'Anschrift',
  sharepointEingang: 'SharePoint-Link Eingang',
  sharepointAusgang: 'SharePoint-Link Ausgang',
  zuordnungen: 'Funktionen',
  notiz: 'Notiz',
  herkunft: 'Herkunft',
  steps: 'Schritte',
  anlass: 'Anlass',
  betreff: 'Betreff',
  text: 'Text',
  kind: 'Art',
  parentId: 'Verzeichnis',
  planlaufModus: 'Planlauf',
  eigenerLauf: 'eigener Planlauf',
  paketId: 'Planpaket',
  planungsphase: 'Planungsphase',
  eingangSoll: 'Eingang Soll',
  datum: 'Datum',
  bemerkung: 'Bemerkung',
  templateId: 'Workflow',
  templateName: 'Workflow',
  start: 'Start',
  abbruchGrund: 'Abbruch',
  abbruchDatum: 'Abbruch',
  abbruchArt: 'Abbruch',
  abbruchNeuerIndex: 'Abbruch',
  ersetztDurch: 'Ersetzt durch',
  eingangSollFest: 'Eingang Soll',
  basis: 'Basisplan',
  projectId: 'Projekt',
  documentId: 'Eintrag',
};

function feldUnterschiede(
  a: Record<string, unknown>,
  b: Record<string, unknown>,
  feldnamen: Record<string, string> = FELDNAMEN,
): string[] {
  const felder = new Set([...Object.keys(a), ...Object.keys(b)]);
  const namen = [...felder].filter((k) => stabil(a[k]) !== stabil(b[k])).map((k) => feldnamen[k] ?? k);
  return [...new Set(namen)];
}

const juengster = (werte: (string | null | undefined)[]): string | null =>
  werte.reduce<string | null>((m, w) => (w && (!m || w > m) ? w : m), null);

/**
 * Zuletzt geändert: jüngster Protokolleintrag, der nicht aus einem Abgleich stammt und am Lauf selbst
 * entstand – geänderte freie Tage oder eine neue Besetzung schreiben in jeden laufenden Lauf mit und
 * ließen ihn sonst neuer wirken als einen, an dem seither gearbeitet wurde.
 */
const laufZuletzt = (r: PlanRun): string | null =>
  juengster(r.protokoll.filter((p) => p.quelle !== 'import' && !vonAusserhalb(p)).map((p) => p.zeitpunkt));

/** Ist der Bestand neuer? Ohne Zeitpunkt in der Sicherung wurde dort seit dem Anlegen nichts geändert. */
const neuerAls = (bestand: string | null, sicherung: string | null): boolean =>
  bestand !== null && (sicherung === null || bestand > sicherung);

const eintragName = (d: Pick<PlanDocument, 'kind' | 'nummer' | 'titel'>) =>
  `${DOCUMENT_KIND_LABEL[d.kind]} ${[d.nummer, d.titel].filter(Boolean).join(' – ')}`.trim();

const anzahl = (n: number, eins: string, mehr: string) => `${n} ${n === 1 ? eins : mehr}`;

/** „A, B und 3 weitere“. */
export function kurzeListe(texte: string[], hoechstens = 4): string {
  const gezeigt = texte.length > hoechstens + 1 ? texte.slice(0, hoechstens) : texte;
  const rest = texte.length - gezeigt.length;
  return `${gezeigt.join(', ')}${rest ? ` und ${rest} weitere` : ''}`;
}

/** „„A“, „B“ und 3 weitere“. */
export const namenListe = (namen: string[], hoechstens = 4): string => kurzeListe(namen.map((n) => `„${n}“`), hoechstens);

/** Ein Feldwert in einer Zeile: Datum TT.MM.JJJJ, Umbrüche als Komma, Langes gekürzt, leer als „–“. */
function wertText(wert: unknown): string {
  if (wert === null || wert === undefined || wert === '') return '–';
  const text = String(wert).trim().replace(/\s*\n\s*/g, ', ');
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return formatDate(text);
  return text.length > 80 ? `${text.slice(0, 79).trimEnd()}…` : text;
}

const gefuellt = (w: unknown): boolean => w !== null && w !== undefined && (typeof w !== 'string' || w.trim() !== '');

/**
 * Was eine Übernahme an einem Element des Bestands ändert. Jede Änderung steht
 * in genau einer der beiden Listen: `verlust`, was nur im Bestand steht und
 * verloren ginge, `unterschiede` alles Übrige.
 */
interface Vergleich {
  unterschiede: string[];
  verlust: string[];
}

type Felder = Record<string, unknown>;

/** Wie `felderVergleich` Felder nennt – die Schlüssel von `werte` und `ohne` sind die Namen, nicht die Felder. */
interface Benennung {
  namen?: Record<string, string>;
  /** Wert in Worten, leer = ohne Angabe. Ohne Eintrag steht ein Text oder eine Zahl für sich, alles andere nur mit seinem Namen. */
  werte?: Record<string, (x: Felder) => string>;
  /** Felder, bei denen Leeren ein Verlust ist. */
  verlust?: string[];
  /** Namen, die schon anders genannt sind oder von selbst folgen. */
  ohne?: ReadonlySet<string>;
}

const nurName = () => '';

/** Nennt, wovon die Rede ist: vor jedem Verlust, vor den übrigen Änderungen einmal. Leer = eindeutig, dann unverändert. */
const mitNamen = (v: Vergleich, name: string): Vergleich =>
  name
    ? { unterschiede: v.unterschiede.length ? [`${name}: ${v.unterschiede.join('; ')}`] : [], verlust: v.verlust.map((x) => `${name}: ${x}`) }
    : v;

/** Nennt jedes abweichende Feld einmal: „Titel: Alt → Neu“, geleert „Telefon entfällt: 0711 …“. */
function felderVergleich(b: Felder, s: Felder, { namen = FELDNAMEN, werte = {}, verlust = [], ohne: weg }: Benennung = {}): Vergleich {
  const jeName = new Map<string, string[]>();
  for (const feld of new Set([...Object.keys(b), ...Object.keys(s)])) {
    if (stabil(b[feld]) === stabil(s[feld])) continue;
    const name = namen[feld] ?? feld;
    if (!weg?.has(name)) jeName.set(name, [...(jeName.get(name) ?? []), feld]);
  }
  const v: Vergleich = { unterschiede: [], verlust: [] };
  for (const [name, felder] of jeName) {
    const einfach = felder.length === 1 && [b, s].every((x) => ['string', 'number', 'undefined'].includes(typeof (x[felder[0]] ?? undefined)));
    const text = (x: Felder) => (werte[name] ? werte[name](x) : einfach && gefuellt(x[felder[0]]) ? wertText(x[felder[0]]) : '');
    const [alt, neu] = [text(b), text(s)];
    if (alt && !neu && felder.some((f) => verlust.includes(f))) v.verlust.push(`${name} entfällt: ${alt}`);
    else v.unterschiede.push(alt === neu ? name : `${name}: ${alt || '–'} → ${neu || '–'}`);
  }
  return v;
}

/** Ersetzt Objekte gleicher Kennung an ihrer Stelle und hängt neue an. */
function einsetzen<T extends { id: ID }>(liste: T[], neue: T[]): T[] {
  if (neue.length === 0) return liste;
  const nachId = new Map(neue.map((x) => [x.id, x]));
  const ersetzt = liste.map((x) => nachId.get(x.id) ?? x);
  const vorhanden = new Set(liste.map((x) => x.id));
  return [...ersetzt, ...neue.filter((x) => !vorhanden.has(x.id))];
}

/* ------------------------------------------------------------------ */
/* Fachliche Zuordnung                                                 */
/* ------------------------------------------------------------------ */

interface Zuordnung {
  /** Projektfunktionen der Sicherung → Funktion im Bestand (Kennung, sonst Projekt + Name + Gewerk). */
  funktion: Map<ID, ID>;
  /** Übergreifende Funktionen der Sicherung → Funktion im Bestand. */
  standard: Map<ID, ID>;
  /** Eigene Kontakte der Sicherung → eigener Kontakt im Bestand (null: keiner). */
  eigen: Map<ID, ID | null>;
  /** Kennungen von Kontakten der Sicherung, die nicht übernommen werden (eigene). */
  ohneKontakt: Set<ID>;
  /** Zusammengeführte Einträge: Kennung in der Sicherung → Kennung im Bestand. */
  eintrag: Map<ID, ID>;
  /** Vermutlich dasselbe: oberster Eintrag im Bestand → oberster Eintrag in der Sicherung. */
  vermutlich: Map<ID, ID>;
  getrennt: ReadonlySet<ID>;
}

/** Oberster Eintrag einer Eintragseinheit: das Verzeichnis eines Plans, sonst der Eintrag selbst. */
function obersterEintrag(d: PlanDocument, nachId: Map<ID, PlanDocument>): ID {
  if (d.kind === 'plan' && d.parentId) {
    const eltern = nachId.get(d.parentId);
    if (eltern && eltern.kind === 'verzeichnis') return eltern.id;
  }
  return d.id;
}

/**
 * Kennung einer Funktion ohne angehängtes „~Gewerk“. Umstellungen bis Fassung 15
 * hängten das Gewerk bei jedem Lauf erneut an („rol-x“ → „rol-x~KIB“ →
 * „rol-x~KIB~KIB“); Bestand und ältere Sicherung führen dieselbe Funktion
 * deshalb mit verschieden langen Kennungen. Verglichen wird stets zusammen mit
 * dem Gewerk – „rol-x~KIB“ und „rol-x~LST“ bleiben verschiedene Funktionen.
 */
function kennungOhneGewerk(id: ID, gewerk: string | null): ID {
  if (!gewerk) return id;
  const anhang = `~${gewerk}`;
  let kennung = id;
  while (kennung.length > anhang.length && kennung.endsWith(anhang)) kennung = kennung.slice(0, -anhang.length);
  return kennung;
}

/** Dieselbe Funktion, deren Kennung frühere Umstellungen verschieden oft verlängert haben. */
const gleicheKennung = (a: { id: ID; gewerk: string | null }, b: { id: ID; gewerk: string | null }) =>
  (a.gewerk ?? null) === (b.gewerk ?? null) && kennungOhneGewerk(a.id, a.gewerk) === kennungOhneGewerk(b.id, b.gewerk);

function zuordnen(bestand: AppData, sicherung: AppData, getrennt: ReadonlySet<ID>): Zuordnung {
  const gleicheFunktion = (a: { name: string; gewerk: string | null }, b: { name: string; gewerk: string | null }) =>
    norm(a.name) === norm(b.name) && (a.gewerk ?? null) === (b.gewerk ?? null);

  function funktionenZuordnen<T extends { id: ID; name: string; gewerk: string | null }>(
    b: T[],
    s: T[],
    projekt: (x: T) => ID | null,
  ): Map<ID, ID> {
    const karte = new Map<ID, ID>();
    const vergeben = new Set<ID>();
    const imBestand = new Set(b.map((x) => x.id));
    for (const x of s) {
      if (imBestand.has(x.id)) {
        karte.set(x.id, x.id);
        vergeben.add(x.id);
      }
    }
    // Erst über die Kennung ohne „~Gewerk“ (trifft auch umbenannte Funktionen), dann über Name und Gewerk
    for (const gleich of [gleicheKennung, gleicheFunktion]) {
      for (const x of s) {
        if (karte.has(x.id)) continue;
        const treffer = b.find((y) => !vergeben.has(y.id) && projekt(y) === projekt(x) && gleich(x, y));
        if (treffer) {
          karte.set(x.id, treffer.id);
          vergeben.add(treffer.id);
        }
      }
    }
    return karte;
  }

  const funktion = funktionenZuordnen(bestand.roles, sicherung.roles, (r) => r.projectId);
  const standard = funktionenZuordnen(bestand.standardRollen, sicherung.standardRollen, () => null);

  // Eigene Kontakte: nie übernehmen, Verweise auf den eigenen Kontakt im Bestand umbiegen
  const eigen = new Map<ID, ID | null>();
  const ohneKontakt = new Set<ID>();
  const eigeneImBestand = new Set(bestand.contacts.filter((c) => c.eigen).map((c) => c.id));
  for (const c of sicherung.contacts) {
    if (c.eigen) {
      eigen.set(c.id, bestand.contacts.find((b) => b.projectId === c.projectId && b.eigen)?.id ?? null);
      ohneKontakt.add(c.id);
    } else if (eigeneImBestand.has(c.id)) {
      // Kennung des eigenen Kontakts im Bestand – nie überschreiben
      ohneKontakt.add(c.id);
    }
  }

  // Einträge gleicher Codierung mit verschiedener Kennung
  const eintrag = new Map<ID, ID>();
  const vermutlich = new Map<ID, ID>();
  const bNachId = new Map(bestand.documents.map((d) => [d.id, d]));
  const sNachId = new Map(sicherung.documents.map((d) => [d.id, d]));
  const geloescht = new Set(bestand.geloescht.filter((v) => v.art === 'eintrag').map((v) => v.id));
  const bOben = bestand.documents.filter((d) => obersterEintrag(d, bNachId) === d.id && !sNachId.has(d.id));
  for (const s of sicherung.documents) {
    if (obersterEintrag(s, sNachId) !== s.id || bNachId.has(s.id) || geloescht.has(s.id) || !norm(s.nummer)) continue;
    const kandidaten = bOben.filter(
      (b) => b.projectId === s.projectId && b.kind === s.kind && norm(b.nummer) === norm(s.nummer) && !vermutlich.has(b.id),
    );
    if (kandidaten.length !== 1) continue;
    const b = kandidaten[0];
    vermutlich.set(b.id, s.id);
    if (getrennt.has(s.id)) continue;
    eintrag.set(s.id, b.id);
    if (s.kind !== 'verzeichnis') continue;
    // Pläne des Verzeichnisses über die Plancodierung
    const bPlaene = bestand.documents.filter((d) => d.parentId === b.id && !sNachId.has(d.id));
    const verwendet = new Set<ID>();
    for (const plan of sicherung.documents.filter((d) => d.parentId === s.id && !bNachId.has(d.id))) {
      const t = bPlaene.find((d) => !verwendet.has(d.id) && norm(d.nummer) !== '' && norm(d.nummer) === norm(plan.nummer));
      if (t) {
        eintrag.set(plan.id, t.id);
        verwendet.add(t.id);
      }
    }
  }

  return { funktion, standard, eigen, ohneKontakt, eintrag, vermutlich, getrennt };
}

/** Die Sicherung in den Kennungen des Bestands (Funktionen, eigene Kontakte, zusammengeführte Einträge). */
function abbilden(sicherung: AppData, z: Zuordnung): AppData {
  const rolle = (id: ID) => z.funktion.get(id) ?? id;
  const kontakt = (id: ID | null) => (id !== null && z.eigen.has(id) ? (z.eigen.get(id) ?? null) : id);
  const eintrag = (id: ID | null) => (id === null ? null : (z.eintrag.get(id) ?? id));
  return {
    ...sicherung,
    standardRollen: sicherung.standardRollen.map((r) => ({ ...r, id: z.standard.get(r.id) ?? r.id })),
    roles: sicherung.roles.map((r) => ({ ...r, id: rolle(r.id) })),
    contacts: sicherung.contacts
      .filter((c) => !z.ohneKontakt.has(c.id))
      .map((c) => ({ ...c, zuordnungen: c.zuordnungen.map((zu) => ({ ...zu, roleId: rolle(zu.roleId) })) })),
    documents: sicherung.documents.map((d) => ({
      ...d,
      id: eintrag(d.id) ?? d.id,
      parentId: eintrag(d.parentId),
      paketId: eintrag(d.paketId),
    })),
    runs: sicherung.runs.map((r) => ({
      ...r,
      documentId: eintrag(r.documentId) ?? r.documentId,
      steps: r.steps.map((s) => ({
        ...s,
        contactId: kontakt(s.contactId),
        historie: s.historie.map((h) => ({ ...h, contactId: kontakt(h.contactId) })),
        erinnerungen: s.erinnerungen.map((e) => ({ ...e, contactId: kontakt(e.contactId) })),
      })),
    })),
  };
}

/* ------------------------------------------------------------------ */
/* Vergleich                                                           */
/* ------------------------------------------------------------------ */

const formProjekt = (p: Project) => ohne(p, 'geaendertAm', 'markiert');
/** Ein Pflichtenheft, das der Sicherung fehlt, bleibt im Bestand (`case 'projekt'`) – es ist dann kein Unterschied. */
const projektGeaendert = (b: Project, s: Project): boolean =>
  feldUnterschiede(s.pflichtenheft ? formProjekt(b) : ohne(formProjekt(b), 'pflichtenheft'), formProjekt(s)).length > 0;
const formFunktion = (r: Role | StandardRolle) => ohne(r, 'id', 'geaendertAm');
const formKontakt = (c: Contact) => ({
  ...ohne(c, 'geaendertAm'),
  zuordnungen: c.zuordnungen.map(stabil).sort(),
});
const formWorkflow = (t: ProcessTemplate) => ohne(t, 'geaendertAm');
const formVorlage = (t: EmailTemplate) => ohne(t);
const formEintrag = (d: PlanDocument) => ({
  ...ohne(d, 'geaendertAm', 'planlaufModus', 'eigenerLauf'),
  planlaufModus: d.kind === 'verzeichnis' ? (d.planlaufModus ?? 'gebuendelt') : undefined,
  eigenerLauf: d.eigenerLauf ? true : undefined,
});
/**
 * Eingabefelder eines Laufs: ohne Protokoll, berechnete (auch festgehaltene) Termine samt dem
 * Kennzeichen ihrer Zählweise (`kalendertageVorFassung20` – bei einer Übernahme kommen beide aus
 * der Sicherung, `laufVereinigen`), automatische
 * Zuständigkeit und geschätzten Wiedereingang. Beim Basisplan zählt der Inhalt,
 * nicht der Zeitpunkt – die Umstellung auf Fassung 13 legt ihn mit dem Zeitpunkt
 * der Umstellung fest, Bestand und ältere Sicherung unterscheiden sich sonst stets.
 * Der Workflow beim Start (`workflowStand`) ist keine Eingabe: Er steht seit dem Start
 * fest und folgt danach nur umbenannten Funktionen.
 */
const formLauf = (r: PlanRun) => ({
  // Festgehaltene freie Tage (freieTageFest) entstehen beim Laden – eine Sicherung vor Fassung 24 hält ihre eigenen fest
  ...ohne(r, 'protokoll', 'basis', 'kalendertageVorFassung20', 'freieTageFest', 'workflowStand'),
  basis: r.basis ? ohne(r.basis, 'festgelegtAm') : r.basis,
  steps: r.steps.map((s) => ({
    ...ohne(s, 'eingangDatum', 'historie', 'erinnerungen', 'letzteErinnerung', 'sollDatum', 'sollFest', 'vorSollFest', 'contactId', 'eingangIst', 'eingangGeschaetzt'),
    sollDatum: s.sollManuell ? s.sollDatum : null,
    contactId: s.contactManuell ? s.contactId : null,
    eingangIst: s.eingangGeschaetzt ? null : s.eingangIst,
  })),
});

const historieSchluessel = (h: { durchlauf: number; blockDurchgang: number; beendetAm: string }) =>
  `${h.durchlauf}|${h.blockDurchgang}|${h.beendetAm}`;
const erinnerungSchluessel = (e: { zeitpunkt: string; an: string; betreff: string }) => `${e.zeitpunkt}|${e.an}|${e.betreff}`;

/** Felder eines Schritts, soweit sie nicht schon `FELDNAMEN` nennt. */
const SCHRITT_FELDNAMEN: Record<string, string> = {
  ...FELDNAMEN,
  name: 'Bezeichnung',
  typ: 'Art',
  roleName: 'Funktion',
  contactId: 'Person von Hand',
  contactManuell: 'Person von Hand',
  fristTage: 'Frist',
  sollDatum: 'Soll von Hand',
  sollManuell: 'Soll von Hand',
  sollGrund: 'Soll von Hand',
  sollSeite: 'Soll von Hand',
  istDatum: 'Ist',
  eingangIst: 'Eingang',
  abschlussInfo: 'Angaben beim Erledigen',
  verzugZuordnung: 'Zuordnung des Verzugs',
  nacharbeitSeite: 'Ursache der Nacharbeit',
  parallel: 'paralleler Block',
  blockDurchgang: 'Durchlauf',
  durchlauf: 'Durchlauf',
  abweichung: 'Abweichung vom Workflow',
  antworten: 'Antworten',
  gewaehlteAntwortId: 'Antwort',
  naechster: 'Nachfolger',
  nachweis: 'Nachweis',
  nachweisNummer: 'Nummer des Nachweises',
  freigabeDatum: 'Freigabedatum',
  pruefberichtErstellt: 'Prüfbericht erstellt am',
  mails: 'E-Mail-Regeln',
  versandAnliegen: 'Versand',
};

const inWorten = <T extends string>(labels: Record<T, string>, wert: unknown): string => labels[wert as T] ?? '';

/** Werte der Schrittfelder in Worten – im Workflow wie im Planlauf. */
const SCHRITT_WERTE: Record<string, (x: Felder) => string> = {
  [SCHRITT_FELDNAMEN.typ]: (x) => inWorten(STEP_TYPE_LABEL, x.typ),
  [SCHRITT_FELDNAMEN.fristTage]: (x) => tageText(Number(x.fristTage)),
  [SCHRITT_FELDNAMEN.nachweis]: (x) => inWorten(NACHWEIS_LABEL, x.nachweis),
  [SCHRITT_FELDNAMEN.versandAnliegen]: (x) => inWorten(VERSAND_ANLIEGEN_LABEL, x.versandAnliegen),
  [SCHRITT_FELDNAMEN.naechster]: nurName,
};

/** Haben die gemeinsamen Schritte eine andere Reihenfolge? */
function andereReihenfolge(b: { id: ID }[], s: { id: ID }[]): boolean {
  const [inB, inS] = [b, s].map((l) => new Set(l.map((x) => x.id)));
  return stabil(b.filter((x) => inS.has(x.id)).map((x) => x.id)) !== stabil(s.filter((x) => inB.has(x.id)).map((x) => x.id));
}

/** Erinnerungen eines Laufs der Sicherung, die der Bestand nicht kennt? */
const neueErinnerungen = (b: PlanRun, s: PlanRun): boolean => {
  const bSchritte = new Map(b.steps.map((x) => [x.id, x]));
  return s.steps.some((st) => {
    const da = new Set((bSchritte.get(st.id)?.erinnerungen ?? []).map(erinnerungSchluessel));
    return st.erinnerungen.some((e) => !da.has(erinnerungSchluessel(e)));
  });
};

/** Gleicher Stand: gleiche Eingaben, und die Sicherung kennt weder frühere Durchläufe noch Erinnerungen, die dem Bestand fehlen. */
function laufGleich(b: PlanRun, s: PlanRun): boolean {
  if (feldUnterschiede(formLauf(b), formLauf(s)).length > 0) return false;
  const bSchritte = new Map(b.steps.map((x) => [x.id, x]));
  const neueHistorie = s.steps.some((st) => {
    const da = new Set((bSchritte.get(st.id)?.historie ?? []).map(historieSchluessel));
    return st.historie.some((h) => !da.has(historieSchluessel(h)));
  });
  return !neueHistorie && !neueErinnerungen(b, s);
}

/* ------------------------------------------------------------------ */
/* Eintragseinheiten                                                   */
/* ------------------------------------------------------------------ */

interface Einheit {
  oben: PlanDocument;
  docs: PlanDocument[];
  runs: PlanRun[];
}

function einheitenVon(daten: AppData): Map<ID, Einheit> {
  const nachId = new Map(daten.documents.map((d) => [d.id, d]));
  const einheiten = new Map<ID, Einheit>();
  const obenVon = new Map<ID, ID>();
  for (const d of daten.documents) {
    const oben = obersterEintrag(d, nachId);
    obenVon.set(d.id, oben);
    if (!einheiten.has(oben)) einheiten.set(oben, { oben: nachId.get(oben)!, docs: [], runs: [] });
    einheiten.get(oben)!.docs.push(d);
  }
  for (const r of daten.runs) {
    const oben = obenVon.get(r.documentId);
    if (oben) einheiten.get(oben)!.runs.push(r);
  }
  return einheiten;
}

function einheitZusatz(e: Einheit): string {
  const teile: string[] = [];
  const plaene = e.docs.filter((d) => d.id !== e.oben.id).length;
  if (e.oben.kind === 'verzeichnis') teile.push(anzahl(plaene, 'Plan', 'Pläne'));
  if (e.oben.kind !== 'paket') {
    const laufend = e.runs.filter((r) => r.status === 'laufend').length;
    teile.push(`${anzahl(e.runs.length, 'Planlauf', 'Planläufe')}${laufend ? ` (${laufend} laufend)` : ''}`);
  }
  return teile.join(', ');
}

const einheitZuletzt = (e: Omit<Einheit, 'oben'> | undefined): string | null =>
  e ? juengster([...e.docs.map((d) => d.geaendertAm), ...e.runs.map(laufZuletzt)]) : null;

/** „Planlauf …“ – ohne doppeltes „Planlauf“, wenn der Name schon damit beginnt. */
const laufName = (r: PlanRun) =>
  `${/^Planlauf\s/.test(r.name) ? r.name : `Planlauf „${r.name}“`}${r.index ? ` (Index ${r.index})` : ''}`;

/** Läufe des Bestands, die bei Übernahme der Einheit als „durch Sicherung ersetzt“ enden (nennt `einheitVergleich`). */
function endendeLaeufe(b: Einheit, s: Einheit): PlanRun[] {
  const sDocs = new Set(s.docs.map((d) => d.id));
  const sRuns = new Set(s.runs.map((r) => r.id));
  return b.runs.filter((r) => istAktuellerLauf(r) && !sRuns.has(r.id) && sDocs.has(r.documentId));
}

/** Weicht die Einheit der Sicherung vom Bestand ab? */
function einheitGeaendert(b: Einheit, s: Einheit): boolean {
  const bDocs = new Map(b.docs.map((d) => [d.id, d]));
  const bRuns = new Map(b.runs.map((r) => [r.id, r]));
  return (
    s.docs.some((d) => !bDocs.has(d.id) || feldUnterschiede(formEintrag(bDocs.get(d.id)!), formEintrag(d)).length > 0) ||
    s.runs.some((r) => !bRuns.has(r.id) || !laufGleich(bRuns.get(r.id)!, r)) ||
    endendeLaeufe(b, s).length > 0
  );
}

/* ------------------------------------------------------------------ */
/* Was die Übernahme ändert – und was im Bestand verloren ginge        */
/* ------------------------------------------------------------------ */

const STAMMDATEN_NAMEN: Partial<Record<keyof ProjektStammdaten, string>> = {
  station: 'Station',
  stationKuerzel: 'Kürzel der Betriebsstelle',
  bahnhofsNummer: 'Bahnhofsnummer',
  stationsKm: 'Stations-Kilometrierung',
  auftraggeber: 'Auftraggeber',
  geschaeftsbereich: 'Geschäftsbereich',
  region: 'Region',
  planungsphase: 'Planungsphase',
  sharepointZentral: 'Zentraler SharePoint-Ordner',
};

/** Freie Tage eines Projekts mit ihren Daten: „24.12.2026 bis 06.01.2027 (Betriebsruhe), …“ – von allen nur die aus `davon`. */
function freieTageText(p: Project, davon: ReadonlySet<ISODate>): string {
  // Gegliedert wie in den Einstellungen; von einem Zeitraum nur, was gefragt ist
  const eintraege = freieTageGliedern(p.settings.feiertage ?? [], p.settings.freieTageNamen)
    .map((e) => ({ ...e, tage: e.tage.filter((d) => davon.has(d)) }))
    .filter((e) => e.tage.length > 0)
    .sort((x, y) => eintragBeginn(x).localeCompare(eintragBeginn(y)))
    .map((e) => {
      const [von, bis] = [e.tage[0], e.tage[e.tage.length - 1]];
      const name = e.art === 'feiertag' ? e.name : (e.bezeichnung ?? '');
      return `${von === bis ? formatDate(von) : `${formatDate(von)} bis ${formatDate(bis)}`}${name ? ` (${name})` : ''}`;
    });
  const gezeigt = eintraege.length > 13 ? eintraege.slice(0, 12) : eintraege;
  const rest = eintraege.length - gezeigt.length;
  return `${gezeigt.join(', ')}${rest ? ` und ${rest} weitere` : ''}`;
}

/** Freie Tage verschieben Termine – entfallende wie hinzukommende stehen mit Datum da. */
function freieTageVergleich(b: Project, s: Project): Vergleich {
  const [alt, neu] = [b, s].map((p) => new Set(p.settings.feiertage ?? []));
  const weg = new Set([...alt].filter((d) => !neu.has(d)));
  const dazu = new Set([...neu].filter((d) => !alt.has(d)));
  const [namenB, namenS] = [b, s].map((p) =>
    Object.fromEntries(Object.entries(p.settings.freieTageNamen ?? {}).filter(([d]) => alt.has(d) && neu.has(d))),
  );
  return {
    verlust: weg.size ? [`${weg.size === 1 ? '1 freier Tag entfällt' : `${weg.size} freie Tage entfallen`}: ${freieTageText(b, weg)}`] : [],
    unterschiede: [
      ...(dazu.size ? [`${dazu.size === 1 ? '1 freier Tag kommt' : `${dazu.size} freie Tage kommen`} hinzu: ${freieTageText(s, dazu)}`] : []),
      ...(stabil(namenB) !== stabil(namenS) ? ['Bezeichnung freier Tage'] : []),
    ],
  };
}

const PFLICHTENHEFT_NAMEN: Record<string, string> = {
  titel: 'Titel auf dem Deckblatt',
  deckblatt: 'Text auf dem Deckblatt',
  titelbild: 'Titelbild',
  aufgestellt: 'Unterschrift „Aufgestellt“',
  freigegeben: 'Unterschrift „Freigegeben“',
  gewerkNamen: 'Bezeichnungen der Gewerke',
  zeilenNamen: 'Bezeichnungen der Ansprechpartner',
  workflowHinweis: 'Hinweis unter den Ablaufdiagrammen',
};

const entfaellt = (n: number) => (n === 1 ? 'entfällt' : 'entfallen');
const hinzu = (n: number) => (n === 1 ? 'kommt hinzu' : 'kommen hinzu');

/**
 * Beide Pflichtenhefte im Vergleich, Kapitel beim Namen. Ein gefüllter Text, den
 * die Sicherung ersetzt, ist ein Verlust, auch wenn das Projekt dort jünger ist:
 * Darin steckt Handarbeit, und der Zeitpunkt des Projekts sagt nichts über sie.
 */
function pflichtenheftVergleich(b: Pflichtenheft, s: Pflichtenheft): Vergleich {
  const unterschrift = (feld: string) => (x: Felder) => {
    const u = x[feld] as Pflichtenheft['aufgestellt'] | undefined;
    return u ? [u.name, u.funktion, u.ort, u.datum ? formatDate(u.datum) : ''].filter(Boolean).join(', ') : '';
  };
  // Kapitel, Anlagen und Ausgaben folgen einzeln
  const deckblatt = (p: Pflichtenheft) => ohne(p, 'abschnitte', 'workflows', 'plancodierung', 'ausgaben', 'stand');
  const v = felderVergleich(deckblatt(b), deckblatt(s), {
    namen: PFLICHTENHEFT_NAMEN,
    werte: {
      [PFLICHTENHEFT_NAMEN.titelbild]: nurName,
      [PFLICHTENHEFT_NAMEN.aufgestellt]: unterschrift('aufgestellt'),
      [PFLICHTENHEFT_NAMEN.freigegeben]: unterschrift('freigegeben'),
    },
    verlust: ['titel', 'deckblatt', 'aufgestellt', 'freigegeben', 'workflowHinweis'],
  });
  if (b.titelbild && !s.titelbild) {
    v.unterschiede = v.unterschiede.filter((x) => x !== PFLICHTENHEFT_NAMEN.titelbild);
    v.verlust.push('Titelbild entfällt');
  }

  // Kapitel
  const [altK, neuK] = [b, s].map((p) => new Map(p.abschnitte.map((a) => [a.schluessel, a])));
  const liste = (l: { titel: string }[]) => namenListe(l.map((a) => a.titel), 12);
  const gemeinsam = [...altK.values()].flatMap((alt) => (neuK.has(alt.schluessel) ? [{ alt, neu: neuK.get(alt.schluessel)!, titel: alt.titel }] : []));
  const texte = gemeinsam.filter(({ alt, neu }) => alt.text !== neu.text);
  const weg = b.abschnitte.filter((a) => !neuK.has(a.schluessel));
  const dazu = s.abschnitte.filter((a) => !altK.has(a.schluessel));
  const geleert = texte.filter(({ alt, neu }) => gefuellt(alt.text) && !gefuellt(neu.text));
  const ersetzt = texte.filter(({ alt, neu }) => gefuellt(alt.text) && gefuellt(neu.text));
  const neuerText = texte.filter(({ alt }) => !gefuellt(alt.text));
  if (weg.length) v.verlust.push(`Kapitel ${liste(weg)} ${entfaellt(weg.length)}`);
  if (geleert.length) v.verlust.push(`Text in ${liste(geleert)} entfällt`);
  if (ersetzt.length) v.verlust.push(`Text in ${liste(ersetzt)} wird ersetzt`);
  if (neuerText.length) v.unterschiede.push(`Text in ${liste(neuerText)} kommt hinzu`);
  if (dazu.length) v.unterschiede.push(`Kapitel ${liste(dazu)} ${hinzu(dazu.length)}`);
  for (const { alt, neu, titel } of gemeinsam) {
    const form = (a: Pflichtenheft['abschnitte'][number]) => ohne({ ...a, funktionen: a.funktionen.join(', ') }, 'id', 'schluessel', 'text');
    const felder = felderVergleich(form(alt), form(neu), {
      namen: { ...FELDNAMEN, art: 'Art', ebene: 'Gliederung', funktionen: 'Funktionen', kontaktIds: 'Personen' },
    }).unterschiede;
    if (felder.length) v.unterschiede.push(`Kapitel „${titel}“ (${felder.join(', ')})`);
  }
  const kennungen = (p: Pflichtenheft) => p.abschnitte.map((a) => ({ id: a.schluessel }));
  if (andereReihenfolge(kennungen(b), kennungen(s))) v.unterschiede.push('Reihenfolge der Kapitel');

  // Anlagen: Workflows und Plancodierung
  const [altW, neuW] = [b, s].map((p) => new Map(p.workflows.map((w) => [w.workflowId, w])));
  const anlagenWeg = b.workflows.filter((w) => !neuW.has(w.workflowId));
  const anlagenDazu = s.workflows.filter((w) => !altW.has(w.workflowId));
  const anlagenAnders = b.workflows.filter((w) => neuW.has(w.workflowId) && neuW.get(w.workflowId)!.titel !== w.titel);
  if (anlagenWeg.length) v.verlust.push(`Anlage ${liste(anlagenWeg)} ${entfaellt(anlagenWeg.length)}`);
  if (anlagenDazu.length) v.unterschiede.push(`Anlage ${liste(anlagenDazu)} ${hinzu(anlagenDazu.length)}`);
  if (anlagenAnders.length) v.unterschiede.push(`Titel der Anlage ${liste(anlagenAnders)}`);
  if (andereReihenfolge(b.workflows.map((w) => ({ id: w.workflowId })), s.workflows.map((w) => ({ id: w.workflowId })))) {
    v.unterschiede.push('Reihenfolge der Anlagen');
  }
  // Kategorien über die Kennung, ersatzweise den Namen – zwei für sich erstellte Pflichtenhefte haben verschiedene Kennungen
  const katB = b.plancodierung.kategorien;
  const katS = s.plancodierung.kategorien.map((k) => ({ ...k, id: (katB.find((x) => x.id === k.id) ?? katB.find((x) => x.name === k.name))?.id ?? k.id }));
  const kategorien = (l: { name: string }[]) => `Plancodierung: Kategorie ${namenListe(l.map((k) => k.name), 12)}`;
  const katWeg = katB.filter((k) => !katS.some((x) => x.id === k.id));
  const katDazu = katS.filter((k) => !katB.some((x) => x.id === k.id));
  const katAnders = katB.filter((k) => katS.some((x) => x.id === k.id && stabil(x) !== stabil(k)));
  if (katWeg.length) v.verlust.push(`${kategorien(katWeg)} ${entfaellt(katWeg.length)}`);
  if (katDazu.length) v.unterschiede.push(`${kategorien(katDazu)} ${hinzu(katDazu.length)}`);
  if (katAnders.length) v.unterschiede.push(`${kategorien(katAnders)} geändert`);
  if (andereReihenfolge(katB, katS)) v.unterschiede.push('Plancodierung: Reihenfolge der Kategorien');
  v.unterschiede.push(...felderVergleich({ hinweis: b.plancodierung.hinweis }, { hinweis: s.plancodierung.hinweis }, { namen: { hinweis: 'Plancodierung: Hinweis' } }).unterschiede);

  // Ausgaben – der Stand der letzten folgt ihnen
  const datum = (l: Pflichtenheft['ausgaben']) => `${l.length === 1 ? 'Ausgabe' : `${l.length} Ausgaben`} vom ${l.map((a) => formatDate(a.datum)).join(', ')}`;
  const [altA, neuA] = [b, s].map((p) => new Map(p.ausgaben.map((a) => [a.id, a])));
  const ausgabenWeg = b.ausgaben.filter((a) => !neuA.has(a.id));
  const ausgabenDazu = s.ausgaben.filter((a) => !altA.has(a.id));
  const ausgabenAnders = b.ausgaben.filter((a) => neuA.has(a.id) && stabil(ohne(a, 'standVorher')) !== stabil(ohne(neuA.get(a.id)!, 'standVorher')));
  if (ausgabenWeg.length) v.verlust.unshift(`${datum(ausgabenWeg)} ${entfaellt(ausgabenWeg.length)}`);
  if (ausgabenDazu.length) v.unterschiede.push(`${datum(ausgabenDazu)} ${hinzu(ausgabenDazu.length)}`);
  if (ausgabenAnders.length) v.unterschiede.push(`Änderungsindex der ${datum(ausgabenAnders)}`);
  if (!ausgabenWeg.length && !ausgabenDazu.length && stabil(b.stand) !== stabil(s.stand)) v.unterschiede.push('Stand der letzten Ausgabe');

  return { unterschiede: v.unterschiede.map((x) => `Pflichtenheft: ${x}`), verlust: v.verlust.map((x) => `Pflichtenheft: ${x}`) };
}

const strecken = (x: Felder) =>
  ((x.strecken ?? []) as ProjektStammdaten['strecken'])
    .map((k) => [k.nummer, k.bezeichnung, k.kmVon || k.kmBis ? `km ${k.kmVon || '–'} bis ${k.kmBis || '–'}` : ''].filter(Boolean).join(' '))
    .join('; ');

function projektVergleich(b: Project, s: Project): Vergleich {
  const wegStrecken = b.stammdaten.strecken.length - s.stammdaten.strecken.length;
  const teile: Vergleich[] = [
    freieTageVergleich(b, s),
    // Ein Pflichtenheft, das der Sicherung fehlt, bleibt im Bestand (`case 'projekt'`)
    b.pflichtenheft && s.pflichtenheft
      ? pflichtenheftVergleich(pflichtenheftAufbereiten(b.pflichtenheft), pflichtenheftAufbereiten(s.pflichtenheft))
      : { unterschiede: s.pflichtenheft ? ['Pflichtenheft kommt hinzu'] : [], verlust: [] },
    felderVergleich(ohne(formProjekt(b), 'pflichtenheft', 'stammdaten', 'settings'), ohne(formProjekt(s), 'pflichtenheft', 'stammdaten', 'settings'), {
      verlust: ['nummer', 'gNummer', 'name', 'beschreibung'],
    }),
    felderVergleich({ ...b.stammdaten }, { ...s.stammdaten }, {
      namen: { ...(STAMMDATEN_NAMEN as Record<string, string>), strecken: 'Strecken' },
      werte: {
        Strecken: strecken,
        [STAMMDATEN_NAMEN.geschaeftsbereich!]: (x) =>
          GESCHAEFTSBEREICHE.find((g) => g.id === x.geschaeftsbereich)?.label ?? String(x.geschaeftsbereich ?? ''),
      },
      verlust: Object.keys(STAMMDATEN_NAMEN),
      ohne: new Set(wegStrecken > 0 ? ['Strecken'] : []),
    }),
    {
      unterschiede: [],
      verlust:
        wegStrecken > 0
          ? [`${wegStrecken === 1 ? '1 Strecke' : `${wegStrecken} Strecken`} ${entfaellt(wegStrecken)}: ${strecken({ ...b.stammdaten })} → ${strecken({ ...s.stammdaten }) || '–'}`]
          : [],
    },
    felderVergleich(ohne(b.settings, 'feiertage', 'freieTageNamen'), ohne(s.settings, 'feiertage', 'freieTageNamen'), {
      namen: {
        erinnerungVorlaufTage: 'Vorlaufzeit „Demnächst fällig“',
        fristenInArbeitstagen: 'Zählweise der Fristen',
        absenderName: 'Name des Absenders',
        absenderEmail: 'E-Mail des Absenders',
      },
      werte: { 'Vorlaufzeit „Demnächst fällig“': (x) => tageText(Number(x.erinnerungVorlaufTage)) },
      verlust: ['absenderName', 'absenderEmail'],
    }),
  ];
  const v: Vergleich = { unterschiede: teile.flatMap((x) => x.unterschiede), verlust: teile.flatMap((x) => x.verlust) };
  // Nichts davon anders als gezeigt, etwa nur Kennungen im Pflichtenheft: dann wenigstens der Name des Felds
  if (!v.unterschiede.length && !v.verlust.length) v.unterschiede = feldUnterschiede(formProjekt(b), formProjekt(s));
  return v;
}

const funktionVergleich = (b: Role | StandardRolle, s: Role | StandardRolle): Vergleich =>
  felderVergleich(formFunktion(b), formFunktion(s), {
    werte: {
      [FELDNAMEN.seite]: (x) => inWorten(SEITE_LABEL, x.seite),
      [FELDNAMEN.art]: (x) => artText(String(x.art ?? '')),
      [FELDNAMEN.farbe]: nurName,
    },
    verlust: ['kuerzel', 'beschreibung', 'seite'],
  });

const PERSON_ANGABEN = [
  'anrede',
  'vorname',
  'nachname',
  'firma',
  'email',
  'telefon',
  'mobil',
  'oe',
  'anschrift',
  'sharepointEingang',
  'sharepointAusgang',
  'notiz',
];

/**
 * `sKontakte`: Kontakte der Sicherung – hat dort jemand anderes die Funktion, steht er dabei. Welche
 * Funktionen hinzukommen, hängt an der ganzen Auswahl (`besetzungNachAuswahl`) und steht hier nicht.
 */
function kontaktVergleich(b: Contact, s: Contact, sKontakte: Contact[], funktion: (id: ID) => string): Vergleich {
  const felder = felderVergleich(ohne(b, 'zuordnungen', 'geaendertAm'), ohne(s, 'zuordnungen', 'geaendertAm'), { verlust: PERSON_ANGABEN });
  const gewerk = (c: Contact, id: ID) => stabil(c.zuordnungen.filter((z) => z.roleId === id).map(stabil).sort());
  const gemeinsam = [...new Set(b.zuordnungen.map((z) => z.roleId))].filter((id) => hatFunktion(s, id));
  return {
    unterschiede: [
      ...felder.unterschiede,
      ...gemeinsam.filter((id) => gewerk(b, id) !== gewerk(s, id)).map((id) => `Gewerk zur Funktion „${funktion(id)}“`),
    ],
    verlust: [
      ...b.zuordnungen
        .filter((z) => !hatFunktion(s, z.roleId))
        .map((z) => {
          const jetzt = sKontakte.find((c) => hatFunktion(c, z.roleId));
          return `Funktion „${funktion(z.roleId)}“ entfällt${jetzt ? ` – in der Sicherung bei ${kontaktName(jetzt)}` : ''}`;
        }),
      ...felder.verlust,
    ],
  };
}

function workflowVergleich(b: ProcessTemplate, s: ProcessTemplate): Vergleich {
  const v = felderVergleich(ohne(formWorkflow(b), 'steps'), ohne(formWorkflow(s), 'steps'), { verlust: ['beschreibung'] });
  const [alt, neu] = [b, s].map((t) => new Map(t.steps.map((x) => [x.id, x])));
  const liste = (l: { name: string }[]) => namenListe(l.map((x) => x.name), 12);
  const weg = b.steps.filter((x) => !neu.has(x.id));
  const dazu = s.steps.filter((x) => !alt.has(x.id));
  if (weg.length) v.verlust.push(`Schritt ${liste(weg)} ${entfaellt(weg.length)}`);
  if (dazu.length) v.unterschiede.push(`Schritt ${liste(dazu)} ${hinzu(dazu.length)}`);
  const namen: Record<string, string> = { ...SCHRITT_FELDNAMEN, beschreibung: 'Hinweis zum Schritt' };
  for (const x of b.steps) {
    const y = neu.get(x.id);
    if (!y) continue;
    const genannt = new Set<string>();
    if (gefuellt(x.beschreibung) && !gefuellt(y.beschreibung)) {
      v.verlust.push(`Hinweis zu „${x.name}“ entfällt: ${wertText(x.beschreibung)}`);
      genannt.add(namen.beschreibung);
    }
    const regeln = regelnVon(x).length - regelnVon(y).length;
    if (regeln > 0) {
      v.verlust.push(`${regeln === 1 ? '1 E-Mail-Regel' : `${regeln} E-Mail-Regeln`} an „${x.name}“ ${entfaellt(regeln)}`);
      genannt.add(namen.mails);
    }
    const felder = felderVergleich({ ...x }, { ...y }, { namen, werte: SCHRITT_WERTE, ohne: genannt }).unterschiede;
    if (felder.length) v.unterschiede.push(`„${x.name}“ (${felder.join(', ')})`);
  }
  if (andereReihenfolge(b.steps, s.steps)) v.unterschiede.push('Reihenfolge der Schritte');
  return v;
}

/** Eine Ausführung eines Schritts – der laufende oder ein früherer Durchlauf – in gemeinsamer Form. */
interface Ausfuehrung {
  durchlauf: number;
  status: RunStep['status'];
  ist: ISODate | null;
  antwort: string | null;
  nummer: string | null;
  freigabeDatum?: ISODate;
  pruefberichtErstellt?: ISODate;
  sollVonHand: ISODate | null;
  sollGrund?: string;
  sollSeite?: RunStep['sollSeite'];
  bemerkung: string;
  verzugZuordnung: RunStep['verzugZuordnung'];
  nacharbeitSeite: RunStep['nacharbeitSeite'];
  /** Was nur frühere bzw. nur der laufende Durchlauf führen – verglichen wird es mit seinesgleichen. */
  eigene: Felder;
}

const AUSFUEHRUNG_NAMEN: Record<string, string> = {
  ...SCHRITT_FELDNAMEN,
  ist: SCHRITT_FELDNAMEN.istDatum,
  antwort: SCHRITT_FELDNAMEN.gewaehlteAntwortId,
  nummer: SCHRITT_FELDNAMEN.nachweisNummer,
  sollVonHand: SCHRITT_FELDNAMEN.sollDatum,
  eingang: SCHRITT_FELDNAMEN.eingangIst,
  kontaktName: 'Person',
  antwortNacharbeit: SCHRITT_FELDNAMEN.gewaehlteAntwortId,
};

const AUSFUEHRUNG_WERTE: Record<string, (x: Felder) => string> = {
  ...SCHRITT_WERTE,
  [AUSFUEHRUNG_NAMEN.status]: (x) => inWorten(STEP_STATUS_LABEL, x.status),
  [AUSFUEHRUNG_NAMEN.antwort]: (x) => wertText(x.antwort ?? ''),
  [AUSFUEHRUNG_NAMEN.sollVonHand]: (x) => (x.sollVonHand ? `${wertText(x.sollVonHand)}${x.sollGrund ? ` (${wertText(x.sollGrund)})` : ''}` : ''),
  [AUSFUEHRUNG_NAMEN.nacharbeitSeite]: (x) => inWorten(SEITE_LABEL, x.nacharbeitSeite),
  [AUSFUEHRUNG_NAMEN.seite]: (x) => inWorten(SEITE_LABEL, x.seite),
};

/** Felder eines Schritts, die zu einer Ausführung gehören – alle übrigen zum Schritt selbst. */
const FELDER_DER_AUSFUEHRUNG = [
  'durchlauf',
  'blockDurchgang',
  'status',
  'istDatum',
  'eingangIst',
  'abschlussInfo',
  'gewaehlteAntwortId',
  'nachweisNummer',
  'freigabeDatum',
  'pruefberichtErstellt',
  'sollDatum',
  'sollManuell',
  'sollGrund',
  'sollSeite',
  'bemerkung',
  'verzugZuordnung',
  'nacharbeitSeite',
];

/** Alle Ausführungen eines Schritts, über Durchlauf und Durchgang durch den Block erkannt (wie `laufVereinigen`). */
const ausfuehrungen = (s: RunStep): Map<string, Ausfuehrung> =>
  new Map([
    ...s.historie.map((h): [string, Ausfuehrung] => [
      `${h.durchlauf}|${h.blockDurchgang}`,
      {
        ...h,
        nummer: h.nachweisNummer,
        sollVonHand: h.sollManuell ? h.soll : null,
        eigene: {
          name: h.name,
          roleName: h.roleName,
          seite: h.seite,
          kontaktName: h.kontaktName,
          eingang: h.eingang,
          fristTage: h.fristTage,
          antwortNacharbeit: h.antwortNacharbeit,
        },
      },
    ]),
    [
      `${s.durchlauf}|${s.blockDurchgang}`,
      {
        ...s,
        ist: s.istDatum,
        antwort: s.antworten.find((a) => a.id === s.gewaehlteAntwortId)?.text ?? null,
        nummer: s.nachweisNummer,
        sollVonHand: s.sollManuell ? s.sollDatum : null,
        eigene: {
          eingangIst: s.eingangGeschaetzt ? null : s.eingangIst,
          abschlussInfo: s.abschlussInfo,
          gewaehlteAntwortId: s.gewaehlteAntwortId,
        },
      },
    ],
  ]);

/** Die vergleichbaren Felder zweier Ausführungen: die gemeinsamen und die eigenen, wenn beide sie führen. */
function ausfuehrungsFelder(a: Ausfuehrung, n: Ausfuehrung): [Felder, Felder] {
  const beide = Object.keys(a.eigene).every((k) => k in n.eigene);
  const form = (x: Ausfuehrung): Felder => ({
    status: x.status,
    ist: x.ist,
    antwort: x.antwort,
    nummer: x.nummer,
    freigabeDatum: x.freigabeDatum,
    pruefberichtErstellt: x.pruefberichtErstellt,
    sollVonHand: x.sollVonHand,
    sollGrund: x.sollVonHand ? x.sollGrund : undefined,
    sollSeite: x.sollVonHand ? x.sollSeite : undefined,
    bemerkung: x.bemerkung,
    verzugZuordnung: x.verzugZuordnung,
    nacharbeitSeite: x.nacharbeitSeite,
    ...(beide ? x.eigene : {}),
  });
  return [form(a), form(n)];
}

/** „ (erledigt am 28.12.2026, Antwort „Ja“, Prüfbericht-Nr. PB-77)“ – leer, solange die Ausführung offen ist. */
function abschlussAngabe(a: Ausfuehrung, nachweis: Nachweis): string {
  if (!istErledigt(a)) return '';
  const teile = [
    `${a.status === 'uebersprungen' ? 'übersprungen' : 'erledigt'}${a.ist ? ` am ${formatDate(a.ist)}` : ''}`,
    a.antwort ? `Antwort „${wertText(a.antwort)}“` : '',
    nachweisText(nachweis, a.nummer, a.freigabeDatum) || (a.nummer ? `Nr. ${a.nummer}` : ''),
  ];
  return ` (${teile.filter(Boolean).join(', ')})`;
}

/**
 * Was sich an einer Ausführung ändert: `a` im Bestand, `n` nach der Übernahme.
 * Dass ein offener Schritt ansteht (Status, fester Eingang), folgt aus den
 * erledigten davor; dass er erledigt ist, sagt `schrittVergleich`.
 */
function ausfuehrungVergleich(a: Ausfuehrung, n: Ausfuehrung, wo: string, wiederOffen: string, nachweis: Nachweis): Vergleich {
  const N = AUSFUEHRUNG_NAMEN;
  const verlust: string[] = [];
  const genannt = new Set<string>();
  if (istErledigt(a) && !istErledigt(n)) {
    verlust.push(`${wiederOffen}${abschlussAngabe(a, nachweis)}`);
    for (const f of ['ist', 'antwort', 'nummer', 'freigabeDatum']) genannt.add(N[f]);
  } else {
    if (a.nummer && a.nummer !== n.nummer) {
      const art = nachweis === 'keine' ? N.nummer : NACHWEIS_LABEL[nachweis];
      verlust.push(n.nummer ? `${art} an ${wo}: ${n.nummer} statt ${a.nummer}` : `${art} an ${wo} entfällt: ${a.nummer}`);
      genannt.add(N.nummer);
    }
    if (a.freigabeDatum && a.freigabeDatum !== n.freigabeDatum) {
      verlust.push(
        `Freigabedatum an ${wo}${n.freigabeDatum ? `: ${formatDate(n.freigabeDatum)} statt ${formatDate(a.freigabeDatum)}` : ` entfällt: ${formatDate(a.freigabeDatum)}`}`,
      );
      genannt.add(N.freigabeDatum);
    }
  }
  if (a.pruefberichtErstellt && (!n.pruefberichtErstellt || n.pruefberichtErstellt < a.pruefberichtErstellt)) {
    verlust.push(`Vermerk „Prüfbericht erstellt am ${formatDate(a.pruefberichtErstellt)}“ an ${wo} entfällt`);
    genannt.add(N.pruefberichtErstellt);
  }
  const entfaelltAn = (name: string, ort: string, wert = '') => {
    verlust.push(`${name} ${ort} ${wo} entfällt${wert ? `: ${wert}` : ''}`);
    genannt.add(name);
  };
  if (a.sollVonHand && !n.sollVonHand) entfaelltAn(N.sollVonHand, 'an', formatDate(a.sollVonHand));
  if (gefuellt(a.bemerkung) && !gefuellt(n.bemerkung)) entfaelltAn(N.bemerkung, 'zu', wertText(a.bemerkung));
  if (a.verzugZuordnung?.length && !n.verzugZuordnung?.length) entfaelltAn(N.verzugZuordnung, 'an');
  if (a.nacharbeitSeite && !n.nacharbeitSeite) entfaelltAn(N.nacharbeitSeite, 'an', SEITE_LABEL[a.nacharbeitSeite]);
  if (!istErledigt(a) || !istErledigt(n)) {
    if (a.status !== n.status) for (const f of ['status', 'eingangIst', 'abschlussInfo']) genannt.add(N[f]);
    if (istErledigt(n)) genannt.add(N.ist);
  }
  const [alt, neu] = ausfuehrungsFelder(a, n);
  return { verlust, unterschiede: felderVergleich(alt, neu, { namen: N, werte: AUSFUEHRUNG_WERTE, ohne: genannt }).unterschiede };
}

/** Was sich an einem Schritt ändert: `alt` im Bestand, `neu` nach der Übernahme. */
interface SchrittVergleich extends Vergleich {
  /** Die Sicherung ist hier weiter: „in der Sicherung erledigt“, „in der Sicherung weiterer Durchlauf“. */
  weiter: string;
  /** Abweichungen früherer Durchläufe, als ganze Sätze. */
  frueher: string[];
}

function schrittVergleich(alt: RunStep, neu: RunStep, formen: [Felder, Felder], person: (id: ID | null) => string): SchrittVergleich {
  const x = `„${alt.name}“`;
  const [vorher, nachher] = [ausfuehrungen(alt), ausfuehrungen(neu)];
  const jetzt = `${alt.durchlauf}|${alt.blockDurchgang}`;
  const v: SchrittVergleich = { unterschiede: [], verlust: [], weiter: '', frueher: [] };

  const genannt = new Set(FELDER_DER_AUSFUEHRUNG.map((f) => SCHRITT_FELDNAMEN[f] ?? f));
  if (alt.durchlauf === neu.durchlauf && alt.contactManuell && alt.contactId && !neu.contactManuell && !istErledigt(neu) && !istErledigt(alt)) {
    genannt.add(SCHRITT_FELDNAMEN.contactId);
  }
  const amSchritt = felderVergleich(formen[0], formen[1], {
    namen: SCHRITT_FELDNAMEN,
    werte: { ...SCHRITT_WERTE, [SCHRITT_FELDNAMEN.contactId]: (f) => (f.contactManuell ? person(f.contactId as ID | null) : '') },
    ohne: genannt,
  }).unterschiede;
  // Das Kennzeichen „Abweichung“ folgt den Angaben – für sich steht es nur, wenn sonst nichts anders ist
  v.unterschiede.push(...(amSchritt.length > 1 ? amSchritt.filter((f) => f !== SCHRITT_FELDNAMEN.abweichung) : amSchritt));

  for (const [schl, a] of vorher) {
    const wo = vorher.size > 1 ? `${x} (${a.durchlauf}. Durchlauf)` : x;
    let n = nachher.get(schl);
    if (!n) {
      // Ein offener Durchlauf ohne Nachfolger ist für sich kein Verlust, wenn die Sicherung schon weiter ist – nur, was an ihm eingetragen war
      if (istErledigt(a) || a.durchlauf > neu.durchlauf) v.verlust.push(`${x}: ${a.durchlauf}. Durchlauf entfällt${abschlussAngabe(a, alt.nachweis)}`);
      n = { ...a, sollVonHand: null, bemerkung: '', verzugZuordnung: [], nacharbeitSeite: null, pruefberichtErstellt: undefined };
    }
    const wiederOffen = a.durchlauf < neu.durchlauf ? `${x}: Abschluss im ${a.durchlauf}. Durchlauf entfällt` : `${x} wäre wieder offen`;
    const e = ausfuehrungVergleich(a, n, wo, wiederOffen, alt.nachweis);
    v.verlust.push(...e.verlust);
    const erledigt = !istErledigt(a) && istErledigt(n) ? 'in der Sicherung erledigt' : '';
    if (schl === jetzt) {
      v.unterschiede.push(...e.unterschiede);
      v.weiter = erledigt;
    } else if (erledigt || e.unterschiede.length) v.frueher.push(`${wo}: ${[erledigt, ...e.unterschiede].filter(Boolean).join(', ')}`);
  }
  if (genannt.has(SCHRITT_FELDNAMEN.contactId)) v.verlust.push(`Von Hand gesetzte Person an ${x} entfällt`);
  if (neu.durchlauf > alt.durchlauf || (neu.durchlauf === alt.durchlauf && neu.blockDurchgang > alt.blockDurchgang)) {
    v.weiter = 'in der Sicherung weiterer Durchlauf';
  }
  if (neu.historie.some((h) => !vorher.has(`${h.durchlauf}|${h.blockDurchgang}`))) v.frueher.push(`${x}: frühere Durchläufe der Sicherung`);
  return v;
}

/** Was sich an einem Lauf ändert: `alt` im Bestand, `neu` nach der Übernahme (`einheitUebernehmen`). `name`: siehe `mitNamen`. */
function laufVergleich(alt: PlanRun, neu: PlanRun, person: (id: ID | null) => string, name: string): Vergleich {
  const v: Vergleich = { unterschiede: [], verlust: [] };
  const namen: Record<string, string> = { ...FELDNAMEN, bemerkung: 'Bemerkung zum Planlauf', eingangSollFest: 'festgehaltenes Eingang Soll' };
  const genannt = new Set<string>();
  if (alt.status !== neu.status) {
    if (alt.status === 'abgebrochen') {
      v.verlust.push(`Abbruch${alt.abbruchDatum ? ` vom ${formatDate(alt.abbruchDatum)}` : ''} entfällt`);
      genannt.add(FELDNAMEN.abbruchArt);
    } else if (alt.status === 'abgeschlossen') v.verlust.push(`${name ? '' : 'Planlauf '}wäre nicht mehr abgeschlossen`);
    if (v.verlust.length && neu.status === 'laufend') genannt.add(FELDNAMEN.status);
  }
  if (alt.ersetztDurch && !neu.ersetztDurch) {
    v.verlust.push(`Vermerk „ersetzt durch ${alt.ersetztDurch.index || '–'}“ entfällt`);
    genannt.add(FELDNAMEN.ersetztDurch);
  }
  // Neu festgelegter Basisplan mit eigenem Grund; ein verlegter folgt dem Eingang Soll
  if (alt.basis && (!neu.basis || (alt.basis.grund !== neu.basis.grund && neuerAls(alt.basis.festgelegtAm, neu.basis.festgelegtAm)))) {
    v.verlust.push(
      `Basisplan entfällt${alt.basis.planEnde ? `: geplantes Ende ${formatDate(alt.basis.planEnde)}` : ''}${alt.basis.grund ? ` (${alt.basis.grund})` : ''}`,
    );
    genannt.add(FELDNAMEN.basis);
  }
  if (gefuellt(alt.bemerkung) && !gefuellt(neu.bemerkung)) {
    v.verlust.push(`${namen.bemerkung} entfällt: ${wertText(alt.bemerkung)}`);
    genannt.add(namen.bemerkung);
  }
  const [formAlt, formNeu] = [formLauf(alt), formLauf(neu)];
  const amLauf = felderVergleich(ohne(formAlt, 'steps'), ohne(formNeu, 'steps'), {
    namen,
    werte: {
      [FELDNAMEN.status]: (x) => inWorten(RUN_STATUS_LABEL, x.status),
      [FELDNAMEN.templateName]: (x) => String(x.templateName ?? ''),
      [FELDNAMEN.abbruchArt]: (x) => [x.abbruchDatum ? formatDate(x.abbruchDatum as ISODate) : '', wertText(x.abbruchGrund ?? '')].filter((w) => w && w !== '–').join(', '),
      [FELDNAMEN.ersetztDurch]: (x) => (x.ersetztDurch as PlanRun['ersetztDurch'])?.index ?? '',
      [FELDNAMEN.documentId]: nurName,
    },
    ohne: genannt,
  }).unterschiede;
  if (amLauf.length) v.unterschiede.push(`${name ? '' : 'Planlauf: '}${amLauf.join(', ')}`);

  // Schritte: Wo die Sicherung nur weiter ist, stehen gleichartige zusammen
  const nachher = new Map(neu.steps.map((s, i) => [s.id, { schritt: s, form: formNeu.steps[i] as Felder }]));
  const vorher = new Set(alt.steps.map((s) => s.id));
  const weiter = new Map<string, string[]>();
  const merke = (gruppe: string, eintrag: string) => weiter.set(gruppe, [...(weiter.get(gruppe) ?? []), eintrag]);
  const einzeln: string[] = [];
  const frueher: string[] = [];
  alt.steps.forEach((s, i) => {
    const n = nachher.get(s.id);
    if (!n) {
      const letzte = [...ausfuehrungen(s).values()].filter(istErledigt).pop();
      v.verlust.push(`Schritt „${s.name}“ entfällt${letzte ? abschlussAngabe(letzte, s.nachweis) : ''}`);
      return;
    }
    const e = schrittVergleich(s, n.schritt, [formAlt.steps[i] as Felder, n.form], person);
    v.verlust.push(...e.verlust);
    const angaben = e.unterschiede.length ? ` (${e.unterschiede.join(', ')})` : '';
    if (e.weiter) merke(e.weiter, `„${s.name}“${angaben}`);
    else if (angaben) einzeln.push(`„${s.name}“${angaben}`);
    frueher.push(...e.frueher);
  });
  for (const s of neu.steps) if (!vorher.has(s.id)) merke('Schritt nur in der Sicherung', `„${s.name}“`);
  v.unterschiede.push(...[...weiter].map(([gruppe, eintraege]) => `${gruppe}: ${eintraege.join(', ')}`), ...einzeln, ...frueher);
  if (andereReihenfolge(alt.steps, neu.steps)) v.unterschiede.push('Reihenfolge der Schritte');
  if (neueErinnerungen(alt, neu)) v.unterschiede.push('Erinnerungen der Sicherung kommen hinzu');
  if (!v.unterschiede.length && !v.verlust.length) v.unterschiede.push('Stand der Schritte');
  return mitNamen(v, name);
}

/** Einträge und Läufe des Bestands zum Nachschlagen – einmal je Abgleich. */
interface Nachschlag {
  docs: Map<ID, PlanDocument>;
  runs: Map<ID, PlanRun>;
  laeufeVon: Map<ID, PlanRun[]>;
  vermerke: Map<string, Loeschvermerk>;
  /** Name eines Eintrags bzw. einer Person – aus dem Bestand, sonst aus der Sicherung. */
  eintrag: (id: unknown) => string;
  person: (id: ID | null) => string;
}

function bestandNachschlagen(bestand: AppData, sicherung: AppData, vermerke: Map<string, Loeschvermerk>): Nachschlag {
  const laeufeVon = new Map<ID, PlanRun[]>();
  for (const r of bestand.runs) laeufeVon.set(r.documentId, [...(laeufeVon.get(r.documentId) ?? []), r]);
  const eintraege = new Map([...sicherung.documents, ...bestand.documents].map((d) => [d.id, d]));
  const personen = new Map([...sicherung.contacts, ...bestand.contacts].map((c) => [c.id, c]));
  return {
    docs: new Map(bestand.documents.map((d) => [d.id, d])),
    runs: new Map(bestand.runs.map((r) => [r.id, r])),
    laeufeVon,
    vermerke,
    eintrag: (id) => (eintraege.has(id as ID) ? eintragName(eintraege.get(id as ID)!) : ''),
    person: (id) => (id !== null && personen.has(id) ? kontaktName(personen.get(id)!) : ''),
  };
}

/**
 * Einträge und Läufe des Bestands, die die Übernahme einer Eintragseinheit
 * berührt. `woanders`: davon die, die im Bestand nicht zu ihr gehören – etwa ein
 * Plan, der inzwischen in einem anderen oder in keinem Planverzeichnis steht.
 */
function betroffene(b: Einheit | undefined, s: Einheit, n: Nachschlag) {
  const vorhanden = <T,>(x: T | undefined): x is T => x !== undefined;
  const eigene = new Set(b?.docs.map((d) => d.id));
  const docs = new Map([...(b?.docs ?? []), ...s.docs.map((d) => n.docs.get(d.id)).filter(vorhanden)].map((d) => [d.id, d]));
  const runs = new Map(
    [...(b?.runs ?? []), ...[...docs.keys()].flatMap((id) => n.laeufeVon.get(id) ?? []), ...s.runs.map((r) => n.runs.get(r.id)).filter(vorhanden)].map((r) => [r.id, r]),
  );
  const woanders = {
    docs: [...docs.values()].filter((d) => !eigene.has(d.id)),
    runs: [...runs.values()].filter((r) => !eigene.has(r.documentId)),
  };
  return { docs, runs, woanders };
}

const EINTRAG_VERLUST = ['nummer', 'titel', 'index', 'gewerk', 'planungsphase', 'eingangSoll', 'datum', 'bemerkung', 'parentId', 'paketId'];

/**
 * Was die Übernahme einer Eintragseinheit im Bestand ändert – ermittelt an der
 * Übernahme selbst (`einheitUebernehmen`), damit Anzeige und Ergebnis nicht
 * auseinanderlaufen. Einträge und Läufe, die im Bestand an anderer Stelle
 * stehen, zählen ebenso; jeder Satz nennt sie beim Namen.
 *
 * `nurEingeordnet`: An ihnen ändert sich allein, dass ein Plan ohne
 * Planverzeichnis in das der Sicherung kommt – kein Inhalt, kein Planlauf; auch
 * ob er einen eigenen Planlauf hat, bleibt gleich.
 */
function einheitVergleich(
  bestand: AppData,
  b: Einheit | undefined,
  s: Einheit,
  { docs, runs, woanders }: ReturnType<typeof betroffene>,
  n: Nachschlag,
): Vergleich & { nurEingeordnet: boolean } {
  const probe = einheitUebernehmen(
    { ...bestand, documents: [...docs.values()], runs: [...runs.values()] },
    b,
    s,
    { zeitpunkt: '', bearbeiter: '', heute: '', quelle: '' },
  ).daten;
  const v: Vergleich = { unterschiede: [], verlust: [] };
  const fremd = new Set(woanders.docs.map((d) => d.id));
  let nurEingeordnet = true;
  const geloescht = (art: 'eintrag' | 'lauf', id: ID) => {
    const vermerk = n.vermerke.get(`${art}:${id}`);
    return vermerk ? ` (im Bestand gelöscht am ${formatDate(vermerk.am.slice(0, 10))})` : '';
  };
  const merke = (e: Vergleich) => {
    v.unterschiede.push(...e.unterschiede);
    v.verlust.push(...e.verlust);
  };

  for (const neu of probe.documents) {
    const alt = docs.get(neu.id);
    if (alt === neu) continue;
    if (!alt) {
      // Eine neue Einheit nennt ihren Umfang schon im Zusatz („3 Pläne“)
      if (b) v.unterschiede.push(`${eintragName(neu)} nur in der Sicherung${geloescht('eintrag', neu.id)}`);
      continue;
    }
    // Ein im Bestand gelöschtes Planpaket kommt nicht mit – die Zuordnung wird geleert (verweiseBereinigen)
    const paketFehlt = neu.paketId && !n.docs.has(neu.paketId) && n.vermerke.has(`eintrag:${neu.paketId}`);
    const [formAlt, formNeu]: [Felder, Felder] = [formEintrag(alt), formEintrag(paketFehlt ? { ...neu, paketId: null } : neu)];
    const e = felderVergleich(formAlt, formNeu, {
      werte: {
        [FELDNAMEN.kind]: (x) => inWorten(DOCUMENT_KIND_LABEL, x.kind),
        [FELDNAMEN.parentId]: (x) => n.eintrag(x.parentId),
        [FELDNAMEN.paketId]: (x) => n.eintrag(x.paketId),
        [FELDNAMEN.planlaufModus]: (x) => inWorten(PLANLAUF_MODUS_LABEL, x.planlaufModus),
        [FELDNAMEN.eigenerLauf]: (x) => (x.eigenerLauf ? 'ja' : 'nein'),
      },
      verlust: EINTRAG_VERLUST,
    });
    if (paketFehlt) e.unterschiede.push(`Planpaket: ${n.eintrag(neu.paketId)}${geloescht('eintrag', neu.paketId!)} – nur, wenn es mitgewählt ist`);
    merke(mitNamen(e, alt.id === s.oben.id ? '' : eintragName(alt)));
    if (
      fremd.has(alt.id) &&
      (alt.parentId ||
        // Sonst gälte für den Plan danach der Planlauf des Verzeichnisses – mit dessen Terminen
        hatEigenenPlanlauf(alt, [...docs.values()]) !== hatEigenenPlanlauf(neu, probe.documents) ||
        feldUnterschiede(ohne(formAlt, 'parentId', 'eigenerLauf'), ohne(formNeu, 'parentId', 'eigenerLauf')).length > 0)
    ) {
      nurEingeordnet = false;
    }
  }

  const sRuns = new Set(s.runs.map((r) => r.id));
  for (const neu of probe.runs) {
    const alt = runs.get(neu.id);
    if (alt === neu) continue;
    if (!alt) {
      if (b || fremd.has(neu.documentId)) v.unterschiede.push(`${laufName(neu)} nur in der Sicherung${geloescht('lauf', neu.id)}`);
      if (fremd.has(neu.documentId)) nurEingeordnet = false;
      continue;
    }
    nurEingeordnet = false;
    if (!sRuns.has(neu.id)) v.verlust.push(`${laufName(alt)} endet als „durch Sicherung ersetzt“`);
    else merke(laufVergleich(alt, neu, n.person, runs.size > 1 || alt.documentId !== s.oben.id ? laufName(alt) : ''));
  }
  return { ...v, nurEingeordnet: nurEingeordnet && v.verlust.length === 0 };
}

/* ------------------------------------------------------------------ */
/* Ermitteln                                                           */
/* ------------------------------------------------------------------ */

const schluessel = (art: ElementArt, id: ID) => `${art}:${id}`;

const ZIEL_ART: Record<VerweisZiel, ElementArt> = {
  projekt: 'projekt',
  funktion: 'funktion',
  kontakt: 'kontakt',
  eintrag: 'eintrag',
  workflow: 'workflow',
  emailVorlage: 'emailVorlage',
  gewerk: 'gewerk',
};

const LOESCH_ART: Record<ElementArt, Loeschvermerk['art']> = {
  gewerk: 'gewerk',
  standardFunktion: 'funktion',
  emailVorlage: 'emailVorlage',
  workflow: 'workflow',
  projekt: 'projekt',
  funktion: 'funktion',
  kontakt: 'kontakt',
  eintrag: 'eintrag',
};

interface Vorlage {
  art: ElementArt;
  id: ID;
  projectId: ID | null;
  bezeichnung: string;
  zusatz?: string;
  bestand: boolean;
  sicherung: boolean;
  /** Weicht die Sicherung vom Bestand ab? */
  geaendert: boolean;
  vergleich?: Vergleich;
  /** Ersetzt auch Einträge, die im Bestand an anderer Stelle stehen – deren Zeitpunkt zählt mit. */
  ersetztWoanders?: boolean;
  /** Ändert an ihnen mehr als ihre Einordnung in ein Planverzeichnis – dann nicht vorgewählt. */
  aendertWoanders?: boolean;
  zuletztBestand: string | null;
  zuletztSicherung: string | null;
}

/** Interner Stand des Abgleichs: Ergebnis samt abgebildeter Sicherung (für die Übernahme). */
interface Ermittelt {
  abgleich: Abgleich;
  sicherung: AppData;
  zuordnung: Zuordnung;
  bEinheiten: Map<ID, Einheit>;
  sEinheiten: Map<ID, Einheit>;
}

function ermitteln(bestand: AppData, sicherungRoh: AppData, getrennt: ReadonlySet<ID>): Ermittelt {
  const z = zuordnen(bestand, sicherungRoh, getrennt);
  const s = abbilden(sicherungRoh, z);
  const vermerke = new Map<string, Loeschvermerk>();
  for (const v of bestand.geloescht ?? []) vermerke.set(`${v.art}:${v.id}`, v);
  // Im Bestand gelöschte Funktionen, die die Sicherung unter einer um „~Gewerk“
  // kürzeren oder längeren Kennung führt (siehe kennungOhneGewerk), bleiben „gelöscht“
  const funktionsVermerke = (bestand.geloescht ?? []).filter((v) => v.art === 'funktion');
  if (funktionsVermerke.length > 0) {
    const funktionen: { id: ID; gewerk: string | null; projectId: ID | null }[] = [
      ...s.standardRollen.map((r) => ({ id: r.id, gewerk: r.gewerk, projectId: null })),
      ...s.roles,
    ];
    for (const r of funktionen) {
      if (vermerke.has(`funktion:${r.id}`)) continue;
      const vermerk = funktionsVermerke.find(
        (v) => v.projectId === r.projectId && gleicheKennung({ id: v.id, gewerk: r.gewerk }, r),
      );
      if (vermerk) vermerke.set(`funktion:${r.id}`, vermerk);
    }
  }

  const elemente: Record<string, AbgleichElement> = {};
  const element = (v: Vorlage, andereNummer = false): AbgleichElement => {
    const vermerk = !v.bestand && v.sicherung ? (vermerke.get(`${LOESCH_ART[v.art]}:${v.id}`) ?? null) : null;
    const zustand: AbgleichZustand = !v.bestand
      ? vermerk
        ? 'geloescht'
        : 'neu'
      : !v.sicherung
        ? 'nur_bestand'
        : v.geaendert
          ? 'geaendert'
          : 'gleich';
    const waehlbar = zustand === 'neu' || zustand === 'geaendert' || zustand === 'geloescht';
    const bestandNeuer = (zustand === 'geaendert' || (waehlbar && !!v.ersetztWoanders)) && neuerAls(v.zuletztBestand, v.zuletztSicherung);
    const e: AbgleichElement = {
      schluessel: schluessel(v.art, v.id),
      art: v.art,
      id: v.id,
      projectId: v.projectId,
      bezeichnung: v.bezeichnung,
      zusatz: v.zusatz ?? '',
      zustand,
      geloescht: vermerk,
      zuletztBestand: v.zuletztBestand,
      zuletztSicherung: v.zuletztSicherung,
      unterschiede: v.vergleich?.unterschiede ?? [],
      verlust: v.vergleich?.verlust ?? [],
      bestandNeuer,
      uebernimmt: [],
      hinweise: [],
      vermutlichDasselbe: null,
      waehlbar,
      // Neue Elemente sind vorbelegt – außer in einem Projekt, das vermutlich ein anderes ist, oder wenn
      // sie einen Eintrag ersetzen, der im Bestand an anderer Stelle steht. Kommt ein Plan ohne
      // Planverzeichnis nur in ein neues, bleibt es dabei: Inhalt und Planlauf sind dieselben.
      vorbelegt: zustand === 'neu' && !andereNummer && !v.aendertWoanders && !bestandNeuer,
      abhaengigkeiten: [],
    };
    elemente[e.schluessel] = e;
    return e;
  };

  /** Elemente einer Liste nach Kennung. */
  function liste<T extends { id: ID }>(
    art: ElementArt,
    b: T[],
    sl: T[],
    form: (x: T) => Record<string, unknown>,
    name: (x: T) => string,
    projectId: (x: T) => ID | null,
    vergleich: (b: T, s: T) => Vergleich = (x, y) => ({ unterschiede: feldUnterschiede(form(x), form(y)), verlust: [] }),
    andereNummer = false,
  ): AbgleichElement[] {
    const zuletzt = (x: T) => (x as { geaendertAm?: string }).geaendertAm ?? null;
    const bNachId = new Map(b.map((x) => [x.id, x]));
    const sNachId = new Map(sl.map((x) => [x.id, x]));
    const ids = [...new Set([...b.map((x) => x.id), ...sl.map((x) => x.id)])];
    return ids
      .map((id) => {
        const alt = bNachId.get(id);
        const neu = sNachId.get(id);
        const x = (neu ?? alt)!;
        const geaendert = !!alt && !!neu && feldUnterschiede(form(alt), form(neu)).length > 0;
        return element(
          {
            art,
            id,
            projectId: projectId(x),
            bezeichnung: name(x),
            bestand: !!alt,
            sicherung: !!neu,
            geaendert,
            vergleich: geaendert ? vergleich(alt!, neu!) : undefined,
            zuletztBestand: alt ? zuletzt(alt) : null,
            zuletztSicherung: neu ? zuletzt(neu) : null,
          },
          andereNummer,
        );
      })
      .sort((a, c) => a.bezeichnung.localeCompare(c.bezeichnung, 'de'));
  }

  // Übergreifend
  const gewerkeListe = (g: string[]) => g.map((name) => ({ id: name }));
  const global: AbgleichGruppe[] = [
    {
      titel: 'Gewerke',
      elemente: liste(
        'gewerk',
        gewerkeListe(bestand.gewerke),
        gewerkeListe(s.gewerke),
        () => ({}),
        (x) => x.id,
        () => null,
      ),
    },
    {
      titel: 'Funktionen',
      elemente: liste('standardFunktion', bestand.standardRollen, s.standardRollen, formFunktion, funktionsName, () => null, funktionVergleich),
    },
    {
      titel: 'E-Mail-Vorlagen',
      elemente: liste(
        'emailVorlage',
        bestand.emailVorlagen,
        s.emailVorlagen,
        formVorlage,
        (t) => t.name,
        () => null,
      ),
    },
    {
      titel: 'Workflows',
      elemente: liste(
        'workflow',
        bestand.templates.filter((t) => t.projectId === null),
        s.templates.filter((t) => t.projectId === null),
        formWorkflow,
        (t) => t.name,
        () => null,
        workflowVergleich,
      ),
    },
  ];
  /** Über Name und Gewerk zugeordnet – nicht, wenn nur frühere Umstellungen die Kennung verlängert haben. */
  const ueberName = (r: { id: ID; gewerk: string | null }, karte: Map<ID, ID>, id: ID) =>
    r.id !== id && karte.get(r.id) === id && !gleicheKennung(r, { id, gewerk: r.gewerk });
  for (const e of global[1].elemente) {
    const roh = sicherungRoh.standardRollen.find((r) => ueberName(r, z.standard, e.id));
    if (roh && e.zustand !== 'nur_bestand') e.hinweise.push('über Name und Gewerk zugeordnet');
  }

  // Je Projekt
  const besetzung = besetzungenVon(bestand, s);
  const nachschlag = bestandNachschlagen(bestand, s, vermerke);
  const bEinheiten = einheitenVon(bestand);
  const sEinheiten = einheitenVon(s);
  const projektIds = [...new Set([...bestand.projects.map((p) => p.id), ...s.projects.map((p) => p.id)])];
  const projekte: AbgleichProjekt[] = [];
  for (const pid of projektIds) {
    const bp = bestand.projects.find((p) => p.id === pid);
    const sp = s.projects.find((p) => p.id === pid);
    const p = (sp ?? bp)!;
    const andere = !!bp && !!sp && norm(bp.nummer) !== norm(sp.nummer);
    const projekt = element(
      {
        art: 'projekt',
        id: pid,
        projectId: pid,
        bezeichnung: [p.nummer, p.name].filter(Boolean).join(' '),
        zusatz: 'Projektdaten',
        bestand: !!bp,
        sicherung: !!sp,
        geaendert: !!bp && !!sp && projektGeaendert(bp, sp),
        vergleich: bp && sp ? projektVergleich(bp, sp) : undefined,
        zuletztBestand: bp?.geaendertAm ?? null,
        zuletztSicherung: sp?.geaendertAm ?? null,
      },
      andere,
    );
    const eintrag: AbgleichProjekt = {
      projectId: pid,
      bezeichnung: projekt.bezeichnung,
      projekt,
      andereNummer: andere ? { bestand: bp!.nummer, sicherung: sp!.nummer } : null,
      kopieHinweise: andere ? kopieHinweise(sicherungRoh, sp!) : [],
      gruppen: [],
    };
    projekte.push(eintrag);
    if (!sp) continue; // Nur im Bestand: bleibt unverändert

    const imProjekt = <T extends { projectId: ID | null }>(x: T) => x.projectId === pid;
    const funktionen = liste(
      'funktion',
      bestand.roles.filter(imProjekt),
      s.roles.filter(imProjekt),
      formFunktion,
      funktionsName,
      () => pid,
      funktionVergleich,
      andere,
    );
    for (const e of funktionen) {
      if (e.zustand !== 'nur_bestand' && sicherungRoh.roles.some((r) => ueberName(r, z.funktion, e.id))) {
        e.hinweise.push('über Name und Gewerk zugeordnet');
      }
    }
    const rollen = new Map([...s.roles, ...bestand.roles].filter(imProjekt).map((r) => [r.id, r]));
    const rolleName = (id: ID) => (rollen.has(id) ? funktionsName(rollen.get(id)!) : 'unbekannte Funktion');
    const sKontakte = s.contacts.filter(imProjekt);
    const kontakte = liste(
      'kontakt',
      bestand.contacts.filter((c) => imProjekt(c) && !c.eigen),
      sKontakte,
      formKontakt,
      (c) => [kontaktName(c), c.vorname || c.nachname ? c.firma : ''].filter(Boolean).join(', ') || 'Ohne Namen',
      () => pid,
      (b, x) => kontaktVergleich(b, x, sKontakte, rolleName),
      andere,
    );
    // Wer für sich allein gewählt jemandem im Bestand die Funktion abnähme, ist nicht vorgewählt
    for (const e of kontakte) {
      if (!e.waehlbar) continue;
      const allein = new Set([e.schluessel]);
      e.uebernimmt = besetzungNachAuswahl(besetzung, e, allein, allein).uebernimmt;
      if (e.uebernimmt.length) e.vorbelegt = false;
    }
    const workflows = liste(
      'workflow',
      bestand.templates.filter(imProjekt),
      s.templates.filter(imProjekt),
      formWorkflow,
      (t) => t.name,
      () => pid,
      workflowVergleich,
      andere,
    );

    // Eintragseinheiten
    const obenIds = [
      ...new Set([
        ...[...bEinheiten.values()].filter((e) => e.oben.projectId === pid).map((e) => e.oben.id),
        ...[...sEinheiten.values()].filter((e) => e.oben.projectId === pid).map((e) => e.oben.id),
      ]),
    ];
    const eintraege = obenIds
      .map((id) => {
        const be = bEinheiten.get(id);
        const se = sEinheiten.get(id);
        const beruehrt = se ? betroffene(be, se, nachschlag) : null;
        const woanders = !!beruehrt && beruehrt.woanders.docs.length + beruehrt.woanders.runs.length > 0;
        const geaendert = !!be && !!se && einheitGeaendert(be, se);
        const vergleich = se && beruehrt && (geaendert || woanders) ? einheitVergleich(bestand, be, se, beruehrt, nachschlag) : undefined;
        const e = element(
          {
            art: 'eintrag',
            id,
            projectId: pid,
            bezeichnung: eintragName((se ?? be)!.oben),
            zusatz: einheitZusatz((se ?? be)!),
            bestand: !!be,
            sicherung: !!se,
            geaendert,
            vergleich,
            ersetztWoanders: woanders,
            aendertWoanders: woanders && !vergleich?.nurEingeordnet,
            // Was die Übernahme außerhalb der Einheit ersetzt, zählt mit
            zuletztBestand: beruehrt && woanders ? juengster([einheitZuletzt(be), einheitZuletzt(beruehrt.woanders)]) : einheitZuletzt(be),
            zuletztSicherung: einheitZuletzt(se),
          },
          andere,
        );
        if (beruehrt?.woanders.docs.length && e.waehlbar) {
          e.hinweise.push(
            `Ersetzt auch ${namenListe(beruehrt.woanders.docs.map(eintragName))} – im Bestand an anderer Stelle geführt.`,
          );
        }
        // Vermutlich dasselbe: zusammengeführt (Kennung des Bestands) oder getrennt (Kennung der Sicherung)
        const sid = z.vermutlich.get(id);
        if (sid !== undefined && !getrennt.has(sid)) {
          e.vermutlichDasselbe = {
            sicherungId: sid,
            bestandId: id,
            bestandBezeichnung: be ? eintragName(be.oben) : e.bezeichnung,
            getrennt: false,
          };
          e.vorbelegt = false;
          e.hinweise.push('Vermutlich derselbe Eintrag wie im Bestand – gleiche Codierung, andere Kennung.');
        }
        for (const [bid, sidG] of z.vermutlich) {
          if (sidG === id && getrennt.has(sidG)) {
            const bOben = bEinheiten.get(bid)?.oben;
            const bezeichnung = bOben ? eintragName(bOben) : e.bezeichnung;
            e.vermutlichDasselbe = { sicherungId: id, bestandId: bid, bestandBezeichnung: bezeichnung, getrennt: true };
          }
        }
        return e;
      })
      .sort((a, c) => a.bezeichnung.localeCompare(c.bezeichnung, 'de'));

    eintrag.gruppen = [
      { titel: 'Funktionen', elemente: funktionen },
      { titel: 'Kontakte', elemente: kontakte },
      { titel: 'Workflows', elemente: workflows },
      { titel: 'Einträge', elemente: eintraege },
    ];
  }

  umbenannteFunktionenHinweisen(elemente, bestand, s, sEinheiten);

  // Abhängigkeiten aus der Tabelle der Verweisfelder
  const sEinheitVonDoc = new Map<ID, ID>();
  for (const [id, e] of sEinheiten) for (const d of e.docs) sEinheitVonDoc.set(d.id, id);
  const zielSchluessel = (ziel: VerweisZiel, id: ID) =>
    schluessel(ZIEL_ART[ziel], ziel === 'eintrag' ? (sEinheitVonDoc.get(id) ?? id) : id);
  function verweise<T>(e: AbgleichElement, felder: Verweisfeld<T>[], objekte: T[]) {
    for (const o of objekte) {
      for (const f of felder) {
        // „leeren“: fehlt das Ziel, wird der Verweis geleert – keine Abhängigkeit
        if (f.regel === 'leeren') continue;
        for (const wert of f.werte(o)) {
          if (!wert) continue;
          const k = zielSchluessel(f.ziel, wert);
          const ziel = elemente[k];
          if (!ziel || ziel === e) continue;
          if (ziel.zustand === 'neu' || (ziel.zustand === 'geloescht' && f.regel === 'pflicht')) {
            if (!e.abhaengigkeiten.includes(k)) e.abhaengigkeiten.push(k);
          }
        }
      }
    }
  }
  for (const e of Object.values(elemente)) {
    if (e.zustand === 'nur_bestand' || e.zustand === 'gleich') continue;
    if (e.art === 'standardFunktion')
      verweise(
        e,
        VERWEISFELDER.standardFunktion,
        s.standardRollen.filter((r) => r.id === e.id),
      );
    if (e.art === 'funktion')
      verweise(
        e,
        VERWEISFELDER.funktion,
        s.roles.filter((r) => r.id === e.id),
      );
    if (e.art === 'kontakt')
      verweise(
        e,
        VERWEISFELDER.kontakt,
        s.contacts.filter((c) => c.id === e.id),
      );
    if (e.art === 'workflow')
      verweise(
        e,
        VERWEISFELDER.workflow,
        s.templates.filter((t) => t.id === e.id),
      );
    if (e.art === 'eintrag') {
      const einheit = sEinheiten.get(e.id);
      if (!einheit) continue;
      verweise(e, VERWEISFELDER.eintrag, einheit.docs);
      verweise(e, VERWEISFELDER.lauf, einheit.runs);
    }
  }

  const unterschiede = Object.values(elemente).filter((e) => e.waehlbar).length;
  return {
    abgleich: { global, projekte, elemente, unterschiede, besetzung },
    sicherung: s,
    zuordnung: z,
    bEinheiten,
    sEinheiten,
  };
}

/**
 * Schritte nennen ihre Funktion nur beim Namen. Heißt eine Funktion in der
 * Sicherung anders als im Bestand, passen die Planläufe der Sicherung mit offenen
 * Schritten dieses Namens nur zusammen mit ihr: Beide Elemente nennen einander als
 * Hinweis. Mitgenommen wird nichts – die Auswahl bleibt bei der Person am Dialog.
 */
function umbenannteFunktionenHinweisen(elemente: Record<string, AbgleichElement>, bestand: AppData, s: AppData, sEinheiten: Map<ID, Einheit>) {
  const bisher = new Map(bestand.roles.map((r) => [r.id, r]));
  const umbenannt = new Map(s.roles.filter((r) => bisher.has(r.id) && norm(bisher.get(r.id)!.name) !== norm(r.name)).map((r) => [r.id, r]));
  if (umbenannt.size === 0) return;
  /** Funktion → Bezeichnungen der Einträge, die sie unter dem Namen der Sicherung nennen. */
  const genanntVon = new Map<ID, string[]>();
  for (const [id, einheit] of sEinheiten) {
    const e = elemente[schluessel('eintrag', id)];
    if (!e?.waehlbar) continue;
    const rollen = s.roles.filter((r) => r.projectId === einheit.oben.projectId);
    const gewerkVon = new Map(einheit.docs.map((x) => [x.id, x.gewerk]));
    const genannt = new Set<ID>();
    for (const run of einheit.runs) {
      if (run.status !== 'laufend' || !istAktuellerLauf(run)) continue;
      for (const st of run.steps) {
        const rolle = istErledigt(st) ? undefined : rolleFuerSchritt(rollen, st.roleName, gewerkVon.get(run.documentId) ?? '');
        if (rolle && umbenannt.has(rolle.id)) genannt.add(rolle.id);
      }
    }
    for (const roleId of genannt) {
      const rolle = umbenannt.get(roleId)!;
      genanntVon.set(roleId, [...(genanntVon.get(roleId) ?? []), e.bezeichnung]);
      e.hinweise.push(
        `Nennt die Funktion „${funktionsName(rolle)}“, die im Bestand „${funktionsName(bisher.get(roleId)!)}“ heißt – bitte beide zusammen übernehmen, sonst stimmt die Zuständigkeit offener Schritte nicht.`,
      );
    }
  }
  for (const [roleId, namen] of genanntVon) {
    elemente[schluessel('funktion', roleId)]?.hinweise.push(
      `Heißt im Bestand „${funktionsName(bisher.get(roleId)!)}“. Den Namen der Sicherung ${namen.length === 1 ? 'nennt' : 'nennen'} ${namenListe(namen)} – bitte zusammen übernehmen, sonst stimmt die Zuständigkeit offener Schritte nicht.`,
    );
  }
}

/**
 * Vergleicht den Bestand mit einer Sicherung. `getrennt`: Einträge der
 * Sicherung (Kennung), die trotz gleicher Codierung nicht mit dem Eintrag im
 * Bestand zusammengeführt werden.
 */
export function abgleichErmitteln(bestand: AppData, sicherung: AppData, getrennt: ID[] = []): Abgleich {
  return ermitteln(bestand, sicherung, new Set(getrennt)).abgleich;
}

/** Vorbelegte Auswahl eines Abgleichs. */
export function vorbelegung(abgleich: Abgleich): string[] {
  return Object.values(abgleich.elemente)
    .filter((e) => e.waehlbar && e.vorbelegt)
    .map((e) => e.schluessel);
}

/**
 * Gewählte Elemente, vor deren Übernahme gefragt wird: Im Bestand ginge etwas
 * verloren, oder er ist neuer als die Sicherung.
 */
export function rueckfrageElemente(abgleich: Abgleich, gewaehlt: ReadonlySet<string>): AbgleichElement[] {
  return Object.values(abgleich.elemente).filter(
    (e) => e.waehlbar && gewaehlt.has(e.schluessel) && (e.verlust.length > 0 || e.bestandNeuer),
  );
}

/** Die Auswahl samt aller Abhängigkeiten (nur wählbare Elemente). */
export function mitAbhaengigkeiten(abgleich: Abgleich, gewaehlt: Iterable<string>): Set<string> {
  const ergebnis = new Set<string>();
  const offen = [...gewaehlt];
  while (offen.length) {
    const k = offen.pop()!;
    const e = abgleich.elemente[k];
    if (!e || !e.waehlbar || ergebnis.has(k)) continue;
    ergebnis.add(k);
    offen.push(...e.abhaengigkeiten);
  }
  return ergebnis;
}

/* ------------------------------------------------------------------ */
/* Übernehmen                                                          */
/* ------------------------------------------------------------------ */

interface Vermerk {
  zeitpunkt: string;
  bearbeiter: string;
  heute: ISODate;
  quelle: string;
}

const protokollEintrag = (v: Vermerk, text: string): ProtokollEintrag => ({
  zeitpunkt: v.zeitpunkt,
  bearbeiter: v.bearbeiter,
  stepId: null,
  text,
  quelle: 'import',
});

function vereinigen<T>(vorne: T[], hinten: T[], schl: (x: T) => string): T[] {
  const da = new Set(vorne.map(schl));
  return [...vorne, ...hinten.filter((x) => !da.has(schl(x)))];
}

/**
 * Lauf gleicher Kennung: Stand aus der Sicherung; Protokoll, frühere
 * Durchläufe und Erinnerungen beider Seiten vereinigt. Den Workflow beim Start
 * (`workflowStand`) behält der Lauf, wenn ihn die Sicherung nicht nennt.
 */
export function laufVereinigen(bestand: PlanRun, sicherung: PlanRun): PlanRun {
  const protokoll = vereinigen(sicherung.protokoll, bestand.protokoll, (p) => `${p.zeitpunkt}|${p.stepId ?? ''}|${p.text}`).sort(
    (a, b) => (a.zeitpunkt < b.zeitpunkt ? -1 : a.zeitpunkt > b.zeitpunkt ? 1 : 0),
  );
  const bSchritte = new Map(bestand.steps.map((s) => [s.id, s]));
  const steps = sicherung.steps.map((st) => {
    const bt = bSchritte.get(st.id);
    if (!bt) return st;
    // Frühere Durchläufe nur ergänzen, wenn sie vor dem Durchlauf der Sicherung liegen
    const historie = vereinigen(
      st.historie,
      bt.historie.filter((h) => h.durchlauf < st.durchlauf),
      (h) => `${h.durchlauf}|${h.blockDurchgang}`,
    ).sort((a, b) => a.durchlauf - b.durchlauf || a.blockDurchgang - b.blockDurchgang);
    const erinnerungen = vereinigen(st.erinnerungen, bt.erinnerungen, erinnerungSchluessel).sort((a, b) =>
      a.zeitpunkt < b.zeitpunkt ? -1 : a.zeitpunkt > b.zeitpunkt ? 1 : 0,
    );
    const letzte = juengster([st.letzteErinnerung, bt.letzteErinnerung, ...erinnerungen.map((e) => e.zeitpunkt)]);
    return { ...st, historie, erinnerungen, letzteErinnerung: letzte };
  });
  const workflowStand =
    sicherung.workflowStand ?? (bestand.templateId === sicherung.templateId ? bestand.workflowStand : undefined);
  return { ...sicherung, protokoll, steps, ...(workflowStand ? { workflowStand } : {}) };
}

/** Beendet einen Lauf des Bestands; `doc` ist sein Eintrag vor der Übernahme – dessen Eingang Soll behält er. */
function laufBeenden(r: PlanRun, doc: PlanDocument | undefined, v: Vermerk): PlanRun {
  return {
    ...r,
    ...(doc ? { eingangSollFest: eingangSollDesLaufs(r, doc) } : {}),
    status: 'abgebrochen',
    abbruchArt: 'aus_sicherung',
    abbruchGrund: `Durch den Stand der ${v.quelle} ersetzt`,
    abbruchDatum: v.heute,
    abbruchNeuerIndex: null,
    protokoll: [...r.protokoll, protokollEintrag(v, `Beendet – durch den Stand der ${v.quelle} ersetzt`)],
  };
}

/** Übernimmt eine Eintragseinheit samt ihrer Läufe aus der (abgebildeten) Sicherung. */
function einheitUebernehmen(d: AppData, b: Einheit | undefined, s: Einheit, v: Vermerk): { daten: AppData; beendet: number } {
  const sDocIds = new Set(s.docs.map((x) => x.id));
  const documents = einsetzen(d.documents, s.docs);
  const vorher = new Map(d.runs.map((r) => [r.id, r]));
  const neueLaeufe = s.runs.map((r) => {
    const alt = vorher.get(r.id);
    if (alt && laufGleich(alt, r)) return alt;
    const lauf = alt ? laufVereinigen(alt, r) : r;
    return { ...lauf, protokoll: [...lauf.protokoll, protokollEintrag(v, `Aus ${v.quelle} übernommen`)] };
  });
  let runs = einsetzen(d.runs, neueLaeufe);

  // Läufe der Einheit, die nur im Bestand stehen
  const sRunIds = new Set(s.runs.map((r) => r.id));
  const einheitDocs = new Set([...sDocIds, ...(b?.docs.map((x) => x.id) ?? [])]);
  let beendet = 0;
  runs = runs.map((r) => {
    if (sRunIds.has(r.id) || !einheitDocs.has(r.documentId) || !istAktuellerLauf(r)) return r;
    if (!sDocIds.has(r.documentId)) {
      // Eintrag nur im Bestand: der Lauf bleibt, solange er der einzige eigenständige ist
      const doc = documents.find((x) => x.id === r.documentId);
      const allein = !runs.some((x) => x.id !== r.id && x.documentId === r.documentId && istAktuellerLauf(x));
      if (doc && hatEigenenPlanlauf(doc, documents) && allein) return r;
    }
    beendet++;
    return laufBeenden(r, d.documents.find((x) => x.id === r.documentId), v);
  });
  return { daten: { ...d, documents, runs }, beendet };
}

/**
 * Pflichtenheft einer Projektkopie: Anlagen und gewählte Personen verweisen auf
 * die Kennungen der Kopie (`ids`: alt → neu), ebenso die Schlüssel im Stand der
 * letzten Ausgabe und im Stand davor (`wf:<Workflow>`, `ap:<Abschnitt>|<Person>`)
 * – sonst hielte der Änderungsindex jede für entfallen. Die Prüfsummen bleiben:
 * Schritte und Angaben der Personen sind in der Kopie dieselben. `vorher`: wer in
 * der Sicherung der eigene Kontakt war und in der Kopie eine gewöhnliche Person ist
 * – das Kapitel Planlaufmanagement nennt sie nur noch, wenn sie dort gewählt ist.
 */
function pflichtenheftMitKennungen(ph: Pflichtenheft, ids: ReadonlyMap<ID, ID>, vorher: ID | null): Pflichtenheft {
  const umhaengen = <S extends Pflichtenheft['stand'] | undefined>(stand: S): S =>
    stand
      ? (Object.fromEntries(
          Object.entries(stand).map(([k, eintrag]) => {
            const ab = k.startsWith('wf:') ? 3 : k.startsWith('ap:') ? k.lastIndexOf('|') + 1 : k.length;
            return [k.slice(0, ab) + (ids.get(k.slice(ab)) ?? k.slice(ab)), eintrag];
          }),
        ) as S)
      : stand;
  return {
    ...ph,
    abschnitte: ph.abschnitte.map((a) => ({
      ...a,
      kontaktIds: [...(vorher && a.art === 'plm' ? [vorher] : []), ...a.kontaktIds.filter((id) => id !== vorher)].map((id) => ids.get(id) ?? id),
    })),
    workflows: ph.workflows.map((w) => ({ ...w, workflowId: ids.get(w.workflowId) ?? w.workflowId })),
    ausgaben: ph.ausgaben.map((a) => (a.standVorher ? { ...a, standVorher: umhaengen(a.standVorher) } : a)),
    stand: umhaengen(ph.stand),
  };
}

/**
 * Kontakte der Sicherung, die eine Projektkopie mitnimmt. Im markierten Projekt
 * ohne den eigenen – dort führt KaPlan die angemeldete Person
 * (`eigeneKontakteSichern`). Im nicht markierten legte ihn niemand an, deshalb
 * geht er mit.
 */
const kontakteDerKopie = (sicherung: AppData, p: Project): Contact[] =>
  sicherung.contacts.filter((c) => c.projectId === p.id && !(c.eigen && p.markiert));

/** Trägt der Kontakt den Namen, der unter „Angemeldet als“ steht? */
const istAngemeldet = (c: Contact, d: AppData): boolean => {
  const name = (n: string) => norm(n).replace(/\s+/g, ' ');
  return name(`${c.vorname} ${c.nachname}`) === name(d.bearbeiter?.name || STANDARD_BEARBEITER);
};

/** Übernimmt ein Projekt der Sicherung samt Inhalt mit neuen Kennungen. */
function projektKopieren(d: AppData, sicherung: AppData, pid: ID, neueId: (prefix: string) => ID, v: Vermerk): AppData {
  const p = sicherung.projects.find((x) => x.id === pid);
  if (!p) return d;
  const ids = new Map<ID, ID>();
  const neu = (alt: ID, prefix: string) => {
    const id = neueId(prefix);
    ids.set(alt, id);
    return id;
  };
  const projektId = neueId('prj');
  const imProjekt = <T extends { projectId: ID | null }>(x: T) => x.projectId === pid;
  const roles = sicherung.roles.filter(imProjekt).map((r) => ({ ...r, id: neu(r.id, 'rol'), projectId: projektId }));
  // Eine Funktion hat genau eine Person – ist sie in der Sicherung doppelt besetzt, bleibt die dort zuständige
  // Der eigene Kontakt der Sicherung bleibt es nur, wenn hier dieselbe Person angemeldet ist
  const contacts = einfachBesetzt(kontakteDerKopie(sicherung, p))
    .map((c) => ({ ...c, id: neu(c.id, 'con'), projectId: projektId, eigen: c.eigen && istAngemeldet(c, d) }))
    .map((c) => ({ ...c, zuordnungen: c.zuordnungen.map((z) => ({ ...z, roleId: ids.get(z.roleId) ?? z.roleId })) }));
  const templates = sicherung.templates.filter(imProjekt).map((t) => ({ ...t, id: neu(t.id, 'tpl'), projectId: projektId }));
  const docs = sicherung.documents.filter(imProjekt);
  for (const x of docs) neu(x.id, 'doc');
  const documents = docs.map((x) => ({
    ...x,
    id: ids.get(x.id)!,
    projectId: projektId,
    parentId: x.parentId ? (ids.get(x.parentId) ?? null) : null,
    paketId: x.paketId ? (ids.get(x.paketId) ?? null) : null,
  }));
  // Der eigene Kontakt eines markierten Projekts und unbekannte: ohne Verweis (der Name bleibt in Historie und Erinnerungen)
  const kontakt = (id: ID | null) => (id === null ? null : (ids.get(id) ?? null));
  const runs = sicherung.runs.filter(imProjekt).map((r) => ({
    ...r,
    id: neueId('run'),
    projectId: projektId,
    documentId: ids.get(r.documentId) ?? r.documentId,
    templateId: r.templateId ? (ids.get(r.templateId) ?? r.templateId) : null,
    steps: r.steps.map((s) => ({
      ...s,
      contactId: kontakt(s.contactId),
      historie: s.historie.map((h) => ({ ...h, contactId: kontakt(h.contactId) })),
      erinnerungen: s.erinnerungen.map((e) => ({ ...e, contactId: kontakt(e.contactId) })),
    })),
    protokoll: [...r.protokoll, protokollEintrag(v, `Aus ${v.quelle} übernommen (als Kopie des Projekts)`)],
  }));
  const daten: AppData = {
    ...d,
    projects: [...d.projects, { ...p, id: projektId }],
    roles: [...d.roles, ...roles],
    contacts: [...d.contacts, ...contacts],
    templates: [...d.templates, ...templates],
    documents: [...d.documents, ...documents],
    runs: [...d.runs, ...runs],
  };
  // Den eigenen Kontakt bekäme ein markiertes Projekt ohnehin mit der Übernahme – hier schon, damit das
  // Pflichtenheft ihn unter seiner neuen Kennung kennt
  const kopie = eigeneKontakteSichern(daten, neueId);
  if (!p.pflichtenheft) return kopie;
  const eigenerAlt = sicherung.contacts.find((c) => imProjekt(c) && c.eigen);
  const eigenerNeu = kopie.contacts.find((c) => c.projectId === projektId && c.eigen);
  if (eigenerAlt && eigenerNeu) ids.set(eigenerAlt.id, eigenerNeu.id);
  const vorher = eigenerAlt && !p.markiert && !eigenerNeu ? eigenerAlt.id : null;
  const pflichtenheft = pflichtenheftMitKennungen(pflichtenheftAufbereiten(p.pflichtenheft), ids, vorher);
  return { ...kopie, projects: kopie.projects.map((x) => (x.id === projektId ? { ...x, pflichtenheft } : x)) };
}

/**
 * Wer welches Gewerk nennt: Funktionen, Zuordnungen und Einträge eines Bestands,
 * als „Kennung|Gewerk“ → Gewerk. An der Kennung ist zu erkennen, was ein
 * Abgleich neu hereinbringt.
 */
function gewerkNennungen(d: Pick<AppData, 'roles' | 'standardRollen' | 'contacts' | 'documents'>): Map<string, string> {
  const nennungen = new Map<string, string>();
  const merken = (id: ID, g: string | null | undefined) => {
    if (g && g.trim() !== '') nennungen.set(`${id}|${g}`, g);
  };
  for (const r of d.roles) merken(r.id, r.gewerk);
  for (const r of d.standardRollen) merken(r.id, r.gewerk);
  for (const c of d.contacts) for (const z of c.zuordnungen) merken(c.id, z.gewerk);
  for (const x of d.documents) merken(x.id, x.gewerk);
  return nennungen;
}

/**
 * Verweise ohne Ziel leeren (Regel „leeren“/„mitnehmen“) und fehlende Gewerke
 * ergänzen – nur solche, die mit dem Abgleich hereinkommen. Ein Gewerk, das der
 * Bestand `vorher` schon ohne Listeneintrag führte, wurde dort gelöscht (seine
 * Einträge tragen es weiter als Angabe) und kommt nicht von selbst zurück –
 * wohl aber, wenn etwas Hereingekommenes es nennt: Ein als Kopie übernommenes
 * Projekt bringt Funktionen und Einträge mit diesem Gewerk mit, und eine
 * Funktion mit einem Gewerk außerhalb der Liste lässt sich nicht pflegen.
 */
function verweiseBereinigen(d: AppData, beruehrteLaeufe: ReadonlySet<ID>, vorher: AppData): AppData {
  const vorlagen = new Set(d.emailVorlagen.map((x) => x.id));
  const workflows = new Set(d.templates.map((x) => x.id));
  const docs = new Set(d.documents.map((x) => x.id));
  const kontakte = new Set(d.contacts.map((x) => x.id));
  const rollen = new Set(d.roles.map((x) => x.id));
  // E-Mail-Regeln ohne ihre Vorlage: fortan mit der zur Lage passenden Vorlage
  const ohneZiel = (regeln: MailRegel[]) => regeln.some((r) => r.vorlageId && !vorlagen.has(r.vorlageId));
  const regelnLeeren = (regeln: MailRegel[]) =>
    ohneZiel(regeln) ? regeln.map((r) => (r.vorlageId && !vorlagen.has(r.vorlageId) ? { ...r, vorlageId: null } : r)) : regeln;
  const mail = <T extends { mails: MailRegel[]; antworten: Antwort[] }>(s: T): T =>
    ohneZiel(regelnVon(s).map((o) => o.regel))
      ? { ...s, mails: regelnLeeren(s.mails), antworten: s.antworten.map((a) => (ohneZiel(a.mails) ? { ...a, mails: regelnLeeren(a.mails) } : a)) }
      : s;

  const templates = d.templates.map((t) => {
    const steps = t.steps.map(mail);
    return steps.some((s, i) => s !== t.steps[i]) ? { ...t, steps } : t;
  });
  const runs = d.runs.map((r) => {
    if (!beruehrteLaeufe.has(r.id)) return r;
    const offen = (s: PlanRun['steps'][number]) => s.status === 'offen' || s.status === 'laufend';
    const steps = r.steps.map((s) => {
      let x = mail(s);
      // Offene Schritte ohne Ziel: die Zuständigkeit zieht der Store aus der Besetzung nach
      if (x.contactId && !kontakte.has(x.contactId) && offen(x)) x = { ...x, contactId: null, contactManuell: false };
      return x;
    });
    const templateId = r.templateId && !workflows.has(r.templateId) ? null : r.templateId;
    return steps.some((s, i) => s !== r.steps[i]) || templateId !== r.templateId ? { ...r, steps, templateId } : r;
  });
  const documents = d.documents.map((x) => (x.paketId && !docs.has(x.paketId) ? { ...x, paketId: null } : x));
  const contacts = d.contacts.map((c) =>
    c.zuordnungen.some((z) => !rollen.has(z.roleId))
      ? { ...c, zuordnungen: c.zuordnungen.filter((z) => rollen.has(z.roleId)) }
      : c,
  );
  const frueher = gewerkNennungen(vorher);
  const schonOhne = new Set([...frueher.values()].filter((g) => !vorher.gewerke.includes(g)));
  const jetzt = gewerkNennungen({ roles: d.roles, standardRollen: d.standardRollen, contacts, documents });
  // Hereingekommen ist, was vorher niemand mit dieser Kennung nannte (neue Kennung oder neu gesetztes Gewerk)
  const hereingekommen = new Set([...jetzt].filter(([nennung]) => !frueher.has(nennung)).map(([, g]) => g));
  const fehlend = [...new Set(jetzt.values())].filter(
    (g) => !d.gewerke.includes(g) && (!schonOhne.has(g) || hereingekommen.has(g)),
  );
  return {
    ...d,
    templates,
    runs,
    documents,
    contacts,
    gewerke: fehlend.length ? [...d.gewerke, ...fehlend] : d.gewerke,
  };
}

/**
 * Verstöße gegen die Konsistenz: fehlende Verweise und mehr als ein nicht
 * abgebrochener Lauf je Eintrag mit eigenem Planlauf bzw. ein laufender Lauf
 * an einem mitlaufenden Plan.
 */
export function konsistenzVerstoesse(d: AppData): string[] {
  const fehler: string[] = [];
  const projekte = new Set(d.projects.map((p) => p.id));
  const docs = new Map(d.documents.map((x) => [x.id, x]));
  const rollen = new Set(d.roles.map((r) => r.id));
  for (const r of d.roles) if (!projekte.has(r.projectId)) fehler.push(`Funktion „${funktionsName(r)}“: Projekt fehlt`);
  for (const c of d.contacts) {
    if (!projekte.has(c.projectId)) fehler.push(`Kontakt „${kontaktName(c)}“: Projekt fehlt`);
    if (c.zuordnungen.some((z) => !rollen.has(z.roleId))) fehler.push(`Kontakt „${kontaktName(c)}“: Funktion fehlt`);
  }
  for (const t of d.templates) if (t.projectId && !projekte.has(t.projectId)) fehler.push(`Workflow „${t.name}“: Projekt fehlt`);
  for (const x of d.documents) {
    if (!projekte.has(x.projectId)) fehler.push(`${eintragName(x)}: Projekt fehlt`);
    if (x.parentId && docs.get(x.parentId)?.kind !== 'verzeichnis') fehler.push(`${eintragName(x)}: Planverzeichnis fehlt`);
    if (x.paketId && docs.get(x.paketId)?.kind !== 'paket') fehler.push(`${eintragName(x)}: Planpaket fehlt`);
  }
  const laeufeJeEintrag = new Map<ID, PlanRun[]>();
  for (const r of d.runs) {
    if (!projekte.has(r.projectId)) fehler.push(`${laufName(r)}: Projekt fehlt`);
    if (!docs.has(r.documentId)) fehler.push(`${laufName(r)}: Eintrag fehlt`);
    if (istAktuellerLauf(r)) laeufeJeEintrag.set(r.documentId, [...(laeufeJeEintrag.get(r.documentId) ?? []), r]);
  }
  for (const [id, laeufe] of laeufeJeEintrag) {
    const x = docs.get(id);
    if (!x) continue;
    if (hatEigenenPlanlauf(x, d.documents)) {
      if (laeufe.length > 1) fehler.push(`${eintragName(x)}: mehr als ein aktueller Planlauf`);
    } else if (laeufe.some((r) => r.status === 'laufend')) {
      fehler.push(`${eintragName(x)}: laufender Planlauf, obwohl der Eintrag keinen eigenen Planlauf hat`);
    }
  }
  return fehler;
}

/* ------------------------------------------------------------------ */
/* Besetzung: eine Funktion hat genau eine Person                      */
/* ------------------------------------------------------------------ */

const hatFunktion = (c: Contact, roleId: ID) => c.zuordnungen.some((z) => z.roleId === roleId);

/** Kontakte je Funktion, in der Reihenfolge der Liste – die erste gilt als zuständig (`kontaktFuerRolleUndGewerk`). */
function besetzungen(kontakte: Contact[]): Map<ID, Contact[]> {
  const je = new Map<ID, Contact[]>();
  for (const c of kontakte) {
    for (const roleId of new Set(c.zuordnungen.map((z) => z.roleId))) je.set(roleId, [...(je.get(roleId) ?? []), c]);
  }
  return je;
}

/** Doppelt besetzte Funktionen eines Bestands: Kennung der Funktion → Meldung. */
function doppelteBesetzungen(d: AppData): Map<ID, string> {
  const rollen = new Map(d.roles.map((r) => [r.id, r]));
  return new Map(
    [...besetzungen(d.contacts)]
      .filter(([, personen]) => personen.length > 1)
      .map(([roleId, personen]) => {
        const rolle = rollen.get(roleId);
        return [roleId, `Funktion „${rolle ? funktionsName(rolle) : 'unbekannt'}“: mehr als eine Person (${personen.map(kontaktName).join(', ')})`];
      }),
  );
}

/** Kontakte, bei denen jede Funktion nur noch die erste ihrer Personen hat. */
function einfachBesetzt(kontakte: Contact[]): Contact[] {
  const vergeben = new Set<ID>();
  return kontakte.map((c) => {
    const zuordnungen = c.zuordnungen.filter((z) => !vergeben.has(z.roleId));
    for (const z of zuordnungen) vergeben.add(z.roleId);
    return zuordnungen.length === c.zuordnungen.length ? c : { ...c, zuordnungen };
  });
}

/** Was „Als Kopie übernehmen“ an doppelt besetzten Funktionen der Sicherung klärt (`einfachBesetzt`). */
function kopieHinweise(sicherung: AppData, p: Project): string[] {
  const rollen = new Map(sicherung.roles.map((r) => [r.id, r]));
  return [...besetzungen(kontakteDerKopie(sicherung, p))]
    .filter(([roleId, personen]) => personen.length > 1 && rollen.has(roleId))
    .map(
      ([roleId, [erste, ...weitere]]) =>
        `„${funktionsName(rollen.get(roleId)!)}“ hat in der Sicherung mehrere Personen – in der Kopie bleibt sie bei ${kontaktName(erste)}, nicht bei ${weitere.map(kontaktName).join(', ')}.`,
    );
}

/** Wer im Bestand und in der (abgebildeten) Sicherung welche Funktion hat. */
interface Besetzungen {
  /** Funktion → Personen. */
  bestand: Map<ID, Contact[]>;
  sicherung: Map<ID, Contact[]>;
  /** Kennung → Kontakt. */
  vorher: Map<ID, Contact>;
  neu: Map<ID, Contact>;
  /** Platz in der Liste der Sicherung – die erste Person gilt dort als zuständig. */
  rang: Map<ID, number>;
  /** Funktion → Bezeichnung mit Gewerk. */
  namen: Map<ID, string>;
}

const besetzungenVon = (bestand: AppData, sicherung: AppData): Besetzungen => ({
  bestand: besetzungen(bestand.contacts),
  sicherung: besetzungen(sicherung.contacts),
  vorher: new Map(bestand.contacts.map((c) => [c.id, c])),
  neu: new Map(sicherung.contacts.map((c) => [c.id, c])),
  rang: new Map(sicherung.contacts.map((c, i) => [c.id, i])),
  namen: new Map([...sicherung.roles, ...bestand.roles].map((r) => [r.id, funktionsName(r)])),
});

/**
 * Wer eine Funktion behält, die nach dem Einsetzen der Kontakte `personen`
 * hätten. Hat sie erst dadurch mehr als eine, bleibt sie bei genau einer – beim
 * eigenen Kontakt des Bestands, sonst bei der ausdrücklich gewählten Person (die
 * bisherige verliert sie wie bei `funktionBesetzen`), sonst bei der bisherigen.
 * Eine Doppelbesetzung, die der Bestand schon hatte, bleibt stehen – wer gilt,
 * weiß nur die Nutzerin oder der Nutzer.
 */
function werBehaelt(roleId: ID, personen: Contact[], { vorher, rang }: Besetzungen, direkt: ReadonlySet<string>): Contact[] {
  if (personen.length < 2) return personen;
  const alt = (c: Contact) => vorher.has(c.id) && hatFunktion(vorher.get(c.id)!, roleId);
  // Neu mit dieser Funktion – in der Reihenfolge der Sicherung
  const neu = personen.filter((c) => !alt(c)).sort((x, y) => (rang.get(x.id) ?? 0) - (rang.get(y.id) ?? 0));
  if (neu.length === 0) return personen;
  const bleibt = personen.find((c) => c.eigen) ?? neu.find((c) => direkt.has(schluessel('kontakt', c.id)));
  if (bleibt) return [bleibt];
  return personen.some(alt) ? personen.filter(alt) : [neu[0]];
}

/** Was aus den Funktionen wird, die eine Person der Sicherung dort hat und im Bestand noch nicht. */
export interface BesetzungsFolge {
  /** Geht von einer anderen Person auf sie über. */
  uebernimmt: { funktion: string; von: string }[];
  /** Kommt an einer vorhandenen Person hinzu – im Bestand hat sie niemand. */
  kommtHinzu: string[];
  /** Bekommt sie nicht: Danach hat die Funktion `bei`. */
  ohne: { funktion: string; bei: string }[];
}

/**
 * Was die Übernahme der Auswahl aus den Funktionen einer Person macht –
 * `kommt`: alle Elemente, die übernommen werden, `direkt`: davon die
 * ausdrücklich gewählten. Dieselbe Regel wie bei der Übernahme (`werBehaelt`).
 */
export function besetzungNachAuswahl(
  b: Besetzungen,
  e: Pick<AbgleichElement, 'art' | 'id'>,
  kommt: ReadonlySet<string>,
  direkt: ReadonlySet<string>,
): BesetzungsFolge {
  const folge: BesetzungsFolge = { uebernimmt: [], kommtHinzu: [], ohne: [] };
  const person = e.art === 'kontakt' ? b.neu.get(e.id) : undefined;
  if (!person) return folge;
  const alt = b.vorher.get(person.id);
  const dabei = (c: Contact) => kommt.has(schluessel('kontakt', c.id)) && b.neu.has(c.id);
  const namen = (l: Contact[]) => l.map(kontaktName).join(', ');
  for (const roleId of new Set(person.zuordnungen.map((z) => z.roleId))) {
    if (alt && hatFunktion(alt, roleId)) continue;
    const bisher = b.bestand.get(roleId) ?? [];
    // Wer kommt, kommt mit den Funktionen der Sicherung
    const danach = [...bisher.filter((c) => !dabei(c)), ...(b.sicherung.get(roleId) ?? []).filter(dabei)];
    const behalten = werBehaelt(roleId, danach, b, direkt);
    const funktion = b.namen.get(roleId) ?? 'unbekannte Funktion';
    if (!behalten.some((c) => c.id === person.id)) folge.ohne.push({ funktion, bei: namen(behalten) });
    else {
      const von = bisher.filter((c) => !behalten.some((x) => x.id === c.id));
      if (von.length) folge.uebernimmt.push({ funktion, von: namen(von) });
      else if (alt) folge.kommtHinzu.push(funktion);
    }
  }
  return folge;
}

/**
 * Nach dem Einsetzen der Kontakte: Jede Funktion bleibt bei denen, die sie nach
 * `werBehaelt` behalten. Wer nur als Abhängigkeit mitkommt, kommt also ohne eine
 * schon besetzte Funktion. Die Schritte der Planläufe folgen wie nach jeder
 * Änderung (`zustaendigkeitenNachziehen`).
 */
function besetzungKlaeren(d: AppData, b: Besetzungen, gewaehlt: string[], direkt: ReadonlySet<string>, zeitpunkt: string): AppData {
  const gekommen = new Set(gewaehlt);
  if (![...gekommen].some((k) => k.startsWith('kontakt:'))) return d;
  /** Kontakt → Funktionen, die er nicht behält. */
  const verliert = new Map<ID, Set<ID>>();
  for (const [roleId, personen] of besetzungen(d.contacts)) {
    const behalten = werBehaelt(roleId, personen, b, direkt);
    for (const c of personen) {
      if (!behalten.includes(c)) verliert.set(c.id, (verliert.get(c.id) ?? new Set()).add(roleId));
    }
  }
  if (verliert.size === 0) return d;
  return {
    ...d,
    contacts: d.contacts.map((c) => {
      const ohneFunktionen = verliert.get(c.id);
      if (!ohneFunktionen) return c;
      const neu = { ...c, zuordnungen: c.zuordnungen.filter((z) => !ohneFunktionen.has(z.roleId)) };
      // Wer im Bestand abgelöst wurde, ist jetzt geändert; Übernommenes behält den Zeitpunkt der Sicherung
      return gekommen.has(schluessel('kontakt', c.id)) ? neu : { ...neu, geaendertAm: zeitpunkt };
    }),
  };
}

/**
 * Der Workflow beim Start (`workflowStand`) nennt Funktionen wie die Seite, von der er stammt, der
 * geltende Workflow wie die seine. Wurde dazwischen eine Funktion umbenannt – dieselbe Kennung, anderer
 * Name, den alten trägt keine mehr –, gelten die Namen des Workflows; sonst hielte der Lauf ihn für
 * geändert. `ausSicherung` sind die Workflows, die von dort kommen.
 */
function standAnWorkflowAngleichen(d: AppData, bestand: AppData, s: AppData, ausSicherung: ReadonlySet<ID>): AppData {
  const eigene = new Map(bestand.runs.map((r) => [r.id, r.workflowStand]));
  const namen = (von: AppData, nach: AppData) => (t: ProcessTemplate) => {
    const funktionen = (x: AppData): { id: ID; name: string }[] =>
      t.projectId === null ? x.standardRollen : x.roles.filter((r) => r.projectId === t.projectId);
    const [alte, neue] = [funktionen(von), funktionen(nach)];
    const jetzt = new Map(neue.map((r) => [r.id, r.name]));
    const nochSo = new Set(neue.map((r) => norm(r.name)));
    const umbenannt = new Map<string, string>();
    for (const r of alte) if (jetzt.has(r.id) && !nochSo.has(norm(r.name))) umbenannt.set(norm(r.name), jetzt.get(r.id)!);
    return umbenannt.size > 0 ? (name: string) => umbenannt.get(norm(name)) ?? name : null;
  };
  const nachBestand = namen(s, bestand);
  const nachSicherung = namen(bestand, s);
  const vonHier = (r: PlanRun) => r.workflowStand === eigene.get(r.id);
  const teil = (liste: PlanRun[], hier: boolean) =>
    new Map(
      standUmbenennen(
        liste.filter((r) => r.workflowStand && vonHier(r) === hier),
        d.templates.filter((t) => ausSicherung.has(t.id) === hier),
        hier ? nachSicherung : nachBestand,
      ).map((r) => [r.id, r]),
    );
  const neu = new Map([...teil(d.runs, true), ...teil(d.runs, false)]);
  return { ...d, runs: d.runs.map((r) => neu.get(r.id) ?? r) };
}

/**
 * Übernimmt die gewählten Elemente der Sicherung in den Bestand. Liefert bei
 * einem Verstoß gegen die Konsistenz (nur neue Verstöße zählen) nichts
 * Übernommenes, sondern die Meldungen.
 */
export function abgleichAnwenden(
  bestand: AppData,
  sicherungRoh: AppData,
  auswahl: AbgleichAuswahl,
  neueId: (prefix: string) => ID,
): AbgleichErgebnis {
  const kopien = new Set(auswahl.kopien ?? []);
  const { abgleich, sicherung: s, bEinheiten, sEinheiten } = ermitteln(bestand, sicherungRoh, new Set(auswahl.getrennt ?? []));
  const v: Vermerk = {
    zeitpunkt: auswahl.zeitpunkt,
    bearbeiter: auswahl.bearbeiter,
    heute: auswahl.heute,
    quelle: auswahl.quelle,
  };
  const ausKopie = (k: string) => {
    const e = abgleich.elemente[k];
    return !!e && e.projectId !== null && kopien.has(e.projectId);
  };
  const direkt = new Set(auswahl.elemente.filter((k) => abgleich.elemente[k]?.waehlbar && !ausKopie(k)));
  const gewaehlt = [...mitAbhaengigkeiten(abgleich, direkt)].filter((k) => !ausKopie(k));

  let d: AppData = { ...bestand, geloescht: bestand.geloescht ?? [] };
  const finde = <T extends { id: ID }>(liste: T[], id: ID) => liste.filter((x) => x.id === id);
  let beendet = 0;
  const beruehrteLaeufe = new Set<ID>();
  for (const k of gewaehlt) {
    const e = abgleich.elemente[k];
    switch (e.art) {
      case 'gewerk':
        if (!d.gewerke.includes(e.id)) d = { ...d, gewerke: [...d.gewerke, e.id] };
        break;
      case 'standardFunktion':
        d = { ...d, standardRollen: einsetzen(d.standardRollen, finde(s.standardRollen, e.id)) };
        break;
      case 'emailVorlage':
        d = { ...d, emailVorlagen: einsetzen(d.emailVorlagen, finde(s.emailVorlagen, e.id)) };
        break;
      case 'workflow':
        d = { ...d, templates: einsetzen(d.templates, finde(s.templates, e.id)) };
        break;
      case 'projekt': {
        // Die Markierung („meine Projekte“) bleibt eine Sache dieses Browsers; ein Pflichtenheft,
        // das der Sicherung fehlt, bleibt samt seinen Ausgaben
        const alt = bestand.projects.find((p) => p.id === e.id);
        const neu = finde(s.projects, e.id).map((p) =>
          alt ? { ...p, markiert: alt.markiert, ...(alt.pflichtenheft && !p.pflichtenheft ? { pflichtenheft: alt.pflichtenheft } : {}) } : p,
        );
        d = { ...d, projects: einsetzen(d.projects, neu) };
        break;
      }
      case 'funktion':
        d = { ...d, roles: einsetzen(d.roles, finde(s.roles, e.id)) };
        break;
      case 'kontakt':
        d = { ...d, contacts: einsetzen(d.contacts, finde(s.contacts, e.id)) };
        break;
      case 'eintrag': {
        const se = sEinheiten.get(e.id);
        if (!se) break;
        const r = einheitUebernehmen(d, bEinheiten.get(e.id), se, v);
        d = r.daten;
        beendet += r.beendet;
        for (const run of se.runs) beruehrteLaeufe.add(run.id);
        break;
      }
    }
  }
  d = besetzungKlaeren(d, abgleich.besetzung, gewaehlt, direkt, v.zeitpunkt);
  for (const pid of kopien) {
    const vorher = new Set(d.runs.map((r) => r.id));
    d = projektKopieren(d, sicherungRoh, pid, neueId, v);
    for (const r of d.runs) if (!vorher.has(r.id)) beruehrteLaeufe.add(r.id);
  }
  d = verweiseBereinigen(d, beruehrteLaeufe, bestand);
  const workflowsVorher = new Set(bestand.templates.map((t) => t.id));
  const workflowsUebernommen = new Set(gewaehlt.map((k) => abgleich.elemente[k]).filter((e) => e.art === 'workflow').map((e) => e.id));
  d = standAnWorkflowAngleichen(
    d,
    bestand,
    s,
    new Set(d.templates.map((t) => t.id).filter((id) => workflowsUebernommen.has(id) || !workflowsVorher.has(id))),
  );

  // Wieder vorhandene Elemente verlieren ihren Löschvermerk
  const vorhanden = new Set<string>([
    ...d.projects.map((x) => `projekt:${x.id}`),
    ...d.documents.map((x) => `eintrag:${x.id}`),
    ...d.runs.map((x) => `lauf:${x.id}`),
    ...d.contacts.map((x) => `kontakt:${x.id}`),
    ...d.roles.map((x) => `funktion:${x.id}`),
    ...d.standardRollen.map((x) => `funktion:${x.id}`),
    ...d.templates.map((x) => `workflow:${x.id}`),
    ...d.gewerke.map((x) => `gewerk:${x}`),
    ...d.emailVorlagen.map((x) => `emailVorlage:${x.id}`),
  ]);
  if (d.geloescht.some((x) => vorhanden.has(`${x.art}:${x.id}`))) {
    d = { ...d, geloescht: d.geloescht.filter((x) => !vorhanden.has(`${x.art}:${x.id}`)) };
  }

  // Konsistenz: nur Verstöße, die der Abgleich neu hervorbringt
  const vorher = new Set(konsistenzVerstoesse(bestand));
  const schonDoppelt = doppelteBesetzungen(bestand);
  const fehler = [
    ...new Set([
      ...konsistenzVerstoesse(d).filter((f) => !vorher.has(f)),
      ...[...doppelteBesetzungen(d)].filter(([rolle]) => !schonDoppelt.has(rolle)).map(([, text]) => text),
    ]),
  ];
  if (fehler.length) return { ok: false, fehler };
  return {
    ok: true,
    daten: d,
    uebernommen: gewaehlt.filter((k) => direkt.has(k)).length,
    mitgenommen: gewaehlt.filter((k) => !direkt.has(k)).length,
    kopien: [...kopien].filter((pid) => sicherungRoh.projects.some((p) => p.id === pid)).length,
    beendet,
  };
}
