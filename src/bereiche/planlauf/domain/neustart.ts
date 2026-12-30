/**
 * „Workflow ändern …“ und „Auf aktuelle Fassung umstellen“: welche Anpassungen
 * des bisherigen Laufs der neue nicht mitbekommt. Übernommen wird hier nichts –
 * das regelt allein `erledigteUebernehmen` (engine.ts); die Dialoge nennen damit
 * vor dem Neustart, was danach fehlt – und welche Schritte wiederkommen, die für
 * den bisherigen Lauf entfernt waren.
 */
import { formatDate } from '../../../shared/dates';
import { istErledigt } from './ablauf';
import { kontaktName } from './engine';
import {
  ANLIEGEN_OPTIONEN,
  NACHWEIS_LABEL,
  STEP_TYPE_LABEL,
  type Contact,
  type ID,
  type PlanRun,
  type ProcessTemplate,
  type ProcessTemplateStep,
  type RunStep,
} from './types';
import { entfernteSchritte } from './workflowStand';
import { tageText } from './zaehlweise';

/** Ein Schritt des bisherigen Laufs und was von ihm entfällt. */
export interface EntfallendeAnpassung {
  stepId: ID;
  name: string;
  /** Etwa „Frist 15 → 10 Arbeitstage“, „Art: Entscheidung → Aufgabe“, „Soll von Hand: 15.03.2027“. */
  was: string[];
}

/** Beschriftung eines Anliegens der Versandmail, ohne Anliegen „keins“. */
const anliegenText = (anliegen: RunStep['versandAnliegen']) =>
  ANLIEGEN_OPTIONEN.find((o) => o.value === (anliegen ?? ''))?.label ?? 'keins';

/**
 * Vergleicht die Schritte des bisherigen Laufs mit denen des neuen, wie sie nach
 * der Übernahme aussehen. Zugeordnet wird wie in `erledigteUebernehmen` über
 * Bezeichnung und Funktion, jeder neue Schritt höchstens einmal. Das Kennzeichen
 * `abweichung` allein genügt nicht: In Läufen früherer Fassungen steht es auch am
 * unveränderten Schritt vor einem eingefügten. Frist, Art, Nachweis und Anliegen zählen
 * deshalb nur, wenn sie auch vom gleichnamigen Schritt im Workflow des bisherigen Laufs
 * abweichen (oder es ihn dort nicht mehr gibt) – sonst unterscheiden sich nur die beiden
 * Workflows.
 *
 * * Abweichender Schritt ohne Gegenstück: eingefügt oder umbenannt.
 * * Nur offene Schritte: Frist, Art, Nachweis und Anliegen eines abweichenden
 *   Schritts, Person von Hand (wenn das Gegenstück eine andere hat), Soll von Hand,
 *   Bemerkung – bei erledigten gehört all das zum bisherigen Durchlauf. Eine
 *   Bemerkung, die nur der Hinweis eines Workflows ist (`vorlagen`; jeder Schritt
 *   beginnt mit ihm), hat niemand eingetragen. Wer in „Schritt anpassen“ allein
 *   Nachweis oder Anliegen ändert, kennzeichnet den Schritt nicht als abweichend –
 *   das bleibt hier ungenannt.
 */
export function entfallendeAnpassungen(
  alt: Pick<PlanRun, 'steps' | 'templateId'>,
  neu: RunStep[],
  kontakte: Contact[],
  vorlagen: ProcessTemplate[],
): EntfallendeAnpassung[] {
  const gleich = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const hinweise = new Set(vorlagen.flatMap((t) => t.steps.map((s) => s.beschreibung.trim())));
  const eigene = vorlagen.find((t) => t.id === alt.templateId)?.steps ?? [];
  const vergeben = new Set<ID>();
  return alt.steps.flatMap((s) => {
    const gegenstueck = neu.find((n) => !vergeben.has(n.id) && gleich(n.name, s.name) && gleich(n.roleName, s.roleName));
    if (gegenstueck) vergeben.add(gegenstueck.id);
    const was: string[] = [];
    if (s.abweichung && !gegenstueck) was.push('steht so nicht im neuen Ablauf');
    if (!istErledigt(s)) {
      if (s.abweichung && gegenstueck) {
        const gleichnamige = eigene.filter((e) => gleich(e.name, s.name));
        const imWorkflow = gleichnamige.find((e) => gleich(e.roleName, s.roleName)) ?? gleichnamige[0];
        const entfaellt = (wert: (x: RunStep | ProcessTemplateStep) => unknown) =>
          wert(gegenstueck) !== wert(s) && (!imWorkflow || wert(imWorkflow) !== wert(s));
        if (entfaellt((x) => x.fristTage)) was.push(`Frist ${s.fristTage} → ${tageText(gegenstueck.fristTage)}`);
        if (entfaellt((x) => x.typ)) was.push(`Art: ${STEP_TYPE_LABEL[s.typ]} → ${STEP_TYPE_LABEL[gegenstueck.typ]}`);
        if (entfaellt((x) => x.nachweis)) {
          was.push(`Nachweis: ${NACHWEIS_LABEL[s.nachweis]} → ${NACHWEIS_LABEL[gegenstueck.nachweis]}`);
        }
        if (entfaellt((x) => x.versandAnliegen ?? null)) {
          was.push(`Anliegen: ${anliegenText(s.versandAnliegen)} → ${anliegenText(gegenstueck.versandAnliegen)}`);
        }
      }
      if (s.contactManuell && s.contactId && gegenstueck?.contactId !== s.contactId) {
        was.push(`Person von Hand: ${kontaktName(kontakte.find((c) => c.id === s.contactId)) || 'unbekannt'}`);
      }
      if (s.sollManuell && s.sollDatum) was.push(`Soll von Hand: ${formatDate(s.sollDatum)}`);
      const bemerkung = s.bemerkung.trim();
      if (bemerkung && bemerkung !== gegenstueck?.bemerkung.trim() && !hinweise.has(bemerkung)) was.push('Bemerkung');
    }
    return was.length > 0 ? [{ stepId: s.id, name: s.name, was }] : [];
  });
}

/**
 * Schritte, die beim Anlegen des bisherigen Laufs entfernt wurden (`entfernteSchritte`)
 * und im neuen wieder stehen – nur Bezeichnungen, wieder entfernt wird hier nichts.
 * Zurück ist ein Schritt, wenn der neue Ablauf seine Bezeichnung öfter führt als der
 * bisherige: So zählt weder einer, den der gewählte Workflow nicht hat, noch einer, den
 * jemand im Lauf schon wieder eingefügt hat, und von zwei gleichnamigen nur der entfernte.
 * Die Funktion spielt keine Rolle – der Workflow kann sie inzwischen geändert haben.
 */
export function wiederkehrendeSchritte(alt: Pick<PlanRun, 'steps' | 'workflowStand'>, neu: RunStep[]): string[] {
  const norm = (t: string) => t.trim().toLowerCase();
  const frei = new Map<string, number>();
  for (const s of neu) frei.set(norm(s.name), (frei.get(norm(s.name)) ?? 0) + 1);
  for (const s of alt.steps) frei.set(norm(s.name), (frei.get(norm(s.name)) ?? 0) - 1);
  return entfernteSchritte(alt).filter((name) => {
    const n = frei.get(norm(name)) ?? 0;
    if (n > 0) frei.set(norm(name), n - 1);
    return n > 0;
  });
}
