/**
 * Änderungen am Bestand als reine Funktionen – der Store (store/store.tsx)
 * ruft sie innerhalb von `mutate` mit dem jeweils aktuellen Stand auf. So
 * rechnen auch Sammelaktionen und mehrere Aufrufe hintereinander nie mit einer
 * veralteten Kopie.
 */
import { today } from '../../../shared/dates';
import { aktuelleSchritte, istErledigt } from './ablauf';
import { aenderungenAufLauf, schrittStatusSetzen, type Abschluss } from './abschluss';
import {
  eigeneKontakteSichern,
  ersterSchrittOffen,
  kontaktName,
  laufUebernehmen,
  planlaufName,
  recalcRun,
  rolleFuerSchritt,
  zustaendigeRolle,
  zustaendigkeitenNachziehen,
  type AbschlussKontext,
} from './engine';
import { FUNKTIONSWECHSEL_ANFANG, funktionswechselText, protokollNachziehen } from './protokoll';
import { funktionenNachziehen } from './pflichtenheft';
import { basisVerlegen, eingangSollDesBasisplans } from './simulation';
import {
  funktionsName,
  hatEigenenPlanlauf,
  istAktuellerLauf,
  type Antwort,
  type AppData,
  type ID,
  type ISODate,
  type Loeschvermerk,
  type MailRegel,
  type PlanDocument,
  type PlanRun,
  type ProcessTemplate,
  type Project,
  type ProtokollEintrag,
  type Role,
  type RunStep,
  type StandardRolle,
  type Zuordnung,
} from './types';
import { standUmbenennen } from './workflowStand';

/** Wer wann eine Änderung vornimmt. */
export interface Vorgang {
  /** ISO-Zeitstempel. */
  zeitpunkt: string;
  bearbeiter: string;
  heute?: ISODate;
}

/** Funktionen, Kontakte, Gewerk und Bearbeiter für die Momentaufnahme beim Abschluss eines Schritts. */
export function kontextFuer(daten: AppData, run: Pick<PlanRun, 'projectId' | 'documentId'>): AbschlussKontext {
  return {
    rollen: daten.roles.filter((r) => r.projectId === run.projectId),
    kontakte: daten.contacts.filter((c) => c.projectId === run.projectId),
    gewerk: daten.documents.find((d) => d.id === run.documentId)?.gewerk ?? '',
    bearbeiter: daten.bearbeiter?.name ?? '',
  };
}

/** Rechnet einen Lauf mit den Einstellungen seines Projekts und seinem Eintrag neu. */
export function laufRechnen(daten: AppData, run: PlanRun, heute?: ISODate): PlanRun {
  return recalcRun(
    run,
    daten.projects.find((p) => p.id === run.projectId),
    daten.documents.find((d) => d.id === run.documentId),
    heute ?? today(),
  );
}

/** Ersetzt einen Lauf (Rückgabe von `fn`); unbekannte Läufe bleiben, wie sie sind. */
export function laufAendern(daten: AppData, runId: ID, fn: (run: PlanRun) => PlanRun): AppData {
  let geaendert = false;
  const runs = daten.runs.map((r) => {
    if (r.id !== runId) return r;
    const neu = fn(r);
    if (neu !== r) geaendert = true;
    return neu;
  });
  return geaendert ? { ...daten, runs } : daten;
}

/* ------------------------------------------------------------------ */
/* Eine Änderung anwenden (Kern von mutate im Store)                   */
/* ------------------------------------------------------------------ */

/**
 * Wendet eine Aktion an und zieht alles Abgeleitete nach: die eigene Person
 * in ihren markierten Projekten, Zuständigkeiten aus der Besetzung, die freien
 * Tage beendeter Läufe (`freieTageFesthalten`), den Basisplan bei einem
 * erstmals nachgetragenen Eingang Soll (`basisNachtragen`), Termine aller
 * Läufe, das Änderungsprotokoll der Läufe und den Änderungszeitpunkt geänderter
 * Objekte. `protokoll: false` (Ersetzen, Zurücksetzen, Abgleich) lässt Protokoll
 * und Änderungszeitpunkte aus. Liefert `alt`, wenn die Aktion nichts ändert.
 */
export function bestandAendern(
  alt: AppData,
  fn: (d: AppData, vorgang: Vorgang) => AppData,
  optionen: { zeitpunkt: string; heute: ISODate; protokoll?: boolean },
  neueId: (prefix: string) => ID,
): AppData {
  const { zeitpunkt, heute } = optionen;
  const roh = fn(alt, { zeitpunkt, heute, bearbeiter: alt.bearbeiter?.name ?? '' });
  if (roh === alt) return alt;
  const neu = zustaendigkeitenNachziehen(eigeneKontakteSichern(roh, neueId));
  // Vor dem Rechnen: Ein eben beendeter Lauf rechnet schon mit den festgehaltenen freien Tagen
  const fest = freieTageFesthalten(neu, alt);
  const gerechnet: AppData = { ...fest, runs: fest.runs.map((r) => laufRechnen(fest, basisNachtragen(fest, r), heute)) };
  if (optionen.protokoll === false) return gerechnet;
  const mitProtokoll = protokollNachziehen(alt, gerechnet, gerechnet.bearbeiter?.name ?? '', zeitpunkt);
  return geaendertAmSetzen(alt, mitProtokoll, zeitpunkt);
}

/* ------------------------------------------------------------------ */
/* Freie Tage beendeter Läufe                                          */
/* ------------------------------------------------------------------ */

/**
 * Hält die freien Tage des Projekts an jedem beendeten Lauf fest
 * (`PlanRun.freieTageFest`: abgeschlossen, abgebrochen oder durch einen neuen
 * Index ersetzt) – sein Terminnachweis bleibt, wie er endete, auch wenn sich
 * die freien Tage danach ändern. Schon Festgehaltenes bleibt; läuft der Lauf
 * wieder (Wieder öffnen), entfällt es, und es gelten wieder die des Projekts.
 *
 * Festgehalten wird der Stand `vorher` – der Bestand vor der Änderung: Endet
 * ein Lauf in demselben Schritt, in dem sich die freien Tage ändern (Abgleich
 * mit einer Sicherung), gelten für ihn die bisherigen. Nur ein Projekt, das es
 * dort nicht gab, zählt mit seinen eigenen.
 *
 * Zustandsbasiert statt an jeder Stelle, die einen Lauf beendet: in jedem
 * `bestandAendern` und beim Laden (`durchrechnen` in store/storage.ts) – ohne
 * das Laden hielte ein vorhandener Lauf erst mit der ersten Änderung fest, und
 * die kann gerade die der freien Tage sein.
 */
export function freieTageFesthalten(daten: AppData, vorher: Pick<AppData, 'projects'> = daten): AppData {
  let geaendert = false;
  const runs = daten.runs.map((r) => {
    const beendet = r.status !== 'laufend' || Boolean(r.ersetztDurch);
    if (beendet === Boolean(r.freieTageFest)) return r;
    if (!beendet) {
      geaendert = true;
      const { freieTageFest: _entfaellt, ...lauf } = r;
      return lauf;
    }
    const projekt = [vorher, daten].map((d) => d.projects.find((p) => p.id === r.projectId)).find(Boolean);
    if (!projekt) return r;
    geaendert = true;
    return { ...r, freieTageFest: projekt.settings.feiertage ?? [] };
  });
  return geaendert ? { ...daten, runs } : daten;
}

/* ------------------------------------------------------------------ */
/* Basisplan und Eingang Soll                                          */
/* ------------------------------------------------------------------ */

/**
 * Erstmals nachgetragenes Eingang Soll: Hat ein aktueller Lauf einen Basisplan
 * ohne Eingang Soll (Beginn am Start) und hat sein Eintrag jetzt eines,
 * während der erste Schritt im ersten Durchlauf noch offen ist, wird der
 * Basisplan auf dieses Datum gelegt (`basisVerlegen` – Fristen, Festlegung und
 * Grund bleiben). Das ist keine Verschiebung und erzeugt keinen Posten. Jede
 * weitere Änderung eines vorhandenen Eingang Soll verschiebt den Basisplan
 * nicht – sie steht im Terminnachweis als „Eingang Soll gegenüber dem
 * Basisplan verschoben“; neu festgelegt wird er nur mit „Basis neu
 * festlegen …“. Zustandsbasiert (in jedem `bestandAendern`), damit
 * Eintragsdialog, Import und Sammelaktion gleich wirken.
 */
export function basisNachtragen(daten: AppData, run: PlanRun): PlanRun {
  if (!run.basis || !istAktuellerLauf(run) || eingangSollDesBasisplans(run.basis, run) !== null) return run;
  const doc = daten.documents.find((d) => d.id === run.documentId);
  if (!doc?.eingangSoll || !ersterSchrittOffen(run)) return run;
  const feiertage = daten.projects.find((p) => p.id === run.projectId)?.settings.feiertage ?? [];
  const basis = basisVerlegen(run.basis, run, doc.eingangSoll, feiertage);
  return basis === run.basis ? run : { ...run, basis };
}

/**
 * Eingang Soll und Basisplan eines Plans, der den Lauf seines Verzeichnisses
 * übernimmt (`laufUebernehmen` – „Aus dem Verzeichnislauf herauslösen …“,
 * „Alle Pläne einzeln weiterführen …“, Verzeichnis löschen):
 * * Hat der Plan ein eigenes Eingang Soll und ist der erste Schritt des
 *   übernommenen Laufs im ersten Durchlauf noch offen, beginnt sein Basisplan
 *   an diesem Datum (`basisVerlegen`) – kein Posten „Eingang Soll gegenüber
 *   dem Basisplan verschoben“.
 * * Sonst (kein eigenes Eingang Soll oder Eingang schon erledigt) erhält der
 *   Plan das Eingang Soll des Verzeichnisses; der Basisplan läuft unverändert
 *   weiter.
 */
export function herausgeloesterPlan<L extends Pick<PlanRun, 'start' | 'steps' | 'basis'>>(
  plan: PlanDocument,
  verzeichnis: Pick<PlanDocument, 'eingangSoll'> | undefined,
  lauf: L,
  feiertage: ISODate[],
): { plan: PlanDocument; lauf: L } {
  if (plan.eingangSoll && ersterSchrittOffen(lauf)) {
    return lauf.basis ? { plan, lauf: { ...lauf, basis: basisVerlegen(lauf.basis, lauf, plan.eingangSoll, feiertage) } } : { plan, lauf };
  }
  const eingangSoll = verzeichnis?.eingangSoll ?? null;
  return { plan: plan.eingangSoll === eingangSoll ? plan : { ...plan, eingangSoll }, lauf };
}

/* ------------------------------------------------------------------ */
/* Änderungszeitpunkt                                                  */
/* ------------------------------------------------------------------ */

function stempeln<T extends { id: ID; geaendertAm?: string }>(alt: T[], neu: T[], zeitpunkt: string): T[] {
  if (alt === neu) return neu;
  const vorher = new Map(alt.map((x) => [x.id, x]));
  let geaendert = false;
  const liste = neu.map((x) => {
    if (vorher.get(x.id) === x || x.geaendertAm === zeitpunkt) return x;
    geaendert = true;
    return { ...x, geaendertAm: zeitpunkt };
  });
  return geaendert ? liste : neu;
}

/**
 * Setzt `geaendertAm` an Projekten, Einträgen, Kontakten, Funktionen und
 * Workflows, deren Objekt sich gegenüber `alt` geändert hat (Vergleich der
 * Referenz – unveränderte Objekte behalten ihre Referenz).
 */
export function geaendertAmSetzen(alt: AppData, neu: AppData, zeitpunkt: string): AppData {
  if (alt === neu) return neu;
  const projects = stempeln(alt.projects, neu.projects, zeitpunkt);
  const documents = stempeln(alt.documents, neu.documents, zeitpunkt);
  const contacts = stempeln(alt.contacts, neu.contacts, zeitpunkt);
  const roles = stempeln(alt.roles, neu.roles, zeitpunkt);
  const templates = stempeln(alt.templates, neu.templates, zeitpunkt);
  if (
    projects === neu.projects &&
    documents === neu.documents &&
    contacts === neu.contacts &&
    roles === neu.roles &&
    templates === neu.templates
  ) {
    return neu;
  }
  return { ...neu, projects, documents, contacts, roles, templates };
}

/**
 * Zeitpunkt der jüngsten Änderung in einem Bestand – aus den Angaben an seinen
 * Objekten, den Änderungsprotokollen, den vorbereiteten E-Mails und den
 * Löschvermerken; null, wenn nichts einen Zeitpunkt trägt. Die Vorgeschichte der
 * Demodaten zählt nicht (volle Stunden, `zeitpunktAm` in domain/seed.ts – was
 * jemand ändert, trägt Millisekunden): Unberührt sind sie nicht „neuer“ als
 * eine Sicherung.
 */
export function letzteAenderung(d: AppData): string | null {
  let juengste: string | null = null;
  const pruefen = (wert: string | null | undefined) => {
    if (wert && !wert.endsWith(':00:00.000Z') && (juengste === null || wert > juengste)) juengste = wert;
  };
  for (const liste of [d.projects, d.documents, d.contacts, d.roles, d.templates]) for (const x of liste) pruefen(x.geaendertAm);
  for (const r of d.runs) {
    r.protokoll.forEach((p) => pruefen(p.zeitpunkt));
    r.steps.forEach((s) => s.erinnerungen.forEach((e) => pruefen(e.zeitpunkt)));
  }
  d.geloescht.forEach((g) => pruefen(g.am));
  return juengste;
}

/**
 * Welche Projekte des Bestands „Alles ersetzen“ nicht wiederbringt. Jedes der
 * Sicherung steht für höchstens eines des Bestands: zuerst das mit derselben
 * Kennung, dann – von einem anderen Gerät oder umbenannt – eines gleicher Nummer
 * und Bezeichnung, zuletzt laut Projektnummer (ohne Nummer laut Bezeichnung) wie
 * im Projektregister. Von zwei Projekten gleicher Nummer, etwa einer Kopie, wird
 * so genannt, was fehlt.
 */
export function entfallendeProjekte(bestand: Project[], sicherung: Project[]): Project[] {
  const gleich = (x: string) => x.trim().toLowerCase();
  const merkmale: ((p: Project) => string)[] = [
    (p) => p.id,
    (p) => JSON.stringify([gleich(p.nummer), gleich(p.name)]),
    (p) => (gleich(p.nummer) ? `nr:${gleich(p.nummer)}` : `name:${gleich(p.name)}`),
  ];
  let offen = bestand;
  let uebrig = sicherung;
  for (const merkmal of merkmale) {
    offen = offen.filter((p) => {
      const i = uebrig.findIndex((s) => merkmal(s) === merkmal(p));
      if (i < 0) return true;
      uebrig = uebrig.filter((_, k) => k !== i);
      return false;
    });
  }
  return offen;
}

/* ------------------------------------------------------------------ */
/* Löschen mit Vermerk                                                 */
/* ------------------------------------------------------------------ */

/** Ein Löschvermerk (für den Abgleich mit Sicherungen). */
export function loeschvermerk(
  art: Loeschvermerk['art'],
  id: ID,
  projectId: ID | null,
  bezeichnung: string,
  vorgang: Vorgang,
): Loeschvermerk {
  return { id, art, projectId, bezeichnung, am: vorgang.zeitpunkt, bearbeiter: vorgang.bearbeiter };
}

const eintragName = (d: Pick<PlanDocument, 'nummer' | 'titel'>) => [d.nummer, d.titel].filter(Boolean).join(' – ');

/** Vermerke für gelöschte Läufe. */
function laufVermerke(runs: PlanRun[], vorgang: Vorgang): Loeschvermerk[] {
  return runs.map((r) => loeschvermerk('lauf', r.id, r.projectId, r.name, vorgang));
}

/**
 * Löscht ein Projekt samt Funktionen, Kontakten, Einträgen, Planläufen und
 * Projekt-Workflows – mit einem Löschvermerk für jedes Element.
 */
export function projektLoeschen(daten: AppData, id: ID, vorgang: Vorgang): AppData {
  const projekt = daten.projects.find((p) => p.id === id);
  if (!projekt) return daten;
  const imProjekt = <T extends { projectId: ID | null }>(x: T) => x.projectId === id;
  const vermerke: Loeschvermerk[] = [
    loeschvermerk('projekt', id, id, [projekt.nummer, projekt.name].filter(Boolean).join(' '), vorgang),
    ...daten.roles.filter(imProjekt).map((r) => loeschvermerk('funktion', r.id, id, funktionsName(r), vorgang)),
    ...daten.contacts.filter(imProjekt).map((c) => loeschvermerk('kontakt', c.id, id, kontaktName(c), vorgang)),
    ...daten.documents.filter(imProjekt).map((d) => loeschvermerk('eintrag', d.id, id, eintragName(d), vorgang)),
    ...laufVermerke(daten.runs.filter(imProjekt), vorgang),
    ...daten.templates.filter(imProjekt).map((t) => loeschvermerk('workflow', t.id, id, t.name, vorgang)),
  ];
  return {
    ...daten,
    projects: daten.projects.filter((p) => p.id !== id),
    roles: daten.roles.filter((r) => !imProjekt(r)),
    contacts: daten.contacts.filter((c) => !imProjekt(c)),
    documents: daten.documents.filter((d) => !imProjekt(d)),
    runs: daten.runs.filter((r) => !imProjekt(r)),
    templates: daten.templates.filter((t) => !imProjekt(t)),
    geloescht: [...(daten.geloescht ?? []), ...vermerke],
  };
}

/** Löscht ein Gewerk samt seiner Funktionen (Stammdaten und Projekte) und deren Besetzung. */
export function gewerkLoeschen(daten: AppData, name: string, vorgang: Vorgang): AppData {
  const gleich = (g: string | null) => (g ?? '').trim().toLowerCase() === name.trim().toLowerCase();
  const rollen = daten.roles.filter((r) => gleich(r.gewerk));
  const rollenIds = new Set(rollen.map((r) => r.id));
  const standard = daten.standardRollen.filter((r) => gleich(r.gewerk));
  const gewerk = daten.gewerke.find((g) => gleich(g));
  return {
    ...daten,
    gewerke: daten.gewerke.filter((g) => !gleich(g)),
    standardRollen: daten.standardRollen.filter((r) => !gleich(r.gewerk)),
    roles: daten.roles.filter((r) => !rollenIds.has(r.id)),
    contacts: daten.contacts.map((c) =>
      c.zuordnungen.some((z) => rollenIds.has(z.roleId))
        ? { ...c, zuordnungen: c.zuordnungen.filter((z) => !rollenIds.has(z.roleId)) }
        : c,
    ),
    geloescht: [
      ...(daten.geloescht ?? []),
      ...(gewerk ? [loeschvermerk('gewerk', gewerk, null, gewerk, vorgang)] : []),
      ...standard.map((r) => loeschvermerk('funktion', r.id, null, funktionsName(r), vorgang)),
      ...rollen.map((r) => loeschvermerk('funktion', r.id, r.projectId, funktionsName(r), vorgang)),
    ],
  };
}

/** Löscht eine Projektfunktion samt ihrer Besetzung. */
export function funktionLoeschen(daten: AppData, id: ID, vorgang: Vorgang): AppData {
  const rolle = daten.roles.find((r) => r.id === id);
  if (!rolle) return daten;
  return {
    ...daten,
    roles: daten.roles.filter((r) => r.id !== id),
    contacts: daten.contacts.map((c) =>
      c.zuordnungen.some((z) => z.roleId === id) ? { ...c, zuordnungen: c.zuordnungen.filter((z) => z.roleId !== id) } : c,
    ),
    geloescht: [...(daten.geloescht ?? []), loeschvermerk('funktion', id, rolle.projectId, funktionsName(rolle), vorgang)],
  };
}

/* ------------------------------------------------------------------ */
/* Funktionen ändern – Umbenennen zieht die Namensverweise mit         */
/* ------------------------------------------------------------------ */

const gleicherName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Wurde die Funktion umbenannt (nicht nur anders geschrieben)? Dann müssen ihre Namensverweise mit. */
const umbenannt = (alt: string, neu: string) => alt.trim() !== '' && neu.trim() !== '' && !gleicherName(alt, neu);

/**
 * Setzt in Schritten (Workflow wie Planlauf) die neue Bezeichnung einer
 * Funktion ein: am Schritt (`roleName`) und in seinen E-Mail-Regeln „an
 * Funktion“ – beide nennen die Funktion nur beim Namen. Ohne Treffer kommt
 * dieselbe Liste zurück (unveränderte Workflows behalten ihren Änderungszeitpunkt).
 */
function funktionInSchrittenUmbenennen<T extends { roleName: string; mails: MailRegel[]; antworten: Antwort[] }>(
  steps: T[],
  alt: string,
  neu: string,
): T[] {
  const trifft = (regeln: MailRegel[] | undefined) => (regeln ?? []).some((r) => gleicherName(r.roleName, alt));
  const regelnNeu = (regeln: MailRegel[]) =>
    trifft(regeln) ? regeln.map((r) => (gleicherName(r.roleName, alt) ? { ...r, roleName: neu } : r)) : regeln;
  let geaendert = false;
  const liste = steps.map((s) => {
    const amSchritt = gleicherName(s.roleName, alt);
    if (!amSchritt && !trifft(s.mails) && !s.antworten.some((a) => trifft(a.mails))) return s;
    geaendert = true;
    return {
      ...s,
      roleName: amSchritt ? neu : s.roleName,
      ...(trifft(s.mails) ? { mails: regelnNeu(s.mails) } : {}),
      antworten: s.antworten.map((a) => (trifft(a.mails) ? { ...a, mails: regelnNeu(a.mails) } : a)),
    };
  });
  return geaendert ? liste : steps;
}

/** Zieht eine Umbenennung am Workflow nach, den die Läufe beim Start festhielten – für die Workflows, die sie `betrifft`. */
function standMitziehen(d: AppData, alt: string, neu: string, betrifft: (t: ProcessTemplate) => boolean): AppData {
  const verweis = (name: string) => (gleicherName(name, alt) ? neu.trim() : name);
  const runs = standUmbenennen(d.runs, d.templates, (t) => (betrifft(t) ? verweis : null));
  return runs === d.runs ? d : { ...d, runs };
}

/**
 * Ändert eine Projektfunktion.
 *
 * * Wechselt ihr Gewerk, folgt das Gewerk an den Zuordnungen der Personen, die
 *   sie besetzen: Es spiegelt dort nur die Funktion, und ein stehengebliebenes
 *   Gewerk zöge beim Abgleich mit einer Sicherung ein Gewerk mit, das die
 *   Funktion nicht mehr führt.
 * * Wird sie umbenannt, ziehen die Schritte der Planläufe des Projekts mit, für
 *   die bisher genau diese Funktion galt (die besetzte des Gewerks ihres
 *   Eintrags, sonst die besetzte übergreifende – siehe zustaendigeRolle), samt
 *   ihren E-Mail-Regeln „an Funktion“: Schritte nennen die Funktion nur beim Namen
 *   und stünden sonst ohne zuständige Person da. Führt das Projekt die neue
 *   Bezeichnung im Gewerk eines Laufs schon, gilt dort danach die Funktion des
 *   Gewerks – die Schritte ziehen trotzdem mit und gehen an deren Person, wie
 *   die Schritte neuer Planläufe (die alte Bezeichnung gilt für sie nicht mehr).
 *   Wechselt die Funktion zugleich in ein anderes Gewerk, gilt sie für diese
 *   Läufe nicht mehr – ihre Schritte behalten die alte Bezeichnung. Die
 *   Workflows des Projekts ziehen mit, wenn im Projekt keine Funktion mehr die
 *   alte Bezeichnung trägt; führt sie ein anderes Gewerk weiter, bleibt sie
 *   dort stehen (Workflows unterscheiden keine Gewerke). Übergreifende
 *   Workflows bleiben unberührt. Mit einem Workflow zieht mit, was die daraus
 *   gestarteten Läufe von ihm festhielten (`standUmbenennen`). Auch das Pflichtenheft des Projekts zieht mit
 *   (`funktionenNachziehen` in pflichtenheft.ts).
 */
export function funktionAendern(daten: AppData, id: ID, patch: Partial<Role>): AppData {
  const alt = daten.roles.find((r) => r.id === id);
  if (!alt) return daten;
  const neu: Role = { ...alt, ...patch };
  let d: AppData = { ...daten, roles: daten.roles.map((r) => (r.id === id ? neu : r)) };

  const gewerkGewechselt = (neu.gewerk ?? null) !== (alt.gewerk ?? null);
  if (gewerkGewechselt) {
    const veraltet = (z: Zuordnung) => z.roleId === id && (z.gewerk ?? null) !== (neu.gewerk ?? null);
    d = {
      ...d,
      contacts: d.contacts.map((c) =>
        c.zuordnungen.some(veraltet)
          ? { ...c, zuordnungen: c.zuordnungen.map((z) => (veraltet(z) ? { ...z, gewerk: neu.gewerk } : z)) }
          : c,
      ),
    };
  }

  if (umbenannt(alt.name, neu.name)) {
    const vorher = daten.roles.filter((r) => r.projectId === alt.projectId);
    const nachher = d.roles.filter((r) => r.projectId === alt.projectId);
    const gewerkVon = new Map(daten.documents.map((x) => [x.id, x.gewerk]));
    // Die Besetzung ändert sich hier nicht – ein Gewerkwechsel zieht oben nur das Gewerk an den Zuordnungen mit
    const kontakte = daten.contacts.filter((c) => c.projectId === alt.projectId);
    const runs = d.runs.map((r) => {
      if (r.projectId !== alt.projectId) return r;
      const gewerk = gewerkVon.get(r.documentId) ?? '';
      // Nur wo die Funktion galt und unter dem neuen Namen weiter eine gilt: sie selbst oder – führt das
      // Projekt die Bezeichnung im Gewerk des Laufs schon – die des Gewerks. Wechselt sie zugleich das
      // Gewerk, verlässt sie diese Läufe.
      const danach = zustaendigeRolle(kontakte, nachher, neu.name, gewerk);
      if (zustaendigeRolle(kontakte, vorher, alt.name, gewerk)?.id !== id || !danach || (danach.id !== id && gewerkGewechselt)) return r;
      const steps = funktionInSchrittenUmbenennen(r.steps, alt.name, neu.name.trim());
      return steps === r.steps ? r : { ...r, steps };
    });
    const nochSoGenannt = d.roles.some((r) => r.projectId === alt.projectId && gleicherName(r.name, alt.name));
    const templates = nochSoGenannt
      ? d.templates
      : d.templates.map((t) => {
          if (t.projectId !== alt.projectId) return t;
          const steps = funktionInSchrittenUmbenennen(t.steps, alt.name, neu.name.trim());
          return steps === t.steps ? t : { ...t, steps };
        });
    if (runs.some((r, i) => r !== d.runs[i])) d = { ...d, runs };
    if (templates.some((t, i) => t !== d.templates[i])) d = { ...d, templates };
    // Der beim Start festgehaltene Workflow zieht mit, wo der Workflow selbst mitzieht (domain/workflowStand.ts)
    if (!nochSoGenannt) d = standMitziehen(d, alt.name, neu.name, (t) => t.projectId === alt.projectId);
    const projekt = d.projects.find((p) => p.id === alt.projectId);
    const pflichtenheft = projekt && funktionenNachziehen(daten, d, projekt);
    if (projekt && pflichtenheft !== projekt.pflichtenheft) {
      d = { ...d, projects: d.projects.map((p) => (p === projekt ? { ...p, pflichtenheft } : p)) };
    }
  }
  return d;
}

/**
 * Workflows, aus denen das Projekt Planläufe startet (übergreifende und eigene)
 * und die nach dem Umbenennen einer Projektfunktion weiter ihre alte Bezeichnung
 * nennen, obwohl das Projekt dafür keine Funktion mehr hat: Der nächste Planlauf
 * daraus stünde für diese Schritte ohne zuständige Person da, E-Mail-Regeln „an
 * Funktion“ ohne Empfänger. `funktionAendern` lässt die übergreifenden Workflows
 * bewusst stehen (sie gelten für alle Projekte) und die des Projekts, solange
 * ein anderes Gewerk die Bezeichnung weiterführt – die Oberfläche nennt die
 * Folge deshalb beim Speichern.
 *
 * `nachher` ist der Bestand nach `funktionAendern`, `alt` die Funktion davor.
 * Leer, wenn die Funktion nicht umbenannt wurde oder für ihr Gewerk weiter eine
 * Funktion der alten Bezeichnung gilt (etwa die übergreifende gleichen Namens).
 */
export function workflowsMitAlterBezeichnung(nachher: AppData, alt: Role): ProcessTemplate[] {
  const neu = nachher.roles.find((r) => r.id === alt.id);
  if (!neu || !umbenannt(alt.name, neu.name)) return [];
  const rollen = nachher.roles.filter((r) => r.projectId === alt.projectId);
  if (rolleFuerSchritt(rollen, alt.name, alt.gewerk ?? '')) return [];
  return nachher.templates.filter(
    (t) =>
      (t.projectId === null || t.projectId === alt.projectId) && t.steps.some((s) => gleicherName(s.roleName, alt.name)),
  );
}

/** Ein Eintrag im Änderungsprotokoll mit dem Lauf, in dem er steht. */
type LaufEintrag = { run: PlanRun; eintrag: ProtokollEintrag };

/**
 * Funktionswechsel aus den Änderungsprotokollen des Laufs und der früheren Läufe
 * desselben Eintrags, in zeitlicher Folge – nach „Neuer Index“ und Neustart beginnt ein Lauf mit leerem
 * Protokoll, seine Schritte tragen die Bezeichnungen des bisherigen.
 */
function funktionswechselMitVorgaengern(run: PlanRun, runs: PlanRun[]): LaufEintrag[] {
  const frueher = runs.slice(0, Math.max(0, runs.findIndex((r) => r.id === run.id)));
  return [...frueher.filter((r) => r.documentId === run.documentId), run]
    .flatMap((r) =>
      (r.protokoll ?? [])
        .filter((eintrag) => eintrag.text.startsWith(FUNKTIONSWECHSEL_ANFANG))
        .map((eintrag) => ({ run: r, eintrag })),
    )
    .sort((a, b) => a.eintrag.zeitpunkt.localeCompare(b.eintrag.zeitpunkt));
}

/**
 * Heutiger Name einer Funktion nach dem Änderungsprotokoll – die Umbenennungen
 * der Reihe nach verfolgt (A → B → C), ohne Umbenennung der Name selbst. Ein
 * Wechsel an einem abweichenden Schritt zählt nicht: Ihn hat jemand in „Schritt
 * anpassen“ gewählt. Der Sammeleintrag mehrerer Schritte entsteht nur beim
 * Umbenennen.
 */
function nameNachProtokoll(protokoll: LaufEintrag[], name: string): string {
  let heute = name;
  for (const { run, eintrag } of protokoll) {
    const schritt = eintrag.stepId ? run.steps.find((s) => s.id === eintrag.stepId) : undefined;
    if (eintrag.stepId && (!schritt || schritt.abweichung)) continue;
    const stellen = schritt ? [schritt.name] : run.steps.map((_, i) => i + 1);
    // Der Text bis zum neuen Namen steht fest – was folgt, ist der neue Name
    const anfang = stellen
      .map((x) => funktionswechselText(x, heute, ''))
      .find((t) => eintrag.text.toLowerCase().startsWith(t.toLowerCase()));
    if (anfang) heute = eintrag.text.slice(anfang.length);
  }
  return heute;
}

/**
 * Der Schritt des Laufs zu einem des Workflows: gleiche Bezeichnung, bei
 * mehreren der an derselben Stelle – „Prüfung der Nachreichung“ gibt es je
 * Prüfer, mit verschiedenen Funktionen. Ein abweichender Schritt belegt nichts.
 */
function gegenstueck(vorlage: ProcessTemplate, i: number, run: PlanRun): RunStep | undefined {
  const name = vorlage.steps[i].name;
  const davor = vorlage.steps.slice(0, i).filter((s) => gleicherName(s.name, name)).length;
  const schritt = run.steps.filter((s) => gleicherName(s.name, name))[davor];
  return schritt?.abweichung ? undefined : schritt;
}

/** Alle E-Mail-Regeln eines Schritts – am Schritt und an seinen Antworten. */
const regelnVon = (s: { mails: MailRegel[]; antworten: Antwort[] }): MailRegel[] => [
  ...(s.mails ?? []),
  ...s.antworten.flatMap((a) => a.mails ?? []),
];

/**
 * Der Workflow, wie er für diesen Lauf heute lautet: mit den Bezeichnungen, die
 * seine Funktionen im Projekt nach einer Umbenennung tragen – an Schritten und
 * E-Mail-Regeln –, dazu die an Schritten ersetzten (früher → heute). Der
 * gespeicherte Workflow bleibt unverändert. `funktionAendern` lässt übergreifende
 * Workflows stehen; ohne das gälte der Lauf als veraltet, und ein Neustart setzte
 * die alte Bezeichnung zurück.
 *
 * Ersetzt wird nur Belegtes, im Zweifel nichts – ein überflüssiger Hinweis ist
 * besser als eine falsche Funktion:
 * * Die Umbenennung steht im Änderungsprotokoll (`funktionswechselMitVorgaengern`), und
 *   das Gegenstück im Lauf trägt den danach heutigen Namen. Entschieden wird je
 *   Schritt bzw. Regel – trägt das Gegenstück schon den Namen des Workflows, ist
 *   dieser mitgezogen.
 * * Ohne ein solches Gegenstück (im Workflow ergänzter Schritt) nur, wenn das
 *   Projekt den Namen im Gewerk nicht mehr führt, ein anderer Schritt die
 *   Umbenennung belegt und keiner ihr widerspricht.
 * * Führt das Projekt den Namen im Gewerk noch oder wieder, kann der Workflow die
 *   heutige Funktion meinen: Projektvarianten bleiben dann, wie sie sind (sie
 *   ziehen beim Umbenennen selbst mit), ebenso ein übergreifender Workflow, der
 *   den neuen Namen an einer Stelle führt, an der ihn auch der Lauf trägt
 *   (umbenannt in den Einstellungen).
 *
 * In einem anderen Workflow als dem des Laufs gibt es keine Gegenstücke: Dort
 * wird ersetzt, was das Projekt im Gewerk nicht mehr führt, wenn es den heutigen
 * Namen führt und der Lauf ihn an einem Schritt trägt.
 */
export function vorlageMitProjektnamen(
  run: PlanRun,
  vorlage: ProcessTemplate,
  runs: PlanRun[],
  rollen: Role[],
  gewerk: string,
): { vorlage: ProcessTemplate; umbenannte: [string, string][] } {
  const schluessel = (name: string) => name.trim().toLowerCase();
  const protokoll = funktionswechselMitVorgaengern(run, runs);
  const heute = new Map<string, string>();
  for (const name of vorlage.steps.flatMap((s) => [s.roleName, ...regelnVon(s).map((r) => r.roleName)])) {
    if (!name.trim() || heute.has(schluessel(name))) continue;
    const neu = nameNachProtokoll(protokoll, name);
    if (umbenannt(name, neu)) heute.set(schluessel(name), neu);
  }
  if (heute.size === 0) return { vorlage, umbenannte: [] };

  const eigener = vorlage.id === run.templateId;
  const gegenstuecke = vorlage.steps.map((_, i) => (eigener ? gegenstueck(vorlage, i, run) : undefined));
  /** Name im Workflow und am Gegenstück im Lauf – für jeden Schritt und jede E-Mail-Regel (gleiche Kennung). */
  const paare = vorlage.steps.flatMap((s, i) => {
    const g = gegenstuecke[i];
    if (!g) return [];
    const regeln = regelnVon(g);
    return [
      { name: s.roleName, imLauf: g.roleName },
      ...regelnVon(s).flatMap((r) => {
        const x = regeln.find((y) => y.id === r.id);
        return x ? [{ name: r.roleName, imLauf: x.roleName }] : [];
      }),
    ];
  });
  const tragende = run.steps.filter((s) => !s.abweichung);

  /** Heutiger Name für eine Stelle des Workflows, sonst der bisherige. */
  const ersatz = (name: string, imLauf: string | undefined): string => {
    const neu = heute.get(schluessel(name));
    if (!neu) return name;
    const gefuehrt = Boolean(rolleFuerSchritt(rollen, name, gewerk));
    if (!eigener) {
      const belegt = tragende.some((s) => gleicherName(s.roleName, neu)) && !tragende.some((s) => gleicherName(s.roleName, name));
      return !gefuehrt && belegt && rolleFuerSchritt(rollen, neu, gewerk) ? neu : name;
    }
    if (gefuehrt) {
      const mitgezogen = paare.some((p) => gleicherName(p.name, neu) && gleicherName(p.imLauf, neu));
      if (vorlage.projectId !== null || mitgezogen) return name;
      return imLauf !== undefined && gleicherName(imLauf, neu) ? neu : name;
    }
    if (imLauf !== undefined && gleicherName(imLauf, name)) return name;
    if (imLauf !== undefined && gleicherName(imLauf, neu)) return neu;
    const gleiche = paare.filter((p) => gleicherName(p.name, name));
    return gleiche.some((p) => gleicherName(p.imLauf, neu)) && !gleiche.some((p) => gleicherName(p.imLauf, name)) ? neu : name;
  };

  const umbenannte = new Map<string, [string, string]>();
  const steps = vorlage.steps.map((s, i) => {
    const g = gegenstuecke[i];
    const regeln = g ? regelnVon(g) : [];
    const regelnNeu = (mails: MailRegel[] | undefined) =>
      (mails ?? []).map((r) => ({ ...r, roleName: ersatz(r.roleName, regeln.find((x) => x.id === r.id)?.roleName) }));
    const roleName = ersatz(s.roleName, g?.roleName);
    if (roleName !== s.roleName) umbenannte.set(schluessel(s.roleName), [s.roleName, roleName]);
    return {
      ...s,
      roleName,
      mails: regelnNeu(s.mails),
      antworten: s.antworten.map((a) => ({ ...a, mails: regelnNeu(a.mails) })),
    };
  });
  return { vorlage: { ...vorlage, steps }, umbenannte: [...umbenannte.values()] };
}

/** „„Planprüfer“ heißt in diesem Projekt „Prüfer Statik“ – …“ – ein Satz je Umbenennung, jede einmal. */
export function umbenennungsTexte(umbenannte: Iterable<[string, string]>): string[] {
  const saetze = [...umbenannte].map(
    ([alt, neu]) => `„${alt}“ heißt in diesem Projekt „${neu}“ – die Schritte behalten Bezeichnung und Person.`,
  );
  return [...new Set(saetze)];
}

/**
 * Dasselbe für mehrere Läufe mit demselben neuen Workflow („Workflow ändern …“
 * der Planliste): Gilt eine Umbenennung nicht in allen, nennt der Satz die Zahl
 * der Läufe. `warnung` zählt die übrigen, deren Gewerk im Projekt die alte
 * Bezeichnung nicht mehr führt – ihre Schritte bekommen niemanden. Führt es sie
 * weiter, gilt dort die Besetzung dieser Funktion.
 */
export function umbenennungsTexteFuerLaeufe(
  laeufe: { umbenannte: [string, string][]; gewerk: string }[],
  rollen: Role[],
): { satz: string; warnung: string }[] {
  const anzahl = (n: number) => `${n} ${n === 1 ? 'Planlauf' : 'Planläufen'}`;
  const paare = new Map(laeufe.flatMap((l) => l.umbenannte).map((p) => [p.join('\u0000'), p]));
  const gewarnt = new Set<string>();
  return [...paare.values()].map(([alt, neu]) => {
    const betroffen = laeufe.filter((l) => l.umbenannte.some(([a, b]) => a === alt && b === neu)).length;
    if (betroffen === laeufe.length) return { satz: umbenennungsTexte([[alt, neu]])[0], warnung: '' };
    const ohnePerson = laeufe.filter(
      (l) => !l.umbenannte.some(([a]) => a === alt) && !rolleFuerSchritt(rollen, alt, l.gewerk),
    ).length;
    // Heißt die Funktion je Gewerk verschieden, steht die Warnung nur einmal
    const warnen = ohnePerson > 0 && !gewarnt.has(alt);
    gewarnt.add(alt);
    return {
      satz: `„${alt}“ heißt in diesem Projekt „${neu}“ – in ${anzahl(betroffen)} behalten die Schritte Bezeichnung und Person.`,
      warnung: warnen ? `In ${anzahl(ohnePerson)} nennt der Workflow weiter „${alt}“; diese Schritte haben keine Person.` : '',
    };
  });
}

/**
 * Ändert eine projektübergreifende Funktion. Wird sie umbenannt und trägt
 * danach keine übergreifende Funktion mehr die alte Bezeichnung, ziehen die
 * übergreifenden Workflows mit (Schritte und E-Mail-Regeln „an Funktion“) –
 * sonst fänden Planläufe neuer Projekte, die die Funktion unter dem neuen Namen
 * übernehmen, für diese Schritte keine Funktion. Führt ein anderes Gewerk die
 * Bezeichnung weiter, bleibt sie in den Workflows stehen – und dann auch in den
 * Projekten. Was laufende Planläufe vom Workflow beim Start festhielten, zieht wie
 * der Workflow mit (`standUmbenennen`).
 *
 * Mit den Workflows ziehen die Funktionen dieser Bezeichnung in den Projekten
 * mit – in jedem Gewerk (über `funktionAendern`, also samt den Schritten ihrer
 * Planläufe, Projekt-Workflows und dem Pflichtenheft): Projekte starten Planläufe auch aus den
 * übergreifenden Workflows, und Workflows unterscheiden keine Gewerke – hieße
 * die Funktion dort anders als im Projekt, fänden die Schritte neuer Planläufe
 * keine zuständige Person, oder (bliebe nur die Fassung eines Gewerks beim
 * alten Namen) eine andere als die laufenden. Führt ein Projekt die neue
 * Bezeichnung im selben Gewerk schon, bleibt seine Funktion, wie sie ist.
 */
export function standardFunktionAendern(daten: AppData, id: ID, patch: Partial<StandardRolle>): AppData {
  const alt = daten.standardRollen.find((r) => r.id === id);
  if (!alt) return daten;
  const neu: StandardRolle = { ...alt, ...patch };
  const standardRollen = daten.standardRollen.map((r) => (r.id === id ? neu : r));
  if (!umbenannt(alt.name, neu.name) || standardRollen.some((r) => gleicherName(r.name, alt.name))) {
    return { ...daten, standardRollen };
  }
  const templates = daten.templates.map((t) => {
    if (t.projectId !== null) return t;
    const steps = funktionInSchrittenUmbenennen(t.steps, alt.name, neu.name.trim());
    return steps === t.steps ? t : { ...t, steps };
  });
  let d: AppData = templates.some((t, i) => t !== daten.templates[i])
    ? { ...daten, standardRollen, templates }
    : { ...daten, standardRollen };
  d = standMitziehen(d, alt.name, neu.name, (t) => t.projectId === null);
  const gleichesGewerk = (a: { gewerk?: string | null }, b: { gewerk?: string | null }) =>
    (a.gewerk ?? null) === (b.gewerk ?? null);
  for (const r of daten.roles) {
    if (!gleicherName(r.name, alt.name)) continue;
    const belegt = daten.roles.some(
      (x) => x.projectId === r.projectId && gleicherName(x.name, neu.name) && gleichesGewerk(x, r),
    );
    if (!belegt) d = funktionAendern(d, r.id, { name: neu.name.trim() });
  }
  // Das Pflichtenheft in einem Zug vom Stand davor aus: Nacheinander wäre die neue Bezeichnung ab dem zweiten
  // Gewerk schon vergeben und käme nicht mehr wie beim ersten in die Kapitel
  const projects = d.projects.map((p, i) => {
    if (p === daten.projects[i]) return p;
    return { ...p, pflichtenheft: funktionenNachziehen(daten, d, daten.projects[i]) };
  });
  return { ...d, projects };
}

/**
 * Löscht einen Kontakt. Offene Schritte verlieren die Person (die Besetzung
 * zieht danach nach) – auch dort, wo sie von Hand eingetragen war: „von Hand“
 * ohne Person bliebe sonst stehen, und der Schritt hätte auf Dauer niemanden,
 * obwohl die Funktion besetzt ist. Erledigte Schritte, frühere Durchläufe und
 * Erinnerungen behalten den Verweis – sie belegen, wer den Schritt bearbeitet hat.
 */
export function kontaktLoeschen(daten: AppData, id: ID, vorgang: Vorgang): AppData {
  const kontakt = daten.contacts.find((c) => c.id === id);
  if (!kontakt) return daten;
  return {
    ...daten,
    contacts: daten.contacts.filter((c) => c.id !== id),
    runs: daten.runs.map((r) =>
      r.steps.some((s) => s.contactId === id && !istErledigt(s))
        ? {
            ...r,
            steps: r.steps.map((s) => (s.contactId === id && !istErledigt(s) ? { ...s, contactId: null, contactManuell: false } : s)),
          }
        : r,
    ),
    geloescht: [...(daten.geloescht ?? []), loeschvermerk('kontakt', id, kontakt.projectId, kontaktName(kontakt), vorgang)],
  };
}

/** Löscht einen Planlauf mit Vermerk. */
export function laufLoeschen(daten: AppData, id: ID, vorgang: Vorgang): AppData {
  const lauf = daten.runs.find((r) => r.id === id);
  if (!lauf) return daten;
  return {
    ...daten,
    runs: daten.runs.filter((r) => r.id !== id),
    geloescht: [...(daten.geloescht ?? []), ...laufVermerke([lauf], vorgang)],
  };
}

/**
 * Löscht Einträge (Pläne, Planverzeichnisse, Planpakete) samt ihrer Planläufe.
 *
 * * Pläne eines gelöschten Verzeichnisses, die nicht selbst gelöscht werden,
 *   werden Einzelpläne im Paket des Verzeichnisses. Lief ein solcher Plan im
 *   Lauf des Verzeichnisses mit, führt er dessen Stand in einem eigenen Lauf
 *   weiter – kein Plan bleibt ohne Planlauf; Eingang Soll und Basisplan wie
 *   beim Herauslösen (`herausgeloesterPlan`).
 * * Einträge eines gelöschten Planpakets sind keinem Paket mehr zugeordnet.
 * * Jeder gelöschte Eintrag und Lauf erhält einen Löschvermerk.
 */
export function eintraegeLoeschen(
  daten: AppData,
  ids: ID[],
  neueId: (prefix: string) => ID,
  vorgang: Vorgang,
): AppData {
  const weg = new Set(ids.filter((id) => daten.documents.some((d) => d.id === id)));
  if (weg.size === 0) return daten;
  const nachId = new Map(daten.documents.map((d) => [d.id, d]));
  const uebernommen: PlanRun[] = [];
  // Pläne, die den Lauf ihres Verzeichnisses weiterführen – mit Eingang Soll wie beim Herauslösen
  const weitergefuehrt = new Map<ID, PlanDocument>();
  for (const id of weg) {
    const verzeichnis = nachId.get(id)!;
    if (verzeichnis.kind !== 'verzeichnis') continue;
    const quelle = daten.runs
      .filter((r) => r.documentId === id && istAktuellerLauf(r))
      .sort((a, b) => (a.status === 'laufend' ? 0 : 1) - (b.status === 'laufend' ? 0 : 1))[0];
    if (!quelle) continue;
    for (const plan of daten.documents) {
      if (plan.kind !== 'plan' || plan.parentId !== id || weg.has(plan.id)) continue;
      if (hatEigenenPlanlauf(plan, daten.documents)) continue;
      if (daten.runs.some((r) => r.documentId === plan.id && istAktuellerLauf(r))) continue;
      const feiertage = daten.projects.find((p) => p.id === quelle.projectId)?.settings.feiertage ?? [];
      const angepasst = herausgeloesterPlan(
        plan,
        verzeichnis,
        laufUebernehmen(
          quelle,
          {
            documentId: plan.id,
            name: planlaufName(plan),
            index: plan.index,
            bemerkung: `Stand von „${quelle.name}“ übernommen – Planverzeichnis gelöscht`,
          },
          neueId,
          { bearbeiter: vorgang.bearbeiter, zeitpunkt: vorgang.zeitpunkt },
        ),
        feiertage,
      );
      if (angepasst.plan !== plan) weitergefuehrt.set(plan.id, angepasst.plan);
      uebernommen.push({ ...angepasst.lauf, status: quelle.status, id: neueId('run') });
    }
  }
  const paketNach = (x: PlanDocument): ID | null => {
    const eltern = x.parentId ? nachId.get(x.parentId) : undefined;
    const paket = eltern && weg.has(eltern.id) ? eltern.paketId : x.paketId;
    return paket && weg.has(paket) ? null : paket;
  };
  const documents = daten.documents
    .filter((x) => !weg.has(x.id))
    .map((x) => weitergefuehrt.get(x.id) ?? x)
    .map((x) => {
      const elternWeg = x.parentId !== null && weg.has(x.parentId);
      const paketWeg = x.paketId !== null && weg.has(x.paketId);
      if (!elternWeg && !paketWeg) return x;
      return elternWeg
        ? { ...x, parentId: null, eigenerLauf: undefined, paketId: paketNach(x) }
        : { ...x, paketId: null };
    });
  const geloeschteLaeufe = daten.runs.filter((r) => weg.has(r.documentId));
  return {
    ...daten,
    documents,
    runs: [...daten.runs.filter((r) => !weg.has(r.documentId)), ...uebernommen],
    geloescht: [
      ...(daten.geloescht ?? []),
      ...[...weg].map((id) => {
        const d = nachId.get(id)!;
        return loeschvermerk('eintrag', id, d.projectId, eintragName(d), vorgang);
      }),
      ...laufVermerke(geloeschteLaeufe, vorgang),
    ],
  };
}

/* ------------------------------------------------------------------ */
/* Mehrfachauswahl in der Planliste                                    */
/* ------------------------------------------------------------------ */

/**
 * Einträge, die eine Paketzuordnung der Auswahl `ids` betrifft: gewählte
 * Einträge außer Planpaketen und Plänen eines Verzeichnisses, dazu die Pläne
 * gewählter Verzeichnisse (Pläne eines Verzeichnisses gehören zum Paket ihres
 * Verzeichnisses). Mit `projectId` nur Einträge dieses Projekts.
 */
export function paketBetroffene(daten: AppData, ids: ID[], projectId?: ID): PlanDocument[] {
  const gewaehlt = new Set(ids);
  const vorhanden = new Set(daten.documents.map((d) => d.id));
  return daten.documents.filter((d) => {
    if (d.kind === 'paket' || (projectId !== undefined && d.projectId !== projectId)) return false;
    const imVerzeichnis = d.kind === 'plan' && d.parentId !== null && vorhanden.has(d.parentId);
    return imVerzeichnis ? gewaehlt.has(d.parentId!) : gewaehlt.has(d.id);
  });
}

/**
 * Ordnet Einträge einem Planpaket zu (`null` = keinem). Pläne eines
 * Verzeichnisses gehören zum Paket ihres Verzeichnisses: Sie folgen ihm, wenn
 * das Verzeichnis gewählt ist, und bleiben sonst unverändert. Planpakete
 * selbst lassen sich keinem Paket zuordnen. Ziel muss ein Planpaket sein;
 * zugeordnet werden nur Einträge seines Projekts – sonst bleibt der Stand
 * unverändert. Liefert den neuen Stand und die Zahl der zugeordneten gewählten
 * Einträge.
 */
export function paketZuweisen(daten: AppData, ids: ID[], paketId: ID | null): { daten: AppData; zugeordnet: number } {
  const gewaehlt = new Set(ids);
  let projectId: ID | undefined;
  if (paketId !== null) {
    const ziel = daten.documents.find((d) => d.id === paketId);
    if (!ziel || ziel.kind !== 'paket') return { daten, zugeordnet: 0 };
    projectId = ziel.projectId;
  }
  const betroffene = new Set(paketBetroffene(daten, ids, projectId).map((d) => d.id));
  let zugeordnet = 0;
  let geaendert = false;
  const documents = daten.documents.map((d) => {
    if (!betroffene.has(d.id)) return d;
    if (gewaehlt.has(d.id)) zugeordnet++;
    if (d.paketId === paketId) return d;
    geaendert = true;
    return { ...d, paketId };
  });
  return { daten: geaendert ? { ...daten, documents } : daten, zugeordnet };
}

/**
 * Legt ein Planpaket `id` für die Auswahl an und ordnet ihr die betroffenen
 * Einträge zu (siehe `paketBetroffene`; Projekt des ersten betroffenen
 * Eintrags, Gewerk und Leistungsphase, wenn allen gemeinsam). Betrifft die
 * Auswahl nichts – etwa nur Pläne eines nicht gewählten Verzeichnisses –,
 * entsteht kein Paket.
 */
export function paketAnlegen(daten: AppData, name: string, ids: ID[], id: ID): { daten: AppData; angelegt: boolean } {
  const alle = paketBetroffene(daten, ids);
  if (alle.length === 0) return { daten, angelegt: false };
  const projectId = alle[0].projectId;
  const gewaehlt = alle.filter((x) => x.projectId === projectId);
  const gemeinsam = (k: 'gewerk' | 'planungsphase') => (gewaehlt.every((x) => x[k] === gewaehlt[0][k]) ? gewaehlt[0][k] : '');
  const paket: PlanDocument = {
    id,
    projectId,
    kind: 'paket',
    parentId: null,
    paketId: null,
    nummer: '',
    titel: name.trim(),
    index: '',
    gewerk: gemeinsam('gewerk'),
    planungsphase: gemeinsam('planungsphase'),
    eingangSoll: null,
    datum: null,
    bemerkung: '',
  };
  return { daten: paketZuweisen({ ...daten, documents: [...daten.documents, paket] }, ids, id).daten, angelegt: true };
}

/** Felder, die sich für mehrere Einträge zugleich ändern lassen. */
export type EintragsPatch = Partial<Pick<PlanDocument, 'gewerk' | 'planungsphase' | 'eingangSoll' | 'bemerkung' | 'index'>>;

/** Ändert Felder mehrerer Einträge zugleich (unveränderte behalten ihre Referenz). */
export function eintraegeAendern(daten: AppData, ids: ID[], patch: EintragsPatch): AppData {
  const gewaehlt = new Set(ids);
  const schluessel = Object.keys(patch) as (keyof EintragsPatch)[];
  let geaendert = false;
  const documents = daten.documents.map((d) => {
    if (!gewaehlt.has(d.id) || schluessel.every((k) => d[k] === patch[k])) return d;
    geaendert = true;
    return { ...d, ...patch };
  });
  return geaendert ? { ...daten, documents } : daten;
}

/* ------------------------------------------------------------------ */
/* Schritte abschließen (auch mehrere zugleich)                        */
/* ------------------------------------------------------------------ */

export interface SchrittAbschluss {
  runId: ID;
  stepId: ID;
  status: 'erledigt' | 'uebersprungen';
  /** Ist-Datum; ohne Angabe ein schon erfasstes Ist bzw. heute. */
  istDatum?: ISODate;
  /** Freigabe- bzw. Prüfbericht-Nr. */
  nachweisNummer?: string;
  /** Antwort einer Entscheidung (ohne Angabe die gewählte bzw. erste). */
  antwortId?: ID | null;
  /** Freigabedatum von Hand (siehe StatusOptionen.freigabeDatum in domain/abschluss.ts). */
  freigabeDatum?: ISODate | null;
}

export interface AbschlussErgebnis {
  runId: ID;
  stepId: ID;
  /**
   * null: Lauf bzw. Schritt nicht (mehr) vorhanden, Lauf nicht laufend, Schritt
   * schon abgeschlossen oder (auf dem Stand vor dem Eintrag) nicht anstehend.
   */
  ergebnis: Abschluss | null;
}

/**
 * Schließt anstehende Schritte nacheinander ab (wie `schrittStatusSetzen`),
 * jeweils auf dem Stand nach dem vorigen – auch mehrere Schritte desselben
 * Laufs. Ein Schritt, der dort nicht ansteht (etwa nach dem Rücksprung eines
 * früheren Eintrags), bleibt unverändert; außer der Reihe abschließen lässt
 * sich ein Schritt nur einzeln (`schrittStatusSetzen`). Verlangt ein Schritt
 * eine Nachweis-Nr., die fehlt, bleibt er ebenfalls unverändert (Ergebnis
 * `art: 'nachweis'`).
 */
export function abschluesseAnwenden(
  daten: AppData,
  eintraege: SchrittAbschluss[],
  vorgang: Vorgang,
): { daten: AppData; ergebnisse: AbschlussErgebnis[] } {
  const heute = vorgang.heute ?? today();
  const laeufe = new Map(daten.runs.map((r) => [r.id, r]));
  const ergebnisse: AbschlussErgebnis[] = [];
  for (const e of eintraege) {
    let run = laeufe.get(e.runId);
    const vorhanden = run?.steps.find((s) => s.id === e.stepId);
    if (
      !run ||
      run.status !== 'laufend' ||
      !vorhanden ||
      istErledigt(vorhanden) ||
      !aktuelleSchritte(run).some((s) => s.id === e.stepId)
    ) {
      ergebnisse.push({ runId: e.runId, stepId: e.stepId, ergebnis: null });
      continue;
    }
    let step = vorhanden;
    if (e.antwortId !== undefined && step.typ === 'entscheidung' && step.antworten.some((a) => a.id === e.antwortId)) {
      step = { ...step, gewaehlteAntwortId: e.antwortId };
      run = { ...run, steps: run.steps.map((s) => (s.id === step.id ? step : s)) };
    }
    const ergebnis = schrittStatusSetzen(run, step, e.status, e.nachweisNummer, {
      istDatum: e.istDatum,
      freigabeDatum: e.freigabeDatum,
      kontext: kontextFuer(daten, run),
      zeitpunkt: vorgang.zeitpunkt,
      heute,
    });
    ergebnisse.push({ runId: e.runId, stepId: e.stepId, ergebnis });
    if (ergebnis.art === 'aenderung') laeufe.set(run.id, laufRechnen(daten, aenderungenAufLauf(run, ergebnis.aenderungen), heute));
  }
  const runs = daten.runs.map((r) => laeufe.get(r.id) ?? r);
  return { daten: runs.some((r, k) => r !== daten.runs[k]) ? { ...daten, runs } : daten, ergebnisse };
}

/* ------------------------------------------------------------------ */
/* Soll von Hand für mehrere Schritte zugleich                         */
/* ------------------------------------------------------------------ */

/**
 * „Soll vorgeben …“ der Fristenliste: setzt für die gewählten Schritte ein Soll
 * von Hand – dasselbe Datum für alle, freiwillig mit Grund – wie „Soll-Termin
 * manuell vorgeben“ in „Schritt anpassen“ (`sollManuell`, `sollGrund`; keine
 * Abweichung vom Workflow; eine Seite aus früheren Fassungen bleibt nur, solange
 * das Datum bleibt). Nur offene Schritte aktueller, laufender Planläufe; ein
 * Schritt, der schon genau dieses Soll mit diesem Grund trägt, zählt nicht.
 * Liefert die Zahl der geänderten Schritte (ohne Änderung derselbe Bestand).
 */
export function sollVorgeben(
  daten: AppData,
  schritte: { runId: ID; stepId: ID }[],
  datum: ISODate,
  grund: string,
): { daten: AppData; geaendert: number } {
  const sollGrund = grund.trim() || undefined;
  const jeLauf = new Map<ID, Set<ID>>();
  for (const s of schritte) jeLauf.set(s.runId, (jeLauf.get(s.runId) ?? new Set<ID>()).add(s.stepId));
  let geaendert = 0;
  let d = daten;
  for (const [runId, ids] of jeLauf) {
    d = laufAendern(d, runId, (run) => {
      if (!istAktuellerLauf(run) || run.status !== 'laufend') return run;
      const aenderungen = run.steps
        .filter(
          (s) =>
            ids.has(s.id) &&
            !istErledigt(s) &&
            !(s.sollManuell && s.sollDatum === datum && (s.sollGrund || undefined) === sollGrund),
        )
        .map((s) => ({
          art: 'step' as const,
          stepId: s.id,
          patch: {
            sollManuell: true,
            sollDatum: datum,
            sollGrund,
            sollSeite: s.sollManuell && s.sollDatum === datum ? s.sollSeite : undefined,
          },
        }));
      geaendert += aenderungen.length;
      return aenderungen.length > 0 ? aenderungenAufLauf(run, aenderungen) : run;
    });
  }
  return { daten: d, geaendert };
}
