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
 * Verweise zeigen auf den eigenen Kontakt im Bestand; Einträge gleicher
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
 * Was dabei verloren ginge (`AbgleichElement.verlust`: Erledigtes, Nachweise,
 * höhere Durchläufe, freie Tage, Ausgaben des Pflichtenhefts, gefüllte Felder …)
 * und ob der Bestand neuer ist (`bestandNeuer`), steht an jedem Element; vor der
 * Übernahme fragt der Dialog danach (`rueckfrageElemente`). Schritte beider
 * Seiten werden nicht gemischt – das ergäbe Verläufe, die es nie gab.
 *
 * Eine Funktion hat genau eine Person: Nimmt eine Person der Sicherung jemandem
 * im Bestand die Funktion (`uebernimmt`), ist sie nicht vorgewählt; gewählt löst
 * sie die bisherige ab, nur mitgenommen kommt sie ohne die Funktion
 * (`besetzungKlaeren`).
 *
 * Beide Funktionen sind rein; der Store übernimmt das Ergebnis über
 * `datenAbgleichen` (ohne Vergleichsprotokoll).
 */
import { formatDate } from '../../../shared/dates';
import { istErledigt } from './ablauf';
import { kontaktName } from './engine';
import { eintragBeginn, freieTageGliedern } from './feiertage';
import { regelnVon } from './mailRegeln';
import { vonAusserhalb } from './protokoll';
import {
  DOCUMENT_KIND_LABEL,
  NACHWEIS_LABEL,
  SEITE_LABEL,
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
  /** Abweichungen der Sicherung gegenüber dem Bestand (Feldnamen bzw. kurze Sätze). */
  unterschiede: string[];
  /** Was im Bestand bei einer Übernahme verloren ginge (kurze Sätze); leer = nichts. */
  verlust: string[];
  /** Der Bestand ist neuer als die Sicherung – die Übernahme nähme spätere Änderungen zurück. */
  bestandNeuer: boolean;
  /** Nur Kontakte: Funktionen, die im Bestand eine andere Person hat – ausdrücklich gewählt gehen sie über. */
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

/** „„A“, „B“ und 3 weitere“. */
function namenListe(namen: string[], hoechstens = 4): string {
  const gezeigt = namen.length > hoechstens + 1 ? namen.slice(0, hoechstens) : namen;
  const rest = namen.length - gezeigt.length;
  return `${gezeigt.map((n) => `„${n}“`).join(', ')}${rest ? ` und ${rest} weitere` : ''}`;
}

/** Ein Feldwert in einer Zeile: Datum TT.MM.JJJJ, Umbrüche als Komma, Langes gekürzt, leer als „–“. */
function wertText(wert: unknown): string {
  if (wert === null || wert === undefined || wert === '') return '–';
  const text = String(wert).trim().replace(/\s*\n\s*/g, ', ');
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return formatDate(text);
  return text.length > 80 ? `${text.slice(0, 79).trimEnd()}…` : text;
}

const gefuellt = (w: unknown): boolean => w !== null && w !== undefined && (typeof w !== 'string' || w.trim() !== '');

/** Felder, die im Bestand gefüllt und in der Sicherung leer sind: „Telefon entfällt: 0711 …“. */
function entfallendeFelder<T extends object>(
  bestand: T,
  sicherung: T,
  felder: (keyof T & string)[],
  namen: Record<string, string> = FELDNAMEN,
): string[] {
  return felder
    .filter((f) => gefuellt(bestand[f]) && !gefuellt(sicherung[f]))
    .map((f) => `${namen[f] ?? f} entfällt: ${wertText(bestand[f])}`);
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
const projektUnterschiede = (b: Project, s: Project): string[] =>
  feldUnterschiede(s.pflichtenheft ? formProjekt(b) : ohne(formProjekt(b), 'pflichtenheft'), formProjekt(s));
const formFunktion = (r: Role | StandardRolle) => ohne(r, 'id', 'geaendertAm');
const formKontakt = (c: Contact) => ({
  ...ohne(c, 'geaendertAm'),
  zuordnungen: c.zuordnungen.map(stabil).sort(),
});
/** Abweichende Felder eines Kontakts mit ihren Werten: „Telefon: 0711 1 → 0711 2“. */
function kontaktUnterschiede(b: Contact, s: Contact, funktion: (id: ID) => string): string[] {
  const felderB: Record<string, unknown> = formKontakt(b);
  const felderS: Record<string, unknown> = formKontakt(s);
  const wert = (c: Contact, feld: string) =>
    feld === 'zuordnungen'
      ? c.zuordnungen.map((z) => funktion(z.roleId)).sort((x, y) => x.localeCompare(y, 'de')).join(', ') || '–'
      : wertText((c as unknown as Record<string, unknown>)[feld]);
  return [...new Set([...Object.keys(felderB), ...Object.keys(felderS)])]
    .filter((feld) => stabil(felderB[feld]) !== stabil(felderS[feld]))
    .map((feld) => {
      const name = FELDNAMEN[feld] ?? feld;
      const [alt, neu] = [wert(b, feld), wert(s, feld)];
      return alt === neu ? name : `${name}: ${alt} → ${neu}`;
    });
}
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
 */
const formLauf = (r: PlanRun) => ({
  // Festgehaltene freie Tage (freieTageFest) entstehen beim Laden – eine Sicherung vor Fassung 24 hält ihre eigenen fest
  ...ohne(r, 'protokoll', 'basis', 'kalendertageVorFassung20', 'freieTageFest'),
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

/** Welche Schritte eines Laufs in der Sicherung wie anders stehen – mit ihren Namen, gleichartige zusammengefasst. */
function schritteUnterschiede(b: PlanRun, s: PlanRun): string[] {
  const formen = (r: PlanRun) => new Map(formLauf(r).steps.map((f, i) => [r.steps[i].id, { step: r.steps[i], form: f as Record<string, unknown> }]));
  const [bSchritte, sSchritte] = [formen(b), formen(s)];
  const gruppen = new Map<string, string[]>();
  const merke = (gruppe: string, name: string) => gruppen.set(gruppe, [...(gruppen.get(gruppe) ?? []), name]);
  const einzeln: string[] = [];
  for (const { step, form } of sSchritte.values()) {
    const alt = bSchritte.get(step.id);
    if (!alt) {
      merke('Schritt nur in der Sicherung', step.name);
      continue;
    }
    if (step.durchlauf !== alt.step.durchlauf) {
      merke(`in der Sicherung ${step.durchlauf > alt.step.durchlauf ? 'weiterer' : 'früherer'} Durchlauf`, step.name);
    } else if (istErledigt(step) !== istErledigt(alt.step)) {
      merke(`in der Sicherung ${istErledigt(step) ? 'erledigt' : 'offen'}`, step.name);
    } else {
      // Dass ein offener Schritt ansteht (Status, fester Eingang), folgt aus den erledigten davor
      const steht = !istErledigt(step) && step.status !== alt.step.status;
      const felder = feldUnterschiede(alt.form, form, SCHRITT_FELDNAMEN).filter(
        (f) => !steht || (f !== FELDNAMEN.status && f !== SCHRITT_FELDNAMEN.eingangIst),
      );
      if (felder.length) einzeln.push(`„${step.name}“ (${felder.join(', ')})`);
    }
  }
  for (const { step } of bSchritte.values()) if (!sSchritte.has(step.id)) merke('Schritt nur im Bestand', step.name);
  const texte = [...gruppen].map(([gruppe, namen]) => `${gruppe}: ${namenListe(namen)}`);
  if (einzeln.length) {
    const rest = einzeln.length - 4;
    texte.push(`anders: ${einzeln.slice(0, 4).join(', ')}${rest > 0 ? ` und ${anzahl(rest, 'weiterer Schritt', 'weitere Schritte')}` : ''}`);
  }
  return texte.length ? texte : ['Reihenfolge bzw. Stand der Schritte'];
}

/** Was die Sicherung an einem Lauf gegenüber dem Bestand ändern würde. */
function laufUnterschiede(b: PlanRun, s: PlanRun): string[] {
  const u = feldUnterschiede(formLauf(b), formLauf(s)).flatMap((f) => (f === FELDNAMEN.steps ? schritteUnterschiede(b, s) : [f]));
  const bSchritte = new Map(b.steps.map((x) => [x.id, x]));
  let historie = false;
  let erinnerungen = false;
  for (const st of s.steps) {
    const bt = bSchritte.get(st.id);
    const bh = new Set((bt?.historie ?? []).map(historieSchluessel));
    if (st.historie.some((h) => !bh.has(historieSchluessel(h)))) historie = true;
    const be = new Set((bt?.erinnerungen ?? []).map(erinnerungSchluessel));
    if (st.erinnerungen.some((e) => !be.has(erinnerungSchluessel(e)))) erinnerungen = true;
  }
  if (historie) u.push('frühere Durchläufe');
  if (erinnerungen) u.push('Erinnerungen');
  return u;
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

/** Läufe des Bestands, die bei Übernahme der Einheit als „durch Sicherung ersetzt“ enden (nennt `einheitVerlust`). */
function endendeLaeufe(b: Einheit, s: Einheit): PlanRun[] {
  const sDocs = new Set(s.docs.map((d) => d.id));
  const sRuns = new Set(s.runs.map((r) => r.id));
  return b.runs.filter((r) => istAktuellerLauf(r) && !sRuns.has(r.id) && sDocs.has(r.documentId));
}

/** Was die Übernahme der Einheit am Bestand ändern würde. `woanders`: Einträge und Läufe außerhalb der Einheit (Kennungen). */
function einheitUnterschiede(b: Einheit, s: Einheit, vermerke: Map<string, Loeschvermerk>, woanders: ReadonlySet<ID>): string[] {
  const geloescht = (art: 'eintrag' | 'lauf', id: ID) => {
    const v = vermerke.get(`${art}:${id}`);
    return v ? ` (im Bestand gelöscht am ${v.am.slice(8, 10)}.${v.am.slice(5, 7)}.${v.am.slice(0, 4)})` : '';
  };
  const u: string[] = [];
  const bDocs = new Map(b.docs.map((d) => [d.id, d]));
  for (const d of s.docs) {
    const alt = bDocs.get(d.id);
    if (!alt) u.push(`${eintragName(d)} ${woanders.has(d.id) ? 'im Bestand an anderer Stelle' : `nur in der Sicherung${geloescht('eintrag', d.id)}`}`);
    else {
      const felder = feldUnterschiede(formEintrag(alt), formEintrag(d));
      if (felder.length) u.push(`${d.id === s.oben.id ? DOCUMENT_KIND_LABEL[d.kind] : eintragName(d)}: ${felder.join(', ')}`);
    }
  }
  const bRuns = new Map(b.runs.map((r) => [r.id, r]));
  for (const r of s.runs) {
    const alt = bRuns.get(r.id);
    if (!alt) u.push(`${laufName(r)} ${woanders.has(r.id) ? 'im Bestand an anderer Stelle' : `nur in der Sicherung${geloescht('lauf', r.id)}`}`);
    else {
      const felder = laufUnterschiede(alt, r);
      if (felder.length) u.push(`${laufName(r)}: ${felder.join(', ')}`);
    }
  }
  for (const r of endendeLaeufe(b, s)) u.push(`${laufName(r)} nur im Bestand`);
  return u;
}

/* ------------------------------------------------------------------ */
/* Was im Bestand verloren ginge                                       */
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

/** Freie Tage, die der Sicherung fehlen, mit ihren Daten: „3 freie Tage entfallen: 24.12.2026, …“. */
function freieTageVerlust(b: Project, s: Project): string[] {
  const bleiben = new Set(s.settings.feiertage ?? []);
  const alle = b.settings.feiertage ?? [];
  const weg = new Set(alle.filter((d) => !bleiben.has(d)));
  if (weg.size === 0) return [];
  // Gegliedert wie in den Einstellungen; von einem Zeitraum nur, was entfällt
  const eintraege = freieTageGliedern(alle, b.settings.freieTageNamen)
    .map((e) => ({ ...e, tage: e.tage.filter((d) => weg.has(d)) }))
    .filter((e) => e.tage.length > 0)
    .sort((x, y) => eintragBeginn(x).localeCompare(eintragBeginn(y)))
    .map((e) => {
      const [von, bis] = [e.tage[0], e.tage[e.tage.length - 1]];
      const name = e.art === 'feiertag' ? e.name : (e.bezeichnung ?? '');
      return `${von === bis ? formatDate(von) : `${formatDate(von)} bis ${formatDate(bis)}`}${name ? ` (${name})` : ''}`;
    });
  const gezeigt = eintraege.length > 13 ? eintraege.slice(0, 12) : eintraege;
  const rest = eintraege.length - gezeigt.length;
  return [
    `${weg.size === 1 ? '1 freier Tag entfällt' : `${weg.size} freie Tage entfallen`}: ${gezeigt.join(', ')}${rest ? ` und ${rest} weitere` : ''}`,
  ];
}

/** Was dem Pflichtenheft der Sicherung gegenüber dem des Bestands fehlt. */
function pflichtenheftVerlust(b: Pflichtenheft, s: Pflichtenheft): string[] {
  const u: string[] = [];
  const ausgaben = b.ausgaben.filter((a) => !s.ausgaben.some((x) => x.id === a.id));
  if (ausgaben.length) {
    u.push(`${ausgaben.length === 1 ? 'Ausgabe' : `${ausgaben.length} Ausgaben`} vom ${ausgaben.map((a) => formatDate(a.datum)).join(', ')} ${ausgaben.length === 1 ? 'entfällt' : 'entfallen'}`);
  }
  const abschnitte = new Map(s.abschnitte.map((a) => [a.schluessel, a]));
  const kapitel = b.abschnitte.filter((a) => !abschnitte.has(a.schluessel));
  if (kapitel.length) u.push(`Kapitel ${namenListe(kapitel.map((a) => a.titel))} ${kapitel.length === 1 ? 'entfällt' : 'entfallen'}`);
  const ohneText = b.abschnitte.filter((a) => gefuellt(a.text) && abschnitte.has(a.schluessel) && !gefuellt(abschnitte.get(a.schluessel)!.text));
  if (ohneText.length) u.push(`Text in ${namenListe(ohneText.map((a) => a.titel))} entfällt`);
  const anlagen = b.workflows.filter((w) => !s.workflows.some((x) => x.workflowId === w.workflowId));
  if (anlagen.length) u.push(`Anlage ${namenListe(anlagen.map((w) => w.titel))} ${anlagen.length === 1 ? 'entfällt' : 'entfallen'}`);
  if (b.titelbild && !s.titelbild) u.push('Titelbild entfällt');
  return u.map((text) => `Pflichtenheft: ${text}`);
}

function projektVerlust(b: Project, s: Project): string[] {
  const strecken = b.stammdaten.strecken.length - s.stammdaten.strecken.length;
  return [
    ...freieTageVerlust(b, s),
    ...(b.pflichtenheft && s.pflichtenheft ? pflichtenheftVerlust(b.pflichtenheft, s.pflichtenheft) : []),
    ...entfallendeFelder(b, s, ['nummer', 'gNummer', 'name', 'beschreibung']),
    ...entfallendeFelder(
      b.stammdaten,
      s.stammdaten,
      Object.keys(STAMMDATEN_NAMEN) as (keyof ProjektStammdaten & string)[],
      STAMMDATEN_NAMEN as Record<string, string>,
    ),
    ...(strecken > 0 ? [`${strecken === 1 ? '1 Strecke entfällt' : `${strecken} Strecken entfallen`}`] : []),
    ...entfallendeFelder(b.settings, s.settings, ['absenderName', 'absenderEmail'], {
      absenderName: 'Name des Absenders',
      absenderEmail: 'E-Mail des Absenders',
    }),
    ...(b.importSpalten && !s.importSpalten ? ['Spaltenzuordnung der Importe entfällt'] : []),
  ];
}

const funktionVerlust = <T extends Role | StandardRolle>(b: T, s: T): string[] => [
  ...entfallendeFelder<Role | StandardRolle>(b, s, ['kuerzel', 'beschreibung']),
  ...(b.seite && !s.seite ? [`Seite entfällt: ${SEITE_LABEL[b.seite]}`] : []),
];

/** `sKontakte`: Kontakte der Sicherung – hat dort jemand anderes die Funktion, steht er dabei. */
function kontaktVerlust(b: Contact, s: Contact, sKontakte: Contact[], funktion: (id: ID) => string): string[] {
  const hat = (c: Contact, id: ID) => c.zuordnungen.some((z) => z.roleId === id);
  return [
    ...b.zuordnungen
      .filter((z) => !hat(s, z.roleId))
      .map((z) => {
        const jetzt = sKontakte.find((c) => hat(c, z.roleId));
        return `Funktion „${funktion(z.roleId)}“ entfällt${jetzt ? ` – in der Sicherung bei ${kontaktName(jetzt)}` : ''}`;
      }),
    ...entfallendeFelder(b, s, [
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
    ]),
  ];
}

function workflowVerlust(b: ProcessTemplate, s: ProcessTemplate): string[] {
  const schritte = new Map(s.steps.map((x) => [x.id, x]));
  const u = entfallendeFelder(b, s, ['beschreibung']);
  const weg = b.steps.filter((x) => !schritte.has(x.id));
  if (weg.length) u.push(`Schritt ${namenListe(weg.map((x) => x.name))} ${weg.length === 1 ? 'entfällt' : 'entfallen'}`);
  for (const x of b.steps) {
    const neu = schritte.get(x.id);
    if (!neu) continue;
    if (gefuellt(x.beschreibung) && !gefuellt(neu.beschreibung)) u.push(`Hinweis zu „${x.name}“ entfällt: ${wertText(x.beschreibung)}`);
    const regeln = regelnVon(x).length - regelnVon(neu).length;
    if (regeln > 0) u.push(`${regeln === 1 ? '1 E-Mail-Regel' : `${regeln} E-Mail-Regeln`} an „${x.name}“ ${regeln === 1 ? 'entfällt' : 'entfallen'}`);
  }
  return u;
}

/** Eine Ausführung eines Schritts – der laufende oder ein früherer Durchlauf – in gemeinsamer Form. */
interface Ausfuehrung {
  durchlauf: number;
  status: RunStep['status'];
  ist: ISODate | null;
  nummer: string | null;
  freigabeDatum?: ISODate;
  pruefberichtErstellt?: ISODate;
  sollVonHand: ISODate | null;
  bemerkung: string;
  verzugZuordnung: RunStep['verzugZuordnung'];
  nacharbeitSeite: RunStep['nacharbeitSeite'];
}

/** Alle Ausführungen eines Schritts, über Durchlauf und Durchgang durch den Block erkannt (wie `laufVereinigen`). */
const ausfuehrungen = (s: RunStep): Map<string, Ausfuehrung> =>
  new Map([
    ...s.historie.map((h): [string, Ausfuehrung] => [
      `${h.durchlauf}|${h.blockDurchgang}`,
      { ...h, nummer: h.nachweisNummer, sollVonHand: h.sollManuell ? h.soll : null },
    ]),
    [
      `${s.durchlauf}|${s.blockDurchgang}`,
      { ...s, ist: s.istDatum, nummer: s.nachweisNummer, sollVonHand: s.sollManuell ? s.sollDatum : null },
    ],
  ]);

/** „ (erledigt am 28.12.2026, Prüfbericht-Nr. PB-77)“ – leer, solange die Ausführung offen ist. */
function abschlussAngabe(a: Ausfuehrung, nachweis: Nachweis): string {
  if (!istErledigt(a)) return '';
  const teile = [
    `${a.status === 'uebersprungen' ? 'übersprungen' : 'erledigt'}${a.ist ? ` am ${formatDate(a.ist)}` : ''}`,
    nachweisText(nachweis, a.nummer, a.freigabeDatum),
  ];
  return ` (${teile.filter(Boolean).join(', ')})`;
}

/** Was an einem Schritt verloren ginge: `alt` im Bestand, `neu` nach der Übernahme. */
function schrittVerlust(alt: RunStep, neu: RunStep | undefined): string[] {
  const x = `„${alt.name}“`;
  const vorher = ausfuehrungen(alt);
  if (!neu) {
    const letzte = [...vorher.values()].filter(istErledigt).pop();
    return [`Schritt ${x} entfällt${letzte ? abschlussAngabe(letzte, alt.nachweis) : ''}`];
  }
  const nachher = ausfuehrungen(neu);
  const u: string[] = [];
  for (const [schl, a] of vorher) {
    const n = nachher.get(schl);
    if (!n) {
      // Ein offener Durchlauf ohne Nachfolger ist kein Verlust, wenn die Sicherung schon weiter ist
      if (istErledigt(a) || a.durchlauf > neu.durchlauf) u.push(`${x}: ${a.durchlauf}. Durchlauf entfällt${abschlussAngabe(a, alt.nachweis)}`);
      continue;
    }
    const wo = vorher.size > 1 ? `${x} (${a.durchlauf}. Durchlauf)` : x;
    if (istErledigt(a) && !istErledigt(n)) {
      u.push(`${a.durchlauf < neu.durchlauf ? `${x}: Abschluss im ${a.durchlauf}. Durchlauf entfällt` : `${x} wäre wieder offen`}${abschlussAngabe(a, alt.nachweis)}`);
    } else {
      if (a.nummer && a.nummer !== n.nummer) {
        const art = alt.nachweis === 'keine' ? 'Nummer des Nachweises' : NACHWEIS_LABEL[alt.nachweis];
        u.push(n.nummer ? `${art} an ${wo}: ${n.nummer} statt ${a.nummer}` : `${art} an ${wo} entfällt: ${a.nummer}`);
      }
      if (a.freigabeDatum && a.freigabeDatum !== n.freigabeDatum) {
        u.push(`Freigabedatum an ${wo}${n.freigabeDatum ? `: ${formatDate(n.freigabeDatum)} statt ${formatDate(a.freigabeDatum)}` : ` entfällt: ${formatDate(a.freigabeDatum)}`}`);
      }
    }
    if (a.pruefberichtErstellt && (!n.pruefberichtErstellt || n.pruefberichtErstellt < a.pruefberichtErstellt)) {
      u.push(`Vermerk „Prüfbericht erstellt am ${formatDate(a.pruefberichtErstellt)}“ an ${wo} entfällt`);
    }
    if (a.sollVonHand && !n.sollVonHand) u.push(`Soll von Hand an ${wo} entfällt: ${formatDate(a.sollVonHand)}`);
    if (gefuellt(a.bemerkung) && !gefuellt(n.bemerkung)) u.push(`Bemerkung zu ${wo} entfällt: ${wertText(a.bemerkung)}`);
    if (a.verzugZuordnung?.length && !n.verzugZuordnung?.length) u.push(`Zuordnung des Verzugs an ${wo} entfällt`);
    if (a.nacharbeitSeite && !n.nacharbeitSeite) u.push(`Ursache der Nacharbeit an ${wo} entfällt: ${SEITE_LABEL[a.nacharbeitSeite]}`);
  }
  if (alt.durchlauf === neu.durchlauf && alt.contactManuell && alt.contactId && !neu.contactManuell && !istErledigt(neu) && !istErledigt(alt)) {
    u.push(`Von Hand gesetzte Person an ${x} entfällt`);
  }
  return u;
}

/** Was an einem Lauf verloren ginge: `alt` im Bestand, `neu` nach der Übernahme (`einheitUebernehmen`). */
function laufVerlust(alt: PlanRun, neu: PlanRun): string[] {
  const u: string[] = [];
  if (alt.status !== neu.status) {
    if (alt.status === 'abgebrochen') u.push(`Abbruch${alt.abbruchDatum ? ` vom ${formatDate(alt.abbruchDatum)}` : ''} entfällt`);
    else if (alt.status === 'abgeschlossen') u.push('wäre nicht mehr abgeschlossen');
  }
  if (alt.ersetztDurch && !neu.ersetztDurch) u.push(`Vermerk „ersetzt durch ${alt.ersetztDurch.index || '–'}“ entfällt`);
  const schritte = new Map(neu.steps.map((s) => [s.id, s]));
  for (const s of alt.steps) u.push(...schrittVerlust(s, schritte.get(s.id)));
  // Neu festgelegter Basisplan mit eigenem Grund; ein verlegter folgt dem Eingang Soll
  if (alt.basis && (!neu.basis || (alt.basis.grund !== neu.basis.grund && neuerAls(alt.basis.festgelegtAm, neu.basis.festgelegtAm)))) {
    u.push(`Basisplan entfällt${alt.basis.planEnde ? `: geplantes Ende ${formatDate(alt.basis.planEnde)}` : ''}${alt.basis.grund ? ` (${alt.basis.grund})` : ''}`);
  }
  if (gefuellt(alt.bemerkung) && !gefuellt(neu.bemerkung)) u.push(`Bemerkung zum Planlauf entfällt: ${wertText(alt.bemerkung)}`);
  return u;
}

/** Einträge und Läufe des Bestands zum Nachschlagen – einmal je Abgleich. */
interface Nachschlag {
  docs: Map<ID, PlanDocument>;
  runs: Map<ID, PlanRun>;
  laeufeVon: Map<ID, PlanRun[]>;
  vermerke: Map<string, Loeschvermerk>;
}

function bestandNachschlagen(bestand: AppData, vermerke: Map<string, Loeschvermerk>): Nachschlag {
  const laeufeVon = new Map<ID, PlanRun[]>();
  for (const r of bestand.runs) laeufeVon.set(r.documentId, [...(laeufeVon.get(r.documentId) ?? []), r]);
  return {
    docs: new Map(bestand.documents.map((d) => [d.id, d])),
    runs: new Map(bestand.runs.map((r) => [r.id, r])),
    laeufeVon,
    vermerke,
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

/**
 * Was die Übernahme einer Eintragseinheit im Bestand kostet – ermittelt an der
 * Übernahme selbst (`einheitUebernehmen`), damit Anzeige und Ergebnis nicht
 * auseinanderlaufen.
 */
function einheitVerlust(
  bestand: AppData,
  b: Einheit | undefined,
  s: Einheit,
  { docs, runs }: Pick<ReturnType<typeof betroffene>, 'docs' | 'runs'>,
  n: Nachschlag,
): string[] {
  const probe = einheitUebernehmen(
    { ...bestand, documents: [...docs.values()], runs: [...runs.values()] },
    b,
    s,
    { zeitpunkt: '', bearbeiter: '', heute: '', quelle: '' },
  ).daten;
  const verlust: string[] = [];
  const nameVon = (id: ID | null) => (id && n.docs.has(id) ? eintragName(n.docs.get(id)!) : '');
  const neueDocs = new Map(probe.documents.map((d) => [d.id, d]));
  for (const alt of docs.values()) {
    const neu = neueDocs.get(alt.id)!;
    if (neu === alt) continue;
    // Ein im Bestand gelöschtes Planpaket kommt nicht mit – die Zuordnung wird geleert (verweiseBereinigen)
    const paketFehlt = neu.paketId && !n.docs.has(neu.paketId) && n.vermerke.has(`eintrag:${neu.paketId}`);
    const mitNamen = { ...alt, parentId: nameVon(alt.parentId), paketId: nameVon(alt.paketId) };
    const texte = entfallendeFelder(mitNamen, paketFehlt ? { ...neu, paketId: null } : neu, [
      'nummer',
      'titel',
      'index',
      'gewerk',
      'planungsphase',
      'eingangSoll',
      'datum',
      'bemerkung',
      'parentId',
      'paketId',
    ]);
    verlust.push(...texte.map((t) => (alt.id === s.oben.id ? t : `${eintragName(alt)}: ${t}`)));
  }
  const sRuns = new Set(s.runs.map((r) => r.id));
  const mehrere = runs.size > 1;
  for (const neu of probe.runs) {
    const alt = runs.get(neu.id);
    if (!alt || alt === neu) continue;
    if (!sRuns.has(neu.id)) verlust.push(`${laufName(alt)} endet als „durch Sicherung ersetzt“`);
    else verlust.push(...laufVerlust(alt, neu).map((t) => (mehrere ? `${laufName(alt)}: ${t}` : t)));
  }
  return verlust;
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
  unterschiede: string[];
  verlust?: string[];
  /** Ersetzt auch Einträge, die im Bestand an anderer Stelle stehen – deren Zeitpunkt zählt mit. */
  ersetztWoanders?: boolean;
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
        : v.unterschiede.length
          ? 'geaendert'
          : 'gleich';
    const waehlbar = zustand === 'neu' || zustand === 'geaendert' || zustand === 'geloescht';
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
      unterschiede: v.unterschiede,
      verlust: v.verlust ?? [],
      bestandNeuer: (zustand === 'geaendert' || (waehlbar && !!v.ersetztWoanders)) && neuerAls(v.zuletztBestand, v.zuletztSicherung),
      uebernimmt: [],
      hinweise: [],
      vermutlichDasselbe: null,
      waehlbar,
      // Neue Elemente sind vorbelegt – außer in einem Projekt, das vermutlich ein anderes ist
      vorbelegt: zustand === 'neu' && !andereNummer,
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
    verlust: (b: T, s: T) => string[] = () => [],
    andereNummer = false,
    unterschiede: (b: T, s: T) => string[] = (x, y) => feldUnterschiede(form(x), form(y)),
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
        const anders = alt && neu ? unterschiede(alt, neu) : [];
        return element(
          {
            art,
            id,
            projectId: projectId(x),
            bezeichnung: name(x),
            bestand: !!alt,
            sicherung: !!neu,
            unterschiede: anders,
            verlust: alt && neu && anders.length ? verlust(alt, neu) : [],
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
      elemente: liste('standardFunktion', bestand.standardRollen, s.standardRollen, formFunktion, funktionsName, () => null, funktionVerlust),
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
        workflowVerlust,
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
  const nachschlag = bestandNachschlagen(bestand, vermerke);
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
        unterschiede: bp && sp ? projektUnterschiede(bp, sp) : [],
        verlust: bp && sp ? projektVerlust(bp, sp) : [],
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
      kopieHinweise: andere ? kopieHinweise(sicherungRoh, pid) : [],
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
      funktionVerlust,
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
      (b, x) => kontaktVerlust(b, x, sKontakte, rolleName),
      andere,
      (b, x) => kontaktUnterschiede(b, x, rolleName),
    );
    besetzungHinweisen(kontakte, bestand.contacts.filter(imProjekt), sKontakte, rolleName);
    const workflows = liste(
      'workflow',
      bestand.templates.filter(imProjekt),
      s.templates.filter(imProjekt),
      formWorkflow,
      (t) => t.name,
      () => pid,
      workflowVerlust,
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
        const woanders = new Set(beruehrt ? [...beruehrt.woanders.docs, ...beruehrt.woanders.runs].map((x) => x.id) : []);
        const unterschiede = be && se ? einheitUnterschiede(be, se, vermerke, woanders) : [];
        const e = element(
          {
            art: 'eintrag',
            id,
            projectId: pid,
            bezeichnung: eintragName((se ?? be)!.oben),
            zusatz: einheitZusatz((se ?? be)!),
            bestand: !!be,
            sicherung: !!se,
            unterschiede,
            verlust: se && beruehrt && (unterschiede.length || woanders.size > 0) ? einheitVerlust(bestand, be, se, beruehrt, nachschlag) : [],
            ersetztWoanders: woanders.size > 0,
            // Was die Übernahme außerhalb der Einheit ersetzt, zählt mit
            zuletztBestand: beruehrt && woanders.size > 0 ? juengster([einheitZuletzt(be), einheitZuletzt(beruehrt.woanders)]) : einheitZuletzt(be),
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
    abgleich: { global, projekte, elemente, unterschiede },
    sicherung: s,
    zuordnung: z,
    bEinheiten,
    sEinheiten,
  };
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
 * Durchläufe und Erinnerungen beider Seiten vereinigt.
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
  return { ...sicherung, protokoll, steps };
}

const laufGleich = (b: PlanRun, s: PlanRun) => laufUnterschiede(b, s).length === 0;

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
  const contacts = einfachBesetzt(sicherung.contacts.filter((c) => imProjekt(c) && !c.eigen))
    .map((c) => ({ ...c, id: neu(c.id, 'con'), projectId: projektId }))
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
  // Eigene und unbekannte Kontakte: ohne Verweis (der Name bleibt in Historie und Erinnerungen)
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
  return {
    ...d,
    projects: [...d.projects, { ...p, id: projektId }],
    roles: [...d.roles, ...roles],
    contacts: [...d.contacts, ...contacts],
    templates: [...d.templates, ...templates],
    documents: [...d.documents, ...documents],
    runs: [...d.runs, ...runs],
  };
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
function kopieHinweise(sicherung: AppData, pid: ID): string[] {
  const rollen = new Map(sicherung.roles.map((r) => [r.id, r]));
  return [...besetzungen(sicherung.contacts.filter((c) => c.projectId === pid && !c.eigen))]
    .filter(([roleId, personen]) => personen.length > 1 && rollen.has(roleId))
    .map(
      ([roleId, [erste, ...weitere]]) =>
        `„${funktionsName(rollen.get(roleId)!)}“ hat in der Sicherung mehrere Personen – in der Kopie bleibt sie bei ${kontaktName(erste)}, nicht bei ${weitere.map(kontaktName).join(', ')}.`,
    );
}

/**
 * Trägt an den Kontakten der Sicherung ein, wem im Bestand sie eine Funktion
 * abnähmen – dann sind sie nicht vorgewählt. Dieselben Regeln wie `besetzungKlaeren`.
 */
function besetzungHinweisen(elemente: AbgleichElement[], bestand: Contact[], sicherung: Contact[], funktion: (id: ID) => string): void {
  const imBestand = besetzungen(bestand);
  const inSicherung = besetzungen(sicherung);
  const kontakte = new Map(sicherung.map((c) => [c.id, c]));
  const vorher = new Map(bestand.map((c) => [c.id, c]));
  for (const e of elemente) {
    const c = kontakte.get(e.id);
    if (!c || !e.waehlbar) continue;
    const alt = vorher.get(c.id);
    for (const roleId of new Set(c.zuordnungen.map((z) => z.roleId))) {
      if (alt && hatFunktion(alt, roleId)) continue;
      const bisher = (imBestand.get(roleId) ?? []).filter((x) => x.id !== c.id);
      const eigene = bisher.find((x) => x.eigen);
      const erste = inSicherung.get(roleId)![0];
      if (eigene) e.hinweise.push(`Kommt ohne „${funktion(roleId)}“ – die Funktion bleibt bei ${kontaktName(eigene)}.`);
      else if (bisher.length) e.uebernimmt.push({ funktion: funktion(roleId), von: bisher.map(kontaktName).join(', ') });
      else if (erste.id !== c.id) {
        e.hinweise.push(`„${funktion(roleId)}“ hat in der Sicherung auch ${kontaktName(erste)} – kommen beide, bleibt sie dort.`);
      }
    }
    if (e.uebernimmt.length) e.vorbelegt = false;
  }
}

/**
 * Nach dem Einsetzen der Kontakte: Hat eine Funktion erst dadurch mehr als eine
 * Person, bleibt sie bei genau einer – beim eigenen Kontakt des Bestands, sonst
 * bei der ausdrücklich gewählten Person (die bisherige verliert sie wie bei
 * `funktionBesetzen`), sonst bei der bisherigen. Wer nur als Abhängigkeit
 * mitkommt, kommt also ohne eine schon besetzte Funktion. Eine Doppelbesetzung,
 * die der Bestand schon hatte, bleibt stehen – wer gilt, weiß nur die Nutzerin
 * oder der Nutzer. Die Schritte der Planläufe folgen wie nach jeder Änderung
 * (`zustaendigkeitenNachziehen`).
 */
function besetzungKlaeren(d: AppData, bestand: AppData, sicherung: AppData, gewaehlt: string[], direkt: ReadonlySet<string>, zeitpunkt: string): AppData {
  const gekommen = new Set(gewaehlt);
  if (![...gekommen].some((k) => k.startsWith('kontakt:'))) return d;
  const vorher = new Map(bestand.contacts.map((c) => [c.id, c]));
  const rang = new Map(sicherung.contacts.map((c, i) => [c.id, i]));
  /** Kontakt → Funktionen, die er nicht behält. */
  const verliert = new Map<ID, Set<ID>>();
  for (const [roleId, personen] of besetzungen(d.contacts)) {
    if (personen.length < 2) continue;
    const alt = (c: Contact) => vorher.has(c.id) && hatFunktion(vorher.get(c.id)!, roleId);
    // Neu mit dieser Funktion – in der Reihenfolge der Sicherung, die erste gilt dort als zuständig
    const neu = personen.filter((c) => !alt(c)).sort((x, y) => (rang.get(x.id) ?? 0) - (rang.get(y.id) ?? 0));
    if (neu.length === 0) continue;
    const gewaehlte = neu.find((c) => direkt.has(schluessel('kontakt', c.id)));
    const bleibt = personen.find((c) => c.eigen) ?? gewaehlte;
    const behalten = bleibt ? [bleibt] : personen.some(alt) ? personen.filter(alt) : [neu[0]];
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
  d = besetzungKlaeren(d, bestand, s, gewaehlt, direkt, v.zeitpunkt);
  for (const pid of kopien) {
    const vorher = new Set(d.runs.map((r) => r.id));
    d = projektKopieren(d, sicherungRoh, pid, neueId, v);
    for (const r of d.runs) if (!vorher.has(r.id)) beruehrteLaeufe.add(r.id);
  }
  d = verweiseBereinigen(d, beruehrteLaeufe, bestand);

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
