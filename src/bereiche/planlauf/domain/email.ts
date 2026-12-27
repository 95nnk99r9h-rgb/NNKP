/**
 * Aufbereitung vorgefertigter E-Mails aus den Projektvorlagen.
 * Platzhalter werden im Format {{schluessel}} ersetzt.
 */
import { diffDays, formatDate, today } from '../../../shared/dates';
import { relativText, verzugBisHeute, verzugText, zeitrahmen, type Zeitrahmen } from './zaehlweise';
import { aktuelleSchritte, istErledigt, massgeblicheAntwort, nachfolger, strukturVon, verfolgen, zielVon } from './ablauf';
import { kontaktName } from './engine';
import { webAdresse } from './kontaktangaben';
import { mitlaufendePlaene, paketVon } from './uebersicht';
import {
  INDEX_LABEL,
  VERSAND_ANLIEGEN_LABEL,
  istAktuellerLauf,
  type AppData,
  type Contact,
  type EmailTemplate,
  type ID,
  type PlanDocument,
  type PlanRun,
  type Project,
  type RunStep,
  type VersandAnliegen,
} from './types';

/** Gruppen der Platzhalter im Vorlagen-Editor (je Gruppe eine Farbe). */
export type PlatzhalterKategorie = 'empfaenger' | 'plan' | 'termine' | 'versand' | 'sonstiges';

export const PLATZHALTER_KATEGORIEN: { id: PlatzhalterKategorie; label: string }[] = [
  { id: 'empfaenger', label: 'Empfänger' },
  { id: 'plan', label: 'Projekt und Plan' },
  { id: 'termine', label: 'Termine' },
  { id: 'versand', label: 'Versand' },
  { id: 'sonstiges', label: 'Sonstiges' },
];

export interface Platzhalter {
  schluessel: string;
  /** Kurze Beschriftung des Bausteins im Editor, z.B. „Soll-Termin“. */
  label: string;
  kategorie: PlatzhalterKategorie;
  beschreibung: string;
  /** Beispielwert für Tooltip und Vorschau im Editor. */
  beispiel: string;
}

const P = (
  schluessel: string,
  label: string,
  kategorie: PlatzhalterKategorie,
  beschreibung: string,
  beispiel: string,
): Platzhalter => ({ schluessel, label, kategorie, beschreibung, beispiel });

export const PLATZHALTER: Platzhalter[] = [
  P('anrede', 'Anrede', 'empfaenger', 'Anrede-Zeile, z.B. „Sehr geehrte Frau Berger,“', 'Sehr geehrte Frau Berger,'),
  P('empfaenger', 'Empfänger', 'empfaenger', 'Vor- und Nachname des Empfängers', 'Katrin Berger'),
  P('empfaenger.firma', 'Firma', 'empfaenger', 'Firma des Empfängers', 'Ingenieurbüro Berger'),
  P('empfaenger.anschrift', 'Anschrift', 'empfaenger', 'Anschrift des Empfängers (einzeilig)', 'Billstraße 88, 20539 Hamburg'),
  P('rolle', 'Funktion', 'empfaenger', 'Funktion im Prozessschritt', 'Fachplaner'),
  P('projekt', 'Projekt', 'plan', 'Projektname', 'Ausbaustrecke Nordkreuz'),
  P('projekt.nummer', 'Projektnummer', 'plan', 'Projektnummer', '2026-014'),
  P(
    'projekte',
    'Projekt mit Nummer',
    'plan',
    '„im Projekt „Name“ (Nummer)“ – ohne Nummer nur mit dem Namen',
    'im Projekt „Ausbaustrecke Nordkreuz“ (2026-014)',
  ),
  P(
    'plan.bezeichnung',
    'Plan mit Index',
    'plan',
    'Plannummer, Titel und Index in einem – beim Planverzeichnis „(Ausgabe 2)“; was fehlt, entfällt samt Strich bzw. Klammer',
    'NK-KIB-PLV-001 – Planverzeichnis Überbau (Ausgabe 2)',
  ),
  P('plan', 'Plantitel', 'plan', 'Titel von Plan / Paket / Verzeichnis', 'Planverzeichnis Überbau'),
  P('plan.nummer', 'Plannummer', 'plan', 'Plannummer', 'NK-KIB-PLV-001'),
  P('plan.index', 'Planindex', 'plan', 'Index des Plans bzw. Ausgabe des Planverzeichnisses', '2'),
  P('plan.gewerk', 'Gewerk', 'plan', 'Gewerk des Plans', 'KIB'),
  P('plan.phase', 'Planungsphase', 'plan', 'Planungsphase', 'Ausführungsplanung'),
  P('planlauf', 'Planlauf', 'plan', 'Bezeichnung des Planlaufs', 'Planlauf NK-KIB-PLV-001'),
  P('schritt', 'Schritt', 'plan', 'Name des Prozessschritts', 'Fachprüfung'),
  P('antwort', 'Antwort', 'plan', 'Entscheidung: die gewählte Antwort, z.B. „Nein“ (sonst leer)', 'Ja'),
  P(
    'freigabe.nr',
    'Freigabe-Nr.',
    'plan',
    'Die beim Erledigen der Freigabe erfasste Nummer (Schritt mit Nachweis „Freigabe-Nr.“, zustimmende Antwort; ohne Nummer „[Freigabe-Nr. fehlt]“)',
    'FG-2026-117',
  ),
  P(
    'ausloeser.schritt',
    'Auslöser: Schritt',
    'plan',
    'Die Entscheidung, über die der Planlauf an diesen Schritt kam – etwa die Fachprüfung vor „Rückmeldung an Planer“ (ohne eine solche „[Auslöser fehlt]“)',
    'Fachprüfung',
  ),
  P('ausloeser.antwort', 'Auslöser: Antwort', 'plan', 'Die dort gewählte Antwort, z.B. „Nein“', 'Nein'),
  P(
    'ausloeser.person',
    'Auslöser: Person',
    'plan',
    'Wer die Entscheidung bearbeitet hat (ohne Person die Funktion), z.B. die Prüferin',
    'Yuki Tanaka',
  ),
  P('soll', 'Soll-Termin', 'termine', 'Soll-Termin, z.B. 14.03.2026', '30.09.2026'),
  P('frist', 'Frist', 'termine', 'Abstand zum Soll in Arbeitstagen, z.B. „in 3 Arbeitstagen“ oder „5 Arbeitstage überfällig“', 'in 5 Arbeitstagen'),
  P('verzug', 'Verzug', 'termine', 'Verzug mit Einheit, z.B. „5 Arbeitstage“ – überfällig ohne vollen Arbeitstag „unter 1 Arbeitstag“ (0 falls im Plan)', '0'),
  P('verzug.zahl', 'Verzug (Zahl)', 'termine', 'Verzug als Zahl der vollen Arbeitstage – 0 auch, wenn seit dem Soll noch keiner verging', '0'),
  P('heute', 'Heute', 'termine', 'Heutiges Datum', '15.09.2026'),
  P('ausloeser.datum', 'Auslöser: Datum', 'termine', 'Ist-Datum der Entscheidung, z.B. 14.03.2026', '28.09.2026'),
  P(
    'freigabe.datum',
    'Freigabedatum',
    'termine',
    'Tag der Freigabe: das erfasste Freigabedatum, sonst das Ist-Datum des Schritts, aus dem die Freigabe-Nr. stammt (ohne Freigabe-Nr. „[Freigabedatum fehlt]“)',
    '06.10.2026',
  ),
  P('anliegen', 'Anliegen', 'versand', 'Versandmail: Anliegen des vorangehenden Versandschritts, z.B. „Freigabe“', 'Freigabe'),
  P('sharepoint.eingang', 'SharePoint Eingang', 'versand', 'Versandmail: SharePoint-Link Eingang des Empfängers', 'https://example.sharepoint.com/sites/nordkreuz/eingang'),
  P('sharepoint.ausgang', 'SharePoint Ausgang', 'versand', 'Versandmail: SharePoint-Link Ausgang des Empfängers', 'https://example.sharepoint.com/sites/nordkreuz/ausgang'),
  P(
    'versandliste',
    'Versandliste',
    'versand',
    'Versandmail: Unterlagen nach Planpaketen („Paket:“ und darunter „* Codierung Titel (Index C)“, bei Planverzeichnissen „(Ausgabe 2)“)',
    'NK-KIB-PP-01 Überbau:\n* NK-KIB-PLV-001 Planverzeichnis Überbau (Ausgabe 2)\n  – NK-KIB-001 Übersicht (Index C)\n  – NK-KIB-002 Bewehrung (Index B)',
  ),
  P(
    'liste',
    'Planliste',
    'sonstiges',
    'Sammel-E-Mail: Liste der Pläne mit Schritt und Soll',
    '• NK-KIB-PLV-001 – Planverzeichnis Überbau (Ausgabe 2): Fachprüfung, Soll 30.09.2026',
  ),
  P('anzahl', 'Anzahl Pläne', 'sonstiges', 'Sammel-E-Mail: Anzahl der Pläne in der Liste', '1'),
  P(
    'absender',
    'Absender',
    'sonstiges',
    'Absendername aus den Projekteinstellungen – für eigene Vorlagen; die mitgelieferten verwenden ihn nicht, Outlook hängt die Signatur an',
    'Planlaufmanagement Nordkreuz',
  ),
  P('absender.email', 'Absender-E-Mail', 'sonstiges', 'Absender-E-Mail aus den Projekteinstellungen', 'planlauf@example.de'),
];

/** Beispielwerte aller Platzhalter – für die Vorschau im Vorlagen-Editor. */
export const BEISPIEL_WERTE: Record<string, string> = Object.fromEntries(PLATZHALTER.map((p) => [p.schluessel, p.beispiel]));

export interface MailKontext {
  project: Project;
  run: PlanRun;
  step: RunStep;
  contact: Contact | null;
  data: AppData;
}

export function werteFuerKontext(ctx: MailKontext): Record<string, string> {
  const { project, run, step, contact, data } = ctx;
  const eintrag = data.documents.find((d) => d.id === run.documentId);
  // Ein abgelöster oder abgebrochener Lauf nennt seinen eigenen Index, nicht den heutigen des Eintrags
  const doc = eintrag && !istAktuellerLauf(run) ? { ...eintrag, index: run.index } : eintrag;
  // Frist und Verzug wie im Terminnachweis: Arbeitstage ohne die freien Tage des Projekts
  const rahmen = zeitrahmen(project);
  return {
    anrede: anredeZeile(contact),
    empfaenger: contact ? `${contact.vorname} ${contact.nachname}`.trim() : '',
    'empfaenger.firma': contact?.firma ?? '',
    'empfaenger.anschrift': (contact?.anschrift ?? '').replace(/\s*\n\s*/g, ', '),
    rolle: step.roleName,
    projekt: project.name,
    'projekt.nummer': project.nummer,
    projekte: projekteText(project),
    'plan.bezeichnung': planBezeichnung(doc),
    plan: doc?.titel ?? '',
    'plan.nummer': doc?.nummer ?? '',
    'plan.index': doc?.index ?? '',
    'plan.gewerk': doc?.gewerk ?? '',
    'plan.phase': doc?.planungsphase ?? '',
    planlauf: run.name,
    schritt: step.name,
    antwort: antwortText(step),
    'freigabe.nr': freigabeNummer(run) ?? FEHLT_FREIGABE,
    'freigabe.datum': freigabeDatum(run) ?? FEHLT_FREIGABEDATUM,
    ...ausloeserWerte(run, step.id, data.contacts),
    soll: formatDate(step.sollDatum),
    frist: relativText(step.sollDatum, rahmen),
    verzug: verzugText(step, rahmen),
    'verzug.zahl': String(verzugBisHeute(step, rahmen)),
    liste: listenZeile({ step, doc }, rahmen),
    anzahl: '1',
    anliegen: anliegenText(versandSchrittVor(run, step.id)?.versandAnliegen ?? null),
    'sharepoint.eingang': linkText(contact?.sharepointEingang) || FEHLT_EINGANG,
    'sharepoint.ausgang': linkText(contact?.sharepointAusgang) || FEHLT_AUSGANG,
    versandliste: versandListe([run.documentId], data.documents),
    heute: formatDate(today()),
    absender: project.settings.absenderName,
    'absender.email': project.settings.absenderEmail,
  };
}

/**
 * Der Schritt, aus dem {{freigabe.nr}} und {{freigabe.datum}} stammen: ein
 * erledigter Schritt mit Nachweis „Freigabe-Nr.“ und erfasster Nummer – bei
 * einer Entscheidung mit der ersten, zustimmenden Antwort; nur dann fragt
 * „Schritt erledigen“ nach ihr (`braucheNachweis` in abschluss.ts), eine
 * Ablehnung hat keine. Von mehreren der zuletzt erledigte. Eigene Suche im
 * Lauf, unabhängig von anderen Auswertungen der Freigabe. Ohne Nummer
 * undefined.
 */
function freigabeMitNummer(run: Pick<PlanRun, 'steps'>): RunStep | undefined {
  const mitNummer = run.steps.filter(
    (s) =>
      s.nachweis === 'freigabe' &&
      s.status === 'erledigt' &&
      Boolean(s.nachweisNummer?.trim()) &&
      (s.typ !== 'entscheidung' || massgeblicheAntwort(s)?.id === s.antworten[0]?.id),
  );
  const wann = (s: RunStep) => `${s.istDatum ?? ''}|${s.abschlussInfo?.zeitpunkt ?? ''}`;
  return [...mitNummer].sort((a, b) => wann(b).localeCompare(wann(a)))[0];
}

/** Die Freigabe-Nr. eines Planlaufs ({{freigabe.nr}}, siehe freigabeMitNummer); ohne Nummer undefined. */
export function freigabeNummer(run: Pick<PlanRun, 'steps'>): string | undefined {
  return freigabeMitNummer(run)?.nachweisNummer?.trim() || undefined;
}

/**
 * Der Tag der Freigabe ({{freigabe.datum}}): das Freigabedatum von Hand
 * desselben Schritts, aus dem die Freigabe-Nr. stammt (freigabeMitNummer,
 * RunStep.freigabeDatum), sonst sein Ist – nicht der Tag des Versands. Ohne
 * Freigabe-Nr. undefined.
 */
export function freigabeDatum(run: Pick<PlanRun, 'steps'>): string | undefined {
  const schritt = freigabeMitNummer(run);
  const tag = schritt?.freigabeDatum ?? schritt?.istDatum;
  return tag ? formatDate(tag) : undefined;
}

/**
 * Die Entscheidung, über die der Planlauf an einen Schritt kam (Platzhalter
 * {{ausloeser.…}}): der Schritt selbst, wenn er eine mit einer Antwort
 * erledigte Entscheidung ist, sonst die nächste solche Entscheidung rückwärts
 * im Verlauf (`Verlauf.vorgaenger`) – für „Erneute Vorlage von Planer“ nach
 * „Fachprüfung: Nein“ und „Rückmeldung an Planer“ also die Fachprüfung. Von
 * mehreren gleich weit zurück zählt die, deren gewählte Antwort zu dem Schritt
 * führt (`nachfolger`) – nach dem Ausstieg aus einem Block also die ablehnende
 * Prüfung, nicht die im anderen Zweig danach mit „Ja“ erledigte –, darunter
 * bzw. ohne eine solche die zuletzt erledigte. Ohne solche Entscheidung
 * undefined.
 */
export function ausloeserVon(run: Pick<PlanRun, 'steps'>, stepId: ID): RunStep | undefined {
  const verlauf = verfolgen(run.steps);
  const struktur = strukturVon(run.steps);
  const nachId = new Map(run.steps.map((s) => [s.id, s]));
  const entschieden = (s: RunStep | undefined): s is RunStep => Boolean(s && s.typ === 'entscheidung' && s.status === 'erledigt');
  /** Führt die gewählte Antwort der Entscheidung zu einem dieser Schritte (auch als Ausstieg aus dem Block)? */
  const fuehrtZu = (d: RunStep, ziele: Set<ID>) => {
    const i = struktur.index.get(d.id);
    if (i === undefined) return false;
    const f = nachfolger(run.steps, i, zielVon(d), struktur);
    return (f.art === 'schritt' || f.art === 'ausstieg') && ziele.has(run.steps[f.index].id);
  };
  const zuletzt = (liste: RunStep[]) =>
    [...liste].sort((a, b) => (b.abschlussInfo?.zeitpunkt ?? '').localeCompare(a.abschlussInfo?.zeitpunkt ?? ''))[0];
  const gesehen = new Set<ID>([stepId]);
  let ebene: ID[] = [stepId];
  let danach = new Set<ID>();
  while (ebene.length > 0) {
    const treffer = ebene.map((id) => nachId.get(id)).filter(entschieden);
    if (treffer.length > 0) {
      const hierher = treffer.filter((d) => fuehrtZu(d, danach));
      return zuletzt(hierher.length > 0 ? hierher : treffer);
    }
    const davor: ID[] = [];
    for (const id of ebene) {
      for (const v of verlauf.vorgaenger.get(id) ?? []) {
        if (gesehen.has(v)) continue;
        gesehen.add(v);
        davor.push(v);
      }
    }
    danach = new Set(ebene);
    ebene = davor;
  }
  return undefined;
}

/**
 * Werte der Platzhalter {{ausloeser.schritt}}, {{ausloeser.antwort}},
 * {{ausloeser.person}} und {{ausloeser.datum}}; ohne Entscheidung steht
 * „[Auslöser fehlt]“ für den Schritt (der Dialog weist auf Lücken hin), die
 * übrigen bleiben leer.
 */
function ausloeserWerte(run: Pick<PlanRun, 'steps'>, stepId: ID, contacts: Contact[]): Record<string, string> {
  const a = ausloeserVon(run, stepId);
  const person = a
    ? a.abschlussInfo?.kontaktName || kontaktName(contacts.find((c) => c.id === a.contactId)) || a.abschlussInfo?.roleName || a.roleName
    : '';
  return {
    'ausloeser.schritt': a ? a.name : FEHLT_AUSLOESER,
    'ausloeser.antwort': a ? (massgeblicheAntwort(a)?.text ?? '') : '',
    'ausloeser.person': person,
    'ausloeser.datum': a ? formatDate(a.istDatum) : '',
  };
}

/**
 * Gewählte Antwort einer Entscheidung ({{antwort}}): die des erledigten
 * Schritts; ist er nach einem Rücksprung schon wieder offen, die des letzten
 * früheren Durchlaufs. Sonst leer.
 */
function antwortText(step: RunStep): string {
  if (step.typ !== 'entscheidung') return '';
  if (istErledigt(step)) return massgeblicheAntwort(step)?.text ?? '';
  const frueher = step.historie ?? [];
  return frueher[frueher.length - 1]?.antwort ?? '';
}

/** Bildet die Anredezeile aus der bei der Person hinterlegten Anrede. */
function anredeZeile(contact: Contact | null): string {
  if (!contact) return 'Guten Tag,';
  const anrede = contact.anrede.trim().toLowerCase();
  const name = contact.nachname.trim();
  if (!name) return 'Guten Tag,';
  if (anrede.startsWith('herr')) return `Sehr geehrter Herr ${name},`;
  if (anrede.startsWith('frau')) return `Sehr geehrte Frau ${name},`;
  return `Guten Tag ${contact.vorname} ${name},`.replace(/\s+/g, ' ');
}

export function fuelleVorlage(text: string, werte: Record<string, string>): string {
  return text.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, key: string) => werte[key] ?? `{{${key}}}`);
}

export interface VorbereiteteMail {
  an: string;
  betreff: string;
  text: string;
  /** Öffnet das lokal eingerichtete Outlook (bzw. das Standard-Mailprogramm). */
  mailto: string;
}

export function mailVorbereiten(template: EmailTemplate, ctx: MailKontext): VorbereiteteMail {
  const werte = werteFuerKontext(ctx);
  const betreff = fuelleVorlage(template.betreff, werte);
  const text = fuelleVorlage(template.text, werte);
  const an = ctx.contact?.email ?? '';
  return { an, betreff, text, ...mailLinks(an, betreff, text) };
}

/**
 * Höchstlänge einer mailto-Verknüpfung (kodiert). Längere Verknüpfungen
 * schneiden manche Mailprogramme bzw. Browser ab – dann nur „Kopieren“ anbieten.
 */
export const MAILTO_GRENZE = 1800;

/** Baut die mailto-Verknüpfung für Outlook („In Outlook öffnen“); `zuLang`: über MAILTO_GRENZE. */
export function mailLinks(an: string, betreff: string, text: string) {
  const mailto = `mailto:${encodeURIComponent(an)}?subject=${encodeURIComponent(betreff)}&body=${encodeURIComponent(text)}`;
  return { mailto, zuLang: mailto.length > MAILTO_GRENZE };
}

/* ------------------------------------------------------------------ */
/* Sammel-E-Mail je Person                                             */
/* ------------------------------------------------------------------ */

/** Ein Plan in einer Sammel-E-Mail: der anstehende Schritt eines Laufs. */
export interface SammelPosten {
  run: PlanRun;
  step: RunStep;
}

/** „ (Index C)“ bzw. beim Planverzeichnis „ (Ausgabe 2)“ hinter dem Namen eines Eintrags; ohne Index leer. */
const indexZusatz = (d: Pick<PlanDocument, 'kind' | 'index'>) => (d.index.trim() ? ` (${INDEX_LABEL[d.kind]} ${d.index.trim()})` : '');

/**
 * {{plan.bezeichnung}}: „Plancodierung – Titel (Index C)“, beim Planverzeichnis
 * „(Ausgabe 2)“ – ohne Nummer oder Titel ohne Strich, ohne Index ohne Klammer.
 */
export function planBezeichnung(doc: Pick<PlanDocument, 'kind' | 'nummer' | 'titel' | 'index'> | undefined): string {
  if (!doc) return '';
  return ([doc.nummer.trim(), doc.titel.trim()].filter(Boolean).join(' – ') + indexZusatz(doc)).trim();
}

/** Eine Zeile der Liste: „• Plancodierung – Titel (Index C): Schritt, Soll 14.03.2026 (3 Arbeitstage überfällig)“ – ohne vollen Arbeitstag „(überfällig seit 14.03.2026)“, siehe relativText. */
function listenZeile(
  posten: { step: RunStep; doc: Pick<PlanDocument, 'kind' | 'nummer' | 'titel' | 'index'> | undefined },
  rahmen: Zeitrahmen,
): string {
  const { step, doc } = posten;
  const plan = planBezeichnung(doc);
  const ueber = step.sollDatum && diffDays(today(), step.sollDatum) < 0 ? ` (${relativText(step.sollDatum, rahmen)})` : '';
  return `• ${plan ? `${plan}: ` : ''}${step.name}, Soll ${formatDate(step.sollDatum)}${ueber}`;
}

/**
 * Liste der Pläne mit Schritt und Soll – frühestes Soll zuerst (Platzhalter
 * {{liste}}). Die Schritte stammen aus einem Projekt; die Projektnummer steht
 * im Satz und im Betreff, nicht vor jeder Zeile.
 */
export function sammelListe(posten: SammelPosten[], data: Pick<AppData, 'documents' | 'projects'>): string {
  return [...posten]
    .sort((a, b) => (a.step.sollDatum ?? '9999').localeCompare(b.step.sollDatum ?? '9999'))
    .map(({ run, step }) => {
      const rahmen = zeitrahmen(data.projects.find((p) => p.id === run.projectId));
      const doc = data.documents.find((d) => d.id === run.documentId);
      return listenZeile({ step, doc }, rahmen);
    })
    .join('\n');
}

/** {{projekte}}: „im Projekt „Name“ (Nummer)“ – ohne Nummer nur mit dem Namen. */
export function projekteText(project: Pick<Project, 'name' | 'nummer'>): string {
  return `im Projekt „${project.name}“${project.nummer ? ` (${project.nummer})` : ''}`;
}

/** Nennt die Vorlage alle Pläne einer E-Mail – mit {{liste}} oder {{versandliste}}? Sonst ist sie für einen Plan geschrieben. */
export const nenntAllePlaene = (vorlage: Pick<EmailTemplate, 'text'>): boolean =>
  /\{\{\s*(?:liste|versandliste)\s*\}\}/.test(vorlage.text);

/** Hinweis der E-Mail-Dialoge, wenn eine Vorlage für einen Plan mehrere Pläne umfasst; sonst null. */
export function einzelplanHinweis(vorlage: EmailTemplate, posten: Pick<SammelPosten, 'run'>[]): string | null {
  if (nenntAllePlaene(vorlage) || new Set(posten.map((p) => p.run.id)).size < 2) return null;
  return `Die Vorlage „${vorlage.name}“ ist für einen einzelnen Plan geschrieben: Betreff und Text nennen nur den mit dem frühesten Soll, alle Pläne stehen erst in der angehängten Liste. Für mehrere Pläne passt eine Vorlage, die alle nennt, etwa ${vorlage.anlass === 'ueberfaellig' ? '„Sammelmahnung“' : '„Sammelerinnerung“ oder „Versand“'}.`;
}

/**
 * Sammel-E-Mail an eine Person über ihre anstehenden Schritte eines Projekts –
 * eine E-Mail umfasst stets genau ein Projekt mit dessen Absender und Angaben
 * (SammelErinnern bildet je Projekt und E-Mail-Adresse eine; „Erinnern …“ in
 * der Fristenliste geht nur für Schritte eines Projekts). Einzelwerte (Projekt,
 * Plan, Schritt, Soll, Absender …) stammen vom dringlichsten Posten; {{liste}}
 * nennt alle, {{versandliste}} ebenso nach Planpaketen. Enthält die Vorlage
 * keinen der beiden Platzhalter, wird {{liste}} angehängt.
 * `zuLang`: die mailto-Verknüpfung überschreitet MAILTO_GRENZE.
 */
export function sammelMailVorbereiten(
  template: EmailTemplate,
  ctx: { contact: Contact | null; posten: SammelPosten[]; data: AppData },
): VorbereiteteMail & { zuLang: boolean } {
  const sortiert = [...ctx.posten].sort((a, b) => (a.step.sollDatum ?? '9999').localeCompare(b.step.sollDatum ?? '9999'));
  const erster = sortiert[0];
  const project = erster ? ctx.data.projects.find((p) => p.id === erster.run.projectId) : undefined;
  const werte =
    erster && project
      ? werteFuerKontext({ project, run: erster.run, step: erster.step, contact: ctx.contact, data: ctx.data })
      : {};
  const alle = {
    ...werte,
    liste: sammelListe(ctx.posten, ctx.data),
    anzahl: String(ctx.posten.length),
    versandliste: versandListe(
      ctx.posten.map((p) => p.run.documentId),
      ctx.data.documents,
    ),
  };
  const betreff = fuelleVorlage(template.betreff, alle);
  // Die Versandmail bringt mit {{versandliste}} ihre eigene Liste mit
  const vorlagenText = nenntAllePlaene(template) ? template.text : `${template.text}\n\n{{liste}}`;
  const text = fuelleVorlage(vorlagenText, alle);
  const an = ctx.contact?.email ?? '';
  return { an, betreff, text, ...mailLinks(an, betreff, text) };
}

const mitListe = (v: Pick<EmailTemplate, 'text'>): boolean => /\{\{\s*liste\s*\}\}/.test(v.text);

/**
 * Vorlage für mehrere Schritte ohne Bezug auf Überfälliges („E-Mail senden“):
 * die erste mit {{liste}}, die keine Mahnung ist – sonst träte die
 * Sammelmahnung an die Stelle einer gelöschten Sammelerinnerung.
 */
export const listenVorlage = (vorlagen: EmailTemplate[]): EmailTemplate | undefined =>
  vorlagen.find((v) => mitListe(v) && v.anlass !== 'ueberfaellig');

/**
 * Vorwahl beim Sammel-Erinnern, je Person: mit Überfälligem die erste Mahnung mit
 * {{liste}} (mitgeliefert „Sammelmahnung“), sonst die Sammelerinnerung – fehlt
 * sie, die zur Lage passende Vorlage.
 */
export function sammelVorlageVorschlagen(vorlagen: EmailTemplate[], ueberfaellig: boolean): EmailTemplate | undefined {
  return (
    (ueberfaellig ? vorlagen.find((v) => v.anlass === 'ueberfaellig' && mitListe(v)) : undefined) ??
    vorlagen.find((v) => v.id === 'mail-sammel') ??
    vorlageVorschlagen(vorlagen, ueberfaellig)
  );
}

/**
 * Wählt die zum Ampelstatus passende Vorlage vor – unter den Mahnungen zuerst
 * eine für den einzelnen Schritt, die Sammelmahnung ({{liste}}) nur, wenn es keine andere gibt.
 */
export function vorlageVorschlagen(
  templates: EmailTemplate[],
  ueberfaellig: boolean,
): EmailTemplate | undefined {
  const anlass = ueberfaellig ? 'ueberfaellig' : 'erinnerung';
  const passende = templates.filter((t) => t.anlass === anlass);
  return (ueberfaellig ? passende.find((t) => !mitListe(t)) : undefined) ?? passende[0] ?? templates[0];
}

/* ------------------------------------------------------------------ */
/* Versandmail                                                         */
/* ------------------------------------------------------------------ */

/** Steht wörtlich in der Vorlage „Versand“; vor dem Absenden von Hand ersetzen. */
export const ORDNERNAME_PLATZHALTER = 'ORDNERNAME EINFÜGEN';
/** SharePoint-Link, wie ihn die E-Mail nennt: als Webadresse, sonst wie eingetragen. */
const linkText = (eintrag: string | undefined) => webAdresse(eintrag ?? '') ?? (eintrag ?? '').trim();

export const FEHLT_EINGANG = '[SharePoint-Link Eingang fehlt]';
export const FEHLT_AUSGANG = '[SharePoint-Link Ausgang fehlt]';
export const FEHLT_ANLIEGEN = '[Anliegen fehlt]';
/** {{ausloeser.schritt}}, wenn keine Entscheidung zu dem Schritt geführt hat (siehe ausloeserVon). */
export const FEHLT_AUSLOESER = '[Auslöser fehlt]';
/** {{freigabe.nr}}, wenn im Planlauf keine Freigabe-Nr. erfasst ist (siehe freigabeNummer). */
export const FEHLT_FREIGABE = '[Freigabe-Nr. fehlt]';
/** {{freigabe.datum}}, wenn es keinen Schritt mit Freigabe-Nr. gibt (siehe freigabeDatum). */
export const FEHLT_FREIGABEDATUM = '[Freigabedatum fehlt]';

/** Lücken im Text („[… fehlt]“) – der Dialog weist darauf hin. */
export function fehlendeAngaben(text: string): string[] {
  return [...new Set(text.match(/\[[^\]\n]+ fehlt\]/g) ?? [])];
}

function anliegenText(anliegen: VersandAnliegen | null): string {
  return anliegen ? VERSAND_ANLIEGEN_LABEL[anliegen] : FEHLT_ANLIEGEN;
}

/**
 * Der Versandschritt, nach dem ein Schritt ansteht: ein Vorgänger im Verlauf
 * (siehe Verlauf.vorgaenger) mit Anliegen. Sein Anliegen steht in der Mail an
 * die für den Schritt zuständige Person.
 */
export function versandSchrittVor(run: Pick<PlanRun, 'steps'>, stepId: ID): RunStep | undefined {
  const verlauf = verfolgen(run.steps);
  for (const id of verlauf.vorgaenger.get(stepId) ?? []) {
    const s = run.steps.find((x) => x.id === id);
    if (s?.versandAnliegen) return s;
  }
  return undefined;
}

/**
 * Ist die Versandmail an die Person, die für den Schritt zuständig ist, schon
 * vorbereitet („Versandmail …“)? Vermerkt wird sie am Versandschritt davor
 * (versandSchrittVor, siehe versandPosten) – gezählt wird dort ein Vermerk aus
 * dessen jetzigem Durchlauf an genau diese Person. Ist sie auch für den
 * Versandschritt selbst zuständig, wäre ein solcher Vermerk eine Erinnerung an
 * ihn; dann gilt die Versandmail als nicht vorbereitet. „E-Mail senden“
 * schlägt eine vorbereitete nicht noch einmal vor (mailVorschlaege).
 */
export function versandmailVorbereitet(run: Pick<PlanRun, 'steps'>, step: Pick<RunStep, 'id' | 'contactId'>): boolean {
  const versand = versandSchrittVor(run, step.id);
  if (!versand || !step.contactId || step.contactId === versand.contactId) return false;
  return (versand.erinnerungen ?? []).some((e) => e.contactId === step.contactId && e.durchlauf === versand.durchlauf);
}

/** Ein Plan in einer Sammel-Versandmail. */
export interface VersandPosten {
  run: PlanRun;
  /** Schritt der Empfängerin bzw. des Empfängers – nach dem Versandschritt. */
  step: RunStep;
  /** Der anstehende Schritt, an dem die vorbereitete Mail vermerkt wird. */
  vermerk: RunStep;
  anliegen: VersandAnliegen;
}

/**
 * Versandmails eines laufenden Planlaufs: Steht ein Versandschritt an (etwa
 * „PLM an BVB zur Freigabe“), gilt die Mail den Zuständigen der Schritte
 * danach (bei einem Block allen Zweiganfängen); steht ein Schritt direkt nach
 * einem erledigten Versandschritt an, gilt sie dessen Zuständigen. Vermerkt
 * wird jeweils am anstehenden Schritt.
 */
export function versandPosten(run: PlanRun): VersandPosten[] {
  if (run.status !== 'laufend') return [];
  const verlauf = verfolgen(run.steps);
  const ergebnis: VersandPosten[] = [];
  for (const anstehend of aktuelleSchritte(run)) {
    if (anstehend.versandAnliegen) {
      for (const [id, vor] of verlauf.vorgaenger) {
        const step = run.steps.find((s) => s.id === id);
        if (step && vor.includes(anstehend.id)) {
          ergebnis.push({ run, step, vermerk: anstehend, anliegen: anstehend.versandAnliegen });
        }
      }
      continue;
    }
    const versand = versandSchrittVor(run, anstehend.id);
    if (versand?.versandAnliegen) ergebnis.push({ run, step: anstehend, vermerk: anstehend, anliegen: versand.versandAnliegen });
  }
  return ergebnis;
}

const planName = (d: Pick<PlanDocument, 'nummer' | 'titel'>) => [d.nummer.trim(), d.titel.trim()].filter(Boolean).join(' ');
/** Eine Unterlage der Versandliste: „Codierung Titel (Index C)“. */
const unterlage = (d: PlanDocument) => planName(d) + indexZusatz(d);
const nachNummer = (a: PlanDocument, b: PlanDocument) => a.nummer.localeCompare(b.nummer, 'de', { numeric: true });

/**
 * Liste der Unterlagen für die Versandmail ({{versandliste}}): je Planpaket
 * „<Paket>:“ und darunter „* <Codierung> <Titel> (Index C)“, Planverzeichnisse mit
 * „(Ausgabe 2)“ und ihren mitlaufenden Plänen eingerückt („  – …“). Ohne Paket: ein einzelner Plan
 * steht mit seinem Namen als Überschrift, sonst gesammelt unter „Ohne
 * Planpaket:“. Gruppen durch eine Leerzeile getrennt.
 */
export function versandListe(documentIds: ID[], documents: PlanDocument[]): string {
  const docs = [...new Set(documentIds)]
    .map((id) => documents.find((d) => d.id === id))
    .filter((d): d is PlanDocument => Boolean(d));
  const gruppen = new Map<ID | null, PlanDocument[]>();
  for (const d of docs) {
    const paket = paketVon(documents, d);
    gruppen.set(paket, [...(gruppen.get(paket) ?? []), d]);
  }
  const zeilen = (liste: PlanDocument[]) =>
    [...liste].sort(nachNummer).flatMap((d) => [
      `* ${unterlage(d)}`,
      ...(d.kind === 'verzeichnis' ? mitlaufendePlaene(documents, d.id).sort(nachNummer).map((p) => `  – ${unterlage(p)}`) : []),
    ]);
  const pakete = [...gruppen.entries()]
    .filter(([id]) => id !== null)
    .map(([id, liste]) => {
      const paket = documents.find((d) => d.id === id);
      return { titel: paket ? planName(paket) : 'Planpaket', liste };
    })
    .sort((a, b) => a.titel.localeCompare(b.titel, 'de', { numeric: true }));
  const bloecke = pakete.map((p) => [`${p.titel}:`, ...zeilen(p.liste)].join('\n'));
  const ohne = gruppen.get(null) ?? [];
  if (ohne.length === 1 && ohne[0].kind === 'plan') bloecke.push(unterlage(ohne[0]));
  else if (ohne.length > 0) bloecke.push(['Ohne Planpaket:', ...zeilen(ohne)].join('\n'));
  return bloecke.join('\n\n');
}

const htmlEscape = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Eine Zeile als HTML: Links als Links, ORDNERNAME EINFÜGEN und fehlende Angaben rot und fett. */
function zeileHtml(zeile: string): string {
  return htmlEscape(zeile)
    .replace(/https?:\/\/[^\s<>"]+/g, (url) => `<a href="${url}">${url}</a>`)
    .replace(
      new RegExp(`${ORDNERNAME_PLATZHALTER}|\\[[^\\]]+ fehlt\\]`, 'g'),
      (t) => `<strong style="color:#c00000">${t}</strong>`,
    );
}

/**
 * Formatierte Fassung eines Mailtexts für die Vorschau im Vorlagen-Editor: Absätze,
 * Zeilen mit „* “ als Aufzählung (eingerückte „– “-Zeilen darunter), die
 * Zeile davor mit Doppelpunkt fett, Links anklickbar, „ORDNERNAME EINFÜGEN“
 * rot und fett.
 */
export function mailHtml(text: string): string {
  const absaetze = text.replace(/\r\n/g, '\n').split(/\n\s*\n/);
  const teile = absaetze.map((absatz) => {
    const zeilen = absatz.split('\n');
    const html: string[] = [];
    let i = 0;
    while (i < zeilen.length) {
      const z = zeilen[i];
      if (/^\* /.test(z)) {
        const punkte: string[] = [];
        while (i < zeilen.length && /^\* /.test(zeilen[i])) {
          let punkt = `<li>${zeileHtml(zeilen[i].slice(2))}`;
          i++;
          // Eingerückte „– “-Zeilen gehören zum Punkt davor
          const unter: string[] = [];
          while (i < zeilen.length && /^\s+– /.test(zeilen[i])) {
            unter.push(`<li>${zeileHtml(zeilen[i].replace(/^\s+– /, ''))}</li>`);
            i++;
          }
          if (unter.length > 0) punkt += `<ul style="margin:0;list-style-type:circle">${unter.join('')}</ul>`;
          punkte.push(`${punkt}</li>`);
        }
        html.push(`<ul style="margin:0">${punkte.join('')}</ul>`);
        continue;
      }
      const ueberschrift = /:\s*$/.test(z) && /^\* /.test(zeilen[i + 1] ?? '');
      html.push(ueberschrift ? `<strong>${zeileHtml(z)}</strong>` : zeileHtml(z));
      i++;
    }
    // Zeilen eines Absatzes mit <br>, Listen ohne zusätzlichen Umbruch
    const inhalt = html.reduce(
      (acc, h, k) => (k === 0 ? h : /^<ul/.test(h) || /^<ul/.test(html[k - 1]) ? acc + h : `${acc}<br>${h}`),
      '',
    );
    return `<div style="margin:0 0 11pt 0">${inhalt}</div>`;
  });
  return `<div style="font-family:Calibri,Arial,sans-serif;font-size:11pt">${teile.join('')}</div>`;
}
