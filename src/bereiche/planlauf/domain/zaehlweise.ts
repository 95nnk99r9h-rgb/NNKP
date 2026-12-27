/**
 * Zählweise der Fristen: seit Fassung 20 stets Arbeitstage – Montag bis
 * Freitag ohne die freien Tage des Projekts (`settings.feiertage`), ohne
 * Projekt ohne freie Tage. Kalendertage gibt es nicht mehr; Projekte, die in
 * Kalendertagen rechneten, stellt `migriere()` um (`fristenInArbeitstagen`
 * bleibt im Datenmodell und ist stets wahr).
 *
 * Alles, was der Bereich an Fristen, Verzug und Abstand zum Soll anzeigt –
 * Übersicht, Fristenliste, Planlaufliste, Planlauf, Terminnachweis, Exporte,
 * die E-Mail-Platzhalter {{frist}} und {{verzug}}, Workflow-Editor und
 * Workflow-Liste –, zählt hiermit und schreibt die Einheit aus („5 Arbeitstage
 * überfällig“, „in 3 Arbeitstagen“). In derselben Zählweise gilt die
 * Vorlaufzeit „Demnächst fällig“ (`vorlaufVon`, Ampel in engine.ampelFuerSchritt).
 * `relativeLabel` aus src/shared/dates.ts zählt Kalendertage ohne Einheit und
 * bleibt den anderen Bereichen.
 */
import { diffArbeitstage, diffDays, formatDate, today } from '../../../shared/dates';
import type { ISODate, PlanRun, Project, RunStep, VorSollFest } from './types';

/** Wie Tage gezählt werden: Arbeitstage ohne die freien Tage des Projekts. */
export interface Zeitrahmen {
  feiertage: ISODate[];
}

/** Zählweise eines Projekts (ohne Projekt: Arbeitstage ohne freie Tage). */
export function zeitrahmen(project?: Pick<Project, 'settings'> | null): Zeitrahmen {
  return { feiertage: project?.settings.feiertage ?? [] };
}

/**
 * Zählweise eines Laufs: mit den freien Tagen des Projekts, ein beendeter mit
 * denen, die beim Beenden galten (`PlanRun.freieTageFest`). Alles, was an einem
 * Lauf auch nach seinem Ende noch gezählt wird, fragt hier und nicht
 * `zeitrahmen` – Terminnachweis, Fristenrechnung, Prognose, Basisplan,
 * Abweichungen im Planlauf und in der Langfassung. Nicht die E-Mails
 * (domain/email.ts): Sie zählen den Abstand bis heute.
 */
export function zeitrahmenDesLaufs(
  run: Pick<PlanRun, 'freieTageFest'>,
  project?: Pick<Project, 'settings'> | null,
): Zeitrahmen {
  return run.freieTageFest ? { feiertage: run.freieTageFest } : zeitrahmen(project);
}

/**
 * Tage von `a` bis `b`: Arbeitstage im Zeitraum (a, b]; negativ, wenn `b` vor
 * `a` liegt. Dieselbe Zählung gilt im Nachweis, in der Mahnung ({{verzug}}),
 * bei {{frist}}, für die Vorlaufzeit „Demnächst fällig“ und in der Oberfläche.
 */
export function tage(a: ISODate, b: ISODate, rahmen: Zeitrahmen): number {
  return diffArbeitstage(a, b, rahmen.feiertage);
}

/**
 * Abstand des Ist zum Soll bei erledigten Schritten und früheren Durchläufen:
 * negativ = vor dem Soll. Wer vor dem Soll fertig war, behält den Abstand von
 * damals (`fest`, RunStep.vorSollFest), auch wenn sich danach freie Tage ändern.
 */
export function abweichungVomSoll(soll: ISODate, ist: ISODate, fest: VorSollFest | undefined, rahmen: Zeitrahmen): number {
  return fest && fest.soll === soll && fest.ist === ist ? fest.tage : tage(soll, ist, rahmen);
}

/** „1 Arbeitstag“, „5 Arbeitstage“. */
export function tageText(anzahl: number): string {
  return `${anzahl} ${tageEinheit(anzahl)}`;
}

/** Nach „in“: „1 Arbeitstag“, „3 Arbeitstagen“. */
export function tageTextDativ(anzahl: number): string {
  return `${anzahl} ${Math.abs(anzahl) === 1 ? 'Arbeitstag' : 'Arbeitstagen'}`;
}

/** Einheit der Fristen: „Arbeitstage“ (bei `anzahl` 1 „Arbeitstag“). */
export function tageEinheit(anzahl = 2): string {
  return Math.abs(anzahl) === 1 ? 'Arbeitstag' : 'Arbeitstage';
}

/**
 * Verzug gegenüber dem Basisplan zum Anzeigen: „5 Arbeitstage“, „3
 * Arbeitstage früher“, „im Plan“, ohne Wert „–“ (Kopf des Laufs, Termine der
 * Kurzfassung des Exports).
 */
export function basisVerzugText(verzug: number | null): string {
  if (verzug === null) return '–';
  if (verzug > 0) return tageText(verzug);
  if (verzug < 0) return `${tageText(-verzug)} früher`;
  return 'im Plan';
}

/** Verzug eines Schritts bis heute (0, solange das Soll nicht überschritten ist). */
export function verzugBisHeute(step: Pick<RunStep, 'sollDatum'>, rahmen: Zeitrahmen, heute: ISODate = today()): number {
  return step.sollDatum ? Math.max(0, tage(step.sollDatum, heute, rahmen)) : 0;
}

/**
 * Verzug zum Anzeigen in der E-Mail ({{verzug}}): „5 Arbeitstage“. Ist das Soll
 * überschritten, ohne dass seitdem ein Arbeitstag verging (Soll am Freitag,
 * heute Samstag), „unter 1 Arbeitstag“ statt „0 Arbeitstage“.
 */
export function verzugText(step: Pick<RunStep, 'sollDatum'>, rahmen: Zeitrahmen, heute: ISODate = today()): string {
  const n = verzugBisHeute(step, rahmen, heute);
  return n === 0 && step.sollDatum && diffDays(heute, step.sollDatum) < 0 ? `unter ${tageText(1)}` : tageText(n);
}

/**
 * Abstand von heute zum Soll in Arbeitstagen des Projekts: „heute fällig“,
 * „morgen fällig“, „in 3 Arbeitstagen“, „5 Arbeitstage überfällig“. Liegt
 * zwischen heute und dem Soll kein Arbeitstag (ein Soll von Hand am Wochenende),
 * nennt der Text das Datum. Ohne Soll „kein Termin“.
 */
export function relativText(soll: ISODate | null | undefined, rahmen: Zeitrahmen, heute: ISODate = today()): string {
  if (!soll) return 'kein Termin';
  const kalender = diffDays(heute, soll);
  if (kalender === 0) return 'heute fällig';
  if (kalender === 1) return 'morgen fällig';
  if (kalender < 0) {
    const n = tage(soll, heute, rahmen);
    return n > 0 ? `${tageText(n)} überfällig` : `überfällig seit ${formatDate(soll)}`;
  }
  const n = tage(heute, soll, rahmen);
  return n > 0 ? `in ${tageTextDativ(n)}` : `fällig am ${formatDate(soll)}`;
}

/**
 * Vorlaufzeit „Demnächst fällig“ eines Projekts: Ein anstehender Schritt ist fällig,
 * sobald bis zu seinem Soll höchstens `tage` Arbeitstage des Projekts
 * bleiben (Projekteinstellung `erinnerungVorlaufTage`).
 */
export interface Vorlauf extends Zeitrahmen {
  tage: number;
}

/** Vorlaufzeit „Demnächst fällig“ eines Projekts in dessen Arbeitstagen (ohne Projekt: keine Vorlaufzeit). */
export function vorlaufVon(project?: Pick<Project, 'settings'> | null): Vorlauf {
  return { ...zeitrahmen(project), tage: project?.settings.erinnerungVorlaufTage ?? 0 };
}
