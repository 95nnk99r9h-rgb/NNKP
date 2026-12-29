/**
 * „Workflow ändern …“ und „Auf aktuelle Fassung umstellen“: welche Anpassungen
 * des bisherigen Laufs der neue nicht mitbekommt. Übernommen wird hier nichts –
 * das regelt allein `erledigteUebernehmen` (engine.ts); die Dialoge nennen damit
 * vor dem Neustart, was danach fehlt.
 */
import { formatDate } from '../../../shared/dates';
import { istErledigt } from './ablauf';
import { kontaktName } from './engine';
import type { Contact, ID, ProcessTemplate, RunStep } from './types';
import { tageText } from './zaehlweise';

/** Ein Schritt des bisherigen Laufs und was von ihm entfällt. */
export interface EntfallendeAnpassung {
  stepId: ID;
  name: string;
  /** Etwa „Frist 15 → 10 Arbeitstage“, „Soll von Hand: 15.03.2027“. */
  was: string[];
}

/**
 * Vergleicht die Schritte des bisherigen Laufs mit denen des neuen, wie sie nach
 * der Übernahme aussehen. Zugeordnet wird wie in `erledigteUebernehmen` über
 * Bezeichnung und Funktion, jeder neue Schritt höchstens einmal. Das Kennzeichen
 * `abweichung` allein genügt nicht: Es steht auch am unveränderten Schritt vor
 * einem eingefügten.
 *
 * * Abweichender Schritt ohne Gegenstück: eingefügt oder umbenannt.
 * * Nur offene Schritte: geänderte Frist, Person von Hand (wenn das Gegenstück
 *   eine andere hat), Soll von Hand, Bemerkung – bei erledigten gehört all das
 *   zum bisherigen Durchlauf. Eine Bemerkung, die nur der Hinweis eines Workflows
 *   ist (`vorlagen`; jeder Schritt beginnt mit ihm), hat niemand eingetragen.
 */
export function entfallendeAnpassungen(
  alt: RunStep[],
  neu: RunStep[],
  kontakte: Contact[],
  vorlagen: ProcessTemplate[],
): EntfallendeAnpassung[] {
  const gleich = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const hinweise = new Set(vorlagen.flatMap((t) => t.steps.map((s) => s.beschreibung.trim())));
  const vergeben = new Set<ID>();
  return alt.flatMap((s) => {
    const gegenstueck = neu.find((n) => !vergeben.has(n.id) && gleich(n.name, s.name) && gleich(n.roleName, s.roleName));
    if (gegenstueck) vergeben.add(gegenstueck.id);
    const was: string[] = [];
    if (s.abweichung && !gegenstueck) was.push('steht so nicht im neuen Ablauf');
    if (!istErledigt(s)) {
      if (s.abweichung && gegenstueck && gegenstueck.fristTage !== s.fristTage) {
        was.push(`Frist ${s.fristTage} → ${tageText(gegenstueck.fristTage)}`);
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
